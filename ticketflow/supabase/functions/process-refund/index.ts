// supabase/functions/process-refund/index.ts
// Edge Function: Super-Admin refund processor with automatic PayPal Refund API execution.
//
// Flow:
//   1. Authenticate caller JWT and verify Super-Admin role ('admin' in user_roles).
//   2. Fetch pending refund_request and its associated order.
//   3. If approved === true and order.payment_provider === 'paypal':
//      - Resolve PayPal capture ID from order.payment_reference (PayPal order ID)
//      - Execute full refund via PayPal v2 Captures Refund API (idempotent)
//   4. Invoke process_refund_request RPC to atomically update DB (refund_requests,
//      orders, ticket_validations, and restore ticket_types stock).

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  escapeHtml,
  getClientIp,
  getCorsHeaders,
  logSecurityEvent,
  sanitizeHttpsUrl,
  sanitizeSubject,
} from '../_shared/security.ts';
import {
  RequestContext,
  UpstreamError,
  addContext,
  createRequestContext,
  logError,
  logWarn,
  parseJsonBody,
  resilientFetch,
  toErrorResponse,
} from '../_shared/resilience.ts';
import {
  getPayPalAccessToken,
  getPayPalConfig,
  refundPayPalCapture as sharedRefundPayPalCapture,
  requireSupabaseEnv,
} from '../_shared/paypal.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

interface ProcessRefundPayload {
  requestId: string;
  approved: boolean;
  adminNotes?: string | null;
}

async function resolvePayPalCapture(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  paymentReference: string,
): Promise<{ captureId: string; alreadyRefunded: boolean }> {
  // payment_reference is stored as the PayPal Order ID in create-order.
  // Look up the order to extract purchase_units[0].payments.captures[0].
  const res = await resilientFetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(paymentReference)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    {
      service: 'paypal-orders',
      timeoutMs: 8_000,
      maxRetries: 2,
      retryable: true,
      ctx,
    },
  );

  if (res.ok) {
    const orderData = await res.json();
    const capture = orderData?.purchase_units?.[0]?.payments?.captures?.[0];
    if (capture?.id) {
      return {
        captureId: capture.id as string,
        alreadyRefunded: capture.status === 'REFUNDED',
      };
    }
  } else {
    logWarn(ctx, 'PayPal order lookup non-OK while resolving capture; falling back to paymentReference', {
      status: res.status,
    });
  }

  // Fallback in case payment_reference is already a capture ID
  return { captureId: paymentReference, alreadyRefunded: false };
}

async function executePayPalRefund(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  captureId: string,
  requestId: string,
  noteToPayer?: string | null,
): Promise<{ refundId: string; status: string }> {
  const note = noteToPayer && noteToPayer.trim().length > 0
    ? noteToPayer.trim().slice(0, 255)
    : undefined;

  const result = await sharedRefundPayPalCapture(
    ctx,
    accessToken,
    captureId,
    `refund-req-${requestId}`,
    undefined,
    note,
    baseUrl,
  );

  if (!result.ok) {
    // If PayPal reports CAPTURE_FULLY_REFUNDED, treat as idempotent success
    if (result.body.includes('CAPTURE_FULLY_REFUNDED')) {
      return { refundId: captureId, status: 'COMPLETED' };
    }
    throw new UpstreamError(
      'paypal-refund',
      `Refund failed (${result.status}): ${result.body.slice(0, 300)}`,
      {
        status: 502,
        userMessage: 'No se pudo ejecutar el reembolso en PayPal. Intenta de nuevo.',
      },
    );
  }

  let status = 'COMPLETED';
  try {
    const parsed = JSON.parse(result.body);
    if (typeof parsed?.status === 'string') {
      status = parsed.status;
    }
  } catch {
    // Ignore parse failure if refundId was already extracted
  }
  return { refundId: result.refundId ?? captureId, status };
}

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'process-refund');
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let responseHeaders = corsHeaders;

  const jsonResponse = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        ...responseHeaders,
        'Content-Type': 'application/json',
        'X-Request-Id': ctx.requestId,
      },
    });

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'process-refund',
      maxRequests: 15,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required Supabase env vars before doing DB work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();

    // 1. Verify caller JWT and Super-Admin role
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ success: false, error: 'No autenticado.' }, 401);
    }

    const supabaseAnon = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: authErr } = await supabaseAnon.auth.getUser();
    if (authErr || !caller) {
      if (authErr) {
        logWarn(ctx, 'Auth validation failed', { authError: authErr.message });
      }
      return jsonResponse({ success: false, error: 'Sesión inválida o expirada.' }, 401);
    }

    addContext(ctx, { userId: caller.id });

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const { data: adminRole, error: roleErr } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', caller.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleErr) {
      logError(ctx, 'Failed to verify admin role', roleErr);
      return jsonResponse({ success: false, error: 'No se pudo verificar los permisos.' }, 500);
    }

    if (!adminRole) {
      return jsonResponse(
        { success: false, error: 'Solo el Super-Admin de la plataforma puede aprobar o rechazar reembolsos.' },
        403,
      );
    }

    // 2. Parse payload and fetch refund request + order
    const body = await parseJsonBody<ProcessRefundPayload>(req);
    const { requestId, approved, adminNotes } = body;

    addContext(ctx, { refundRequestId: requestId || null, approved });

    if (!requestId || typeof approved !== 'boolean') {
      return jsonResponse({ success: false, error: 'Parámetros inválidos (requestId, approved).' }, 400);
    }

    const { data: refundReq, error: reqErr } = await supabaseAdmin
      .from('refund_requests')
      .select(
        'id, order_id, status, amount, reason, reviewed_by, orders(id, status, total, checked_in_at, customer_id, guest_email, guest_name, access_token, payment_provider, payment_reference, events(name, event_date, venues(name)), profiles:profiles!orders_customer_id_fkey(display_name))',
      )
      .eq('id', requestId)
      .single();

    if (reqErr || !refundReq) {
      if (reqErr && reqErr.code !== 'PGRST116') {
        logWarn(ctx, 'Error fetching refund_request', { dbCode: reqErr.code, dbMessage: reqErr.message });
      }
      return jsonResponse({ success: false, error: 'Solicitud de reembolso no encontrada.' }, 404);
    }

    const order = refundReq.orders as unknown as {
      id: string;
      status: string;
      total: number;
      checked_in_at: string | null;
      customer_id: string | null;
      guest_email: string | null;
      guest_name: string | null;
      access_token: string | null;
      payment_provider: string | null;
      payment_reference: string | null;
      events?: { name?: string; event_date?: string; venues?: { name?: string } | null } | null;
      profiles?: { display_name?: string | null } | null;
    } | null;

    addContext(ctx, { orderId: order?.id ?? refundReq.order_id });

    if (refundReq.status !== 'pending') {
      return jsonResponse({ success: false, error: 'Esta solicitud ya fue procesada previamente.' }, 409);
    }

    // S-11: Ensure order is currently confirmed before acquiring lock or invoking PayPal
    if (approved && order && order.status !== 'confirmed') {
      return jsonResponse(
        {
          success: false,
          error:
            order.status === 'refunded'
              ? 'Esta orden ya fue reembolsada previamente.'
              : `No se puede aprobar el reembolso: la orden no está confirmada (estado: ${order.status}).`,
        },
        409,
      );
    }

    // SEC-14: Verify ticket has NOT been scanned/checked-in at the door before calling PayPal
    if (approved && order && order.checked_in_at !== null) {
      return jsonResponse(
        {
          success: false,
          error: 'No se puede aprobar el reembolso: el boleto ya fue escaneado en puerta.',
        },
        409,
      );
    }

    // 3. If approving a paid PayPal order, validate PayPal config BEFORE acquiring DB lock (Rule 2 & 10),
    //    then acquire atomic lock with guaranteed try/finally cleanup if refund does not reach terminal state.
    let paypalRefundId: string | null = null;
    let lockAcquired = false;
    let terminalStateReached = false;

    const needsPayPalRefund = Boolean(
      approved &&
      order &&
      order.payment_provider === 'paypal' &&
      order.payment_reference &&
      !order.payment_reference.startsWith('FREE-') &&
      Number(order.total) > 0,
    );

    const releaseLock = async () => {
      if (!lockAcquired) return;
      const { error: unlockErr } = await supabaseAdmin
        .from('refund_requests')
        .update({
          reviewed_by: null,
          admin_notes: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', requestId)
        .eq('status', 'pending')
        .eq('reviewed_by', caller.id);
      if (unlockErr) {
        logError(ctx, 'CRITICAL: Failed to release refund_requests lock', unlockErr);
      } else {
        lockAcquired = false;
      }
    };

    let rpcResult: unknown = null;

    try {
      if (needsPayPalRefund && order) {
        // Rule 2: Fail fast on PayPal config BEFORE acquiring the DB lock
        const ppBaseConfig = getPayPalConfig();
        const mode = (Deno.env.get('PAYPAL_MODE') ?? 'sandbox').trim().toLowerCase();
        const paypalConfig = {
          ...ppBaseConfig,
          apiBase:
            Deno.env.get('PAYPAL_API_BASE')?.trim() ||
            (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'),
        };

        // Atomic conditional update: succeeds only if status is still 'pending' and not locked by another caller
        const { data: lockedReq, error: lockErr } = await supabaseAdmin
          .from('refund_requests')
          .update({
            reviewed_by: caller.id,
            admin_notes: '[LOCK:processing_paypal_refund]',
            updated_at: new Date().toISOString(),
          })
          .eq('id', requestId)
          .eq('status', 'pending')
          .is('reviewed_by', null)
          .select('id')
          .maybeSingle();

        if (lockErr || !lockedReq) {
          if (lockErr) {
            logWarn(ctx, 'Error acquiring refund_requests lock', { dbCode: lockErr.code, dbMessage: lockErr.message });
          }
          return jsonResponse(
            {
              success: false,
              error: 'Esta solicitud ya está siendo procesada o fue resuelta por otro administrador.',
            },
            409,
          );
        }
        lockAcquired = true;

        const ppAccessToken = await getPayPalAccessToken(ctx, paypalConfig);
        const { captureId, alreadyRefunded } = await resolvePayPalCapture(
          ctx,
          paypalConfig.apiBase,
          ppAccessToken,
          order.payment_reference!,
        );
        addContext(ctx, { captureId });

        if (!alreadyRefunded) {
          const ppRefund = await executePayPalRefund(
            ctx,
            paypalConfig.apiBase,
            ppAccessToken,
            captureId,
            requestId,
            adminNotes,
          );
          if (ppRefund.status !== 'COMPLETED' && ppRefund.status !== 'PENDING') {
            logError(ctx, 'PayPal returned unexpected refund status', undefined, {
              refundStatus: ppRefund.status,
              captureId,
            });
            return jsonResponse(
              {
                success: false,
                error: 'PayPal devolvió un estado inesperado al procesar el reembolso.',
                code: 'UPSTREAM_ERROR',
                requestId: ctx.requestId,
              },
              502,
            );
          }
          paypalRefundId = ppRefund.refundId;
        } else {
          paypalRefundId = captureId;
        }
        addContext(ctx, { paypalRefundId });
      } else if (!approved && refundReq.reviewed_by !== null) {
        return jsonResponse(
          {
            success: false,
            error: 'Esta solicitud está siendo procesada actualmente por otro administrador.',
          },
          409,
        );
      }

      // 4. Commit atomic database state update via process_refund_request RPC
      const finalNotes = paypalRefundId
        ? `${adminNotes?.trim() || 'Reembolso aprobado'} [PayPal Refund ID: ${paypalRefundId}]`
        : (adminNotes?.trim() || null);

      const { data: rpcData, error: rpcErr } = await supabaseAnon.rpc('process_refund_request', {
        p_request_id: requestId,
        p_approved: approved,
        p_admin_notes: finalNotes,
      });

      const rpcPayload = rpcData as { success?: boolean; error?: string } | null;
      if (rpcErr || (rpcPayload && rpcPayload.success === false)) {
        const errMessage = rpcErr?.message ?? rpcPayload?.error ?? 'Error desconocido en process_refund_request';
        logError(ctx, 'process_refund_request RPC failed', rpcErr ?? new Error(errMessage));

        if (paypalRefundId) {
          // Keep lock in place with PayPal refund ID so no duplicate refund occurs, and raise critical alert
          terminalStateReached = true;
          const { error: dbSyncNoteErr } = await supabaseAdmin
            .from('refund_requests')
            .update({
              admin_notes: `[CRITICAL:db_sync_failed] PayPal Refund ID: ${paypalRefundId} | ${errMessage}`.slice(0, 500),
              updated_at: new Date().toISOString(),
            })
            .eq('id', requestId)
            .eq('status', 'pending');

          if (dbSyncNoteErr) {
            logError(ctx, 'CRITICAL: Failed to persist db_sync_failed marker on refund_requests', dbSyncNoteErr);
          }

          await logSecurityEvent(supabaseAdmin, {
            severity: 'critical',
            eventType: 'refund_db_sync_failed_after_paypal',
            source: 'process-refund',
            actorId: caller.id,
            ipAddress: getClientIp(req),
            targetTable: 'refund_requests',
            targetId: requestId,
            metadata: {
              request_id: requestId,
              order_id: order?.id ?? refundReq.order_id,
              paypal_refund_id: paypalRefundId,
              rpc_error: errMessage,
            },
          });
        }

        return jsonResponse(
          {
            success: false,
            error: paypalRefundId
              ? 'El reembolso en PayPal se ejecutó, pero falló la sincronización en base de datos. Se notificó a soporte.'
              : 'No se pudo completar el procesamiento del reembolso.',
            code: 'INTERNAL_ERROR',
            requestId: ctx.requestId,
          },
          500,
        );
      }

      terminalStateReached = true;
      rpcResult = rpcData;
    } finally {
      if (lockAcquired && !terminalStateReached) {
        await releaseLock();
      }
    }

    // 5. Send transactional resolution email via Resend (non-blocking for DB state)
    let emailStatus: 'sent' | 'simulated' | 'skipped' | 'failed' = 'skipped';
    if (order) {
      try {
        let targetEmail: string | undefined = order.guest_email || undefined;
        if (!targetEmail && order.customer_id) {
          const { data: userData } = await supabaseAdmin.auth.admin.getUserById(order.customer_id);
          targetEmail = userData?.user?.email;
        }

        if (targetEmail) {
          const customerName =
            order.profiles?.display_name || order.guest_name || targetEmail.split('@')[0];
          const eventName = order.events?.name || 'Espectáculo';
          const venueName = order.events?.venues?.name || 'Recinto Oficial';
          const orderShortId = order.id.substring(0, 8).toUpperCase();
          const refundAmountFormatted = `$${Number(refundReq.amount || order.total || 0).toFixed(2)} MXN`;
          const storeBaseUrl =
            Deno.env.get('STORE_APP_URL') ||
            Deno.env.get('STORE_BASE_URL') ||
            Deno.env.get('PUBLIC_STORE_URL') ||
            'https://boletocoqueto.com';
          const rawTicketUrl = order.access_token
            ? `${storeBaseUrl.replace(/\/$/, '')}/ticket/${encodeURIComponent(order.id)}?token=${encodeURIComponent(order.access_token)}`
            : `${storeBaseUrl.replace(/\/$/, '')}/my-tickets/${encodeURIComponent(order.id)}`;
          const safeTicketUrl = escapeHtml(sanitizeHttpsUrl(rawTicketUrl) ?? 'https://boletocoqueto.com');

          const badgeBg = approved ? '#543E00' : '#93000A';
          const badgeColor = approved ? '#FFE09E' : '#FFDAD6';
          const badgeBorder = approved ? 'rgba(255, 209, 102, 0.35)' : 'rgba(255, 180, 171, 0.35)';
          const badgeLabel = approved ? 'Reembolso Aprobado' : 'Solicitud Declinada';
          const headline = approved
            ? 'Tu reembolso ha sido procesado'
            : 'Actualización sobre tu solicitud de reembolso';
          const cleanAdminNotes = adminNotes?.trim() || (approved
            ? 'Tu solicitud fue aprobada y el importe ha sido devuelto a tu método de pago original.'
            : 'La solicitud no cumple con las condiciones de reembolso aplicables para este evento.');

          // SEC-12: Escape all dynamic fields before HTML interpolation
          const safeCustomerName = escapeHtml(customerName);
          const safeEventName = escapeHtml(eventName);
          const safeVenueName = escapeHtml(venueName);
          const safeOrderShortId = escapeHtml(orderShortId);
          const safeRefundAmount = escapeHtml(refundAmountFormatted);
          const safePaypalRefundId = paypalRefundId ? escapeHtml(paypalRefundId) : null;
          const safeAdminNotes = escapeHtml(cleanAdminNotes);
          const safeHeadline = escapeHtml(headline);

          const htmlEmail = `
            <!DOCTYPE html>
            <html lang="es-MX">
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>${safeHeadline} — BoletoCoqueto</title>
              <link rel="preconnect" href="https://fonts.googleapis.com">
              <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
              <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet">
            </head>
            <body style="margin: 0; padding: 0; background-color: #151315; font-family: 'Quicksand', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #E7E1E6;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #151315; padding: 36px 14px;">
                <tr>
                  <td align="center">
                    <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; background-color: #211F21; border-radius: 16px; overflow: hidden; border: 1px solid #4B454C;">
                      <!-- Brand Header -->
                      <tr>
                        <td style="background-color: #210B2C; padding: 30px 28px; text-align: center; border-bottom: 1px solid #4B454C;">
                          <div style="font-size: 20px; font-weight: 700; letter-spacing: -0.3px; color: #F7EDF9; margin-bottom: 14px;">
                            Boleto<span style="color: #FFD166;">Coqueto</span>
                          </div>
                          <span style="display: inline-block; background-color: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 5px 14px; border-radius: 999px; margin-bottom: 12px;">
                            ${badgeLabel}
                          </span>
                          <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #F7EDF9; line-height: 1.25;">${safeHeadline}</h1>
                          <p style="margin: 8px 0 0 0; font-size: 13px; color: #DCBCE7; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">Orden #${safeOrderShortId} · ${safeEventName}</p>
                        </td>
                      </tr>

                      <!-- Body -->
                      <tr>
                        <td style="padding: 28px;">
                          <p style="font-size: 15px; color: #E7E1E6; line-height: 1.6; margin: 0 0 12px 0;">
                            Hola <strong style="font-weight: 700;">${safeCustomerName}</strong>,
                          </p>
                          <p style="font-size: 14px; color: #CEC4CE; line-height: 1.6; margin: 0 0 22px 0;">
                            ${
                              approved
                                ? `Te confirmamos que tu solicitud de reembolso para <strong style="color: #E7E1E6;">${safeEventName}</strong> (${safeVenueName}) ha sido <strong style="color: #FFD166;">aprobada</strong>.`
                                : `Hemos revisado tu solicitud de reembolso para <strong style="color: #E7E1E6;">${safeEventName}</strong> (${safeVenueName}) y en esta ocasión ha sido <strong style="color: #E7E1E6;">declinada</strong>.`
                            }
                          </p>

                          <div style="background-color: #1C1A1C; border-radius: 12px; padding: 18px 20px; border: 1px solid #4B454C; margin: 0 0 22px 0;">
                            <p style="margin: 4px 0; font-size: 13px; color: #CEC4CE;">
                              <strong style="color: #E7E1E6;">Orden:</strong>
                              <span style="font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">#${safeOrderShortId}</span>
                            </p>
                            ${
                              approved
                                ? `<p style="margin: 10px 0 4px 0; font-size: 15px; color: #FFD166; font-weight: 700; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">
                                     Monto reembolsado: ${safeRefundAmount}
                                   </p>`
                                : ''
                            }
                            ${
                              safePaypalRefundId
                                ? `<p style="margin: 4px 0; font-size: 12px; color: #CEC4CE; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">
                                     Folio PayPal: ${safePaypalRefundId}
                                   </p>`
                                : ''
                            }
                            <p style="margin: 12px 0 0 0; padding-top: 12px; border-top: 1px solid #4B454C; font-size: 13px; color: #E7E1E6; line-height: 1.55;">
                              <strong>Nota de administración:</strong> &ldquo;${safeAdminNotes}&rdquo;
                            </p>
                          </div>

                          <p style="font-size: 13px; color: #CEC4CE; line-height: 1.6; margin: 0 0 24px 0;">
                            ${
                              approved
                                ? 'El saldo se verá reflejado automáticamente en tu cuenta de PayPal o tarjeta bancaria según los tiempos de procesamiento de tu institución financiera (generalmente de 1 a 5 días hábiles). El código QR de esta orden ha quedado cancelado.'
                                : 'Tus boletos y código QR siguen activos y son 100% válidos para tu ingreso al evento.'
                            }
                          </p>

                          <div style="text-align: center; margin: 0 0 6px 0;">
                            <a href="${safeTicketUrl}" style="display: inline-block; background-color: #FFD166; color: #261A00; font-size: 14px; font-weight: 700; padding: 12px 24px; border-radius: 8px; text-decoration: none;">
                              Ver estado de mi orden
                            </a>
                          </div>
                        </td>
                      </tr>

                      <!-- Footer -->
                      <tr>
                        <td style="background-color: #1C1A1C; padding: 18px 28px; text-align: center; border-top: 1px solid #4B454C;">
                          <p style="margin: 0; font-size: 11px; color: #978E98; line-height: 1.6;">
                            © 2026 BoletoCoqueto · boletocoqueto.com · Notificación automática de reembolsos.
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
          `;

          const resendApiKey = Deno.env.get('RESEND_API_KEY');
          if (resendApiKey) {
            const fromEmail =
              Deno.env.get('RESEND_FROM_EMAIL') ||
              Deno.env.get('EMAIL_FROM') ||
              'BoletoCoqueto <onboarding@resend.dev>';
            const subject = sanitizeSubject(
              approved
                ? `✓ Reembolso Aprobado — ${eventName} (Orden #${orderShortId})`
                : `Actualización de Solicitud de Reembolso — ${eventName} (Orden #${orderShortId})`,
            );

            const emailRes = await resilientFetch(
              'https://api.resend.com/emails',
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${resendApiKey}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  from: fromEmail,
                  to: [targetEmail],
                  subject,
                  html: htmlEmail,
                }),
              },
              {
                service: 'resend',
                timeoutMs: 10_000,
                maxRetries: 0,
                retryable: false,
                ctx,
              },
            );

            if (emailRes.ok) {
              emailStatus = 'sent';
            } else {
              const errText = await emailRes.text().catch(() => '');
              logError(ctx, 'Resend refund email error', undefined, {
                status: emailRes.status,
                detail: errText.slice(0, 300),
              });
              emailStatus = 'failed';
            }
          } else {
            console.log(
              `[process-refund:simulated] Refund resolution email (${approved ? 'APPROVED' : 'REJECTED'}) for order ${order.id}.`,
            );
            emailStatus = 'simulated';
          }
        }
      } catch (emailErr) {
        logError(ctx, 'Non-blocking error sending refund email', emailErr);
        emailStatus = 'failed';
      }
    }

    return jsonResponse({
      ...(rpcResult as Record<string, unknown>),
      paypalRefundId,
      emailStatus,
    });
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders, 'Error interno al procesar el reembolso.');
  }
});
