// supabase/functions/create-order/index.ts
// Edge Function: Server-side atomic order creation after PayPal payment capture.
//
// Supports BOTH authenticated users and guests (guestEmail + guestName in body).
//
// Flow:
//   1. Client sends { paypalOrderId?, sessionId, eventId, couponId?,
//                     guestEmail?, guestName? }   (client `isFree` is ignored)
//   2. We resolve caller: authenticated user (JWT) OR guest fields
//   3. Server-side quote via calculate_checkout_quote() (total, coupon, SKU)
//   4. If total > 0: verify PayPal order (APPROVED, custom_id = sessionId,
//      amount = total), capture it, and verify the captured amount
//   5. We call create_order_atomic(p_expected_total) — atomic DB transaction;
//      on failure the PayPal capture is auto-refunded
//   6. Invoke send-ticket-email Edge Function (Resend transactional email)
//   7. Return created order + public ticketUrl
//
// Environment variables required:
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MODE
//   STORE_APP_URL / STORE_BASE_URL – e.g. https://boletocoqueto.com

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getClientIp,
  getCorsHeaders,
  logSecurityEvent,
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

// ---------------------------------------------------------------------------
// PayPal helpers
// ---------------------------------------------------------------------------

interface PayPalAmount {
  currency_code: string;
  value: string;
}

interface PayPalCapture {
  id: string;
  status: string;
  amount: PayPalAmount;
}

interface PayPalOrder {
  id: string;
  status: string;
  purchase_units: Array<{
    custom_id?: string;
    amount?: PayPalAmount;
    payments?: { captures?: PayPalCapture[] };
  }>;
}

async function getPayPalOrder(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  paypalOrderId: string,
): Promise<PayPalOrder> {
  const res = await resilientFetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    {
      service: 'paypal-orders',
      timeoutMs: 10_000,
      maxRetries: 2,
      retryable: true,
      ctx,
    },
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new UpstreamError('paypal-orders', `Order lookup failed (${res.status}): ${errText.slice(0, 300)}`, {
      status: 502,
      userMessage: 'No se pudo verificar el estado del pago con PayPal. Intenta de nuevo.',
    });
  }
  return await res.json();
}

async function capturePayPalOrder(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  paypalOrderId: string,
): Promise<PayPalOrder> {
  // Deterministic idempotency key generated ONCE outside retries (Rule 4)
  const idempotencyKey = `capture-${paypalOrderId}`;
  const res = await resilientFetch(
    `${baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': idempotencyKey,
      },
    },
    {
      service: 'paypal-orders',
      timeoutMs: 12_000,
      maxRetries: 2,
      retryable: true,
      ctx,
    },
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new UpstreamError('paypal-orders', `Capture failed (${res.status}): ${errText.slice(0, 300)}`, {
      status: 502,
      userMessage: 'No se pudo capturar el pago con PayPal. Intenta de nuevo.',
    });
  }
  return await res.json();
}

async function autoRefundPayPalCapture(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  captureId: string,
): Promise<boolean> {
  try {
    const result = await sharedRefundPayPalCapture(
      ctx,
      accessToken,
      captureId,
      `refund-${captureId}`,
      undefined,
      undefined,
      baseUrl,
    );
    if (!result.ok) {
      logError(ctx, 'CRITICAL: PayPal auto-refund failed', undefined, {
        captureId,
        status: result.status,
        detail: result.body.slice(0, 300),
      });
      return false;
    }
    return true;
  } catch (err) {
    logError(ctx, 'CRITICAL: PayPal auto-refund exception', err, { captureId });
    return false;
  }
}

function amountsMatch(paypalValue: string | undefined, expected: number): boolean {
  if (paypalValue === undefined) return false;
  return Math.abs(Number(paypalValue) - expected) < 0.01;
}

/**
 * SEC-11: Verifies that the caller owns an already-created order before
 * returning it (along with its access_token / ticketUrl) from an idempotent branch.
 */
async function verifyIdempotentOrderOwnership(params: {
  supabaseAdmin: ReturnType<typeof createClient>;
  existingOrder: { id: string; customer_id: string | null; guest_email?: string | null };
  paypalOrderId: string;
  user: { id: string; email?: string } | null;
  sessionId: string;
  guestEmail?: string;
}): Promise<boolean> {
  const { supabaseAdmin, existingOrder, paypalOrderId, user, sessionId, guestEmail } = params;

  // Authenticated order: require matching authenticated user ID
  if (existingOrder.customer_id !== null) {
    return Boolean(user && user.id === existingOrder.customer_id);
  }

  // Guest order: require sessionId + matching guest email
  const normalizedSessionId = (sessionId ?? '').trim();
  const normalizedGuestEmail = (guestEmail ?? '').trim().toLowerCase();
  if (!normalizedSessionId || !normalizedGuestEmail) {
    return false;
  }

  const { data: intent } = await supabaseAdmin
    .from('paypal_payment_intents')
    .select('session_id, guest_email')
    .eq('paypal_order_id', paypalOrderId)
    .maybeSingle();

  if (intent) {
    const intentSessionId = String(intent.session_id ?? '').trim();
    const intentGuestEmail = String(intent.guest_email ?? '').trim().toLowerCase();
    return (
      intentSessionId !== '' &&
      intentGuestEmail !== '' &&
      intentSessionId === normalizedSessionId &&
      intentGuestEmail === normalizedGuestEmail
    );
  }

  // Fail closed when no paypal_payment_intents record exists for a guest order
  return false;
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'create-order');
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let responseHeaders = corsHeaders;

  const jsonResponse = (payload: unknown, status: number) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        ...responseHeaders,
        'Content-Type': 'application/json',
        'X-Request-Id': ctx.requestId,
      },
    });

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'create-order',
      maxRequests: 20,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate Supabase env vars before doing any work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();

    // -------------------------------------------------------------------------
    // 1. Resolve caller identity — authenticated user OR guest
    // -------------------------------------------------------------------------
    const authHeader = req.headers.get('Authorization');
    const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim() ?? '';

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    let user: { id: string; email?: string } | null = null;

    if (authHeader && bearerToken && bearerToken !== anonKey) {
      const supabaseAnon = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: authUser }, error: authError } = await supabaseAnon.auth.getUser();
      if (authError) {
        logWarn(ctx, 'Optional auth token validation failed; proceeding as guest if guestEmail provided', {
          authError: authError.message,
        });
      } else if (authUser) {
        user = authUser;
        addContext(ctx, { userId: authUser.id });
      }
    }

    // -------------------------------------------------------------------------
    // 2. Parse body
    // `isFree` from the client is IGNORED — the server decides based on the
    // computed total (0 → courtesy, > 0 → PayPal capture required).
    // -------------------------------------------------------------------------
    const body = await parseJsonBody<{
      paypalOrderId?: string;
      sessionId:      string;
      eventId:        string;
      couponId?:      string | null;
      guestEmail?:    string;     // Required for guests
      guestName?:     string;
    }>(req);

    const { paypalOrderId, sessionId, eventId, couponId, guestEmail, guestName } = body;

    addContext(ctx, {
      eventId: eventId || null,
      sessionId: sessionId || null,
      paypalOrderId: paypalOrderId || null,
    });

    // Must have a logged-in user OR guest email
    if (!user && (!guestEmail || guestEmail.trim() === '')) {
      return jsonResponse({ error: 'Se requiere autenticación o correo electrónico de invitado.' }, 401);
    }

    if (!sessionId || !eventId) {
      return jsonResponse({ error: 'Payload inválido.' }, 400);
    }

    const storeBaseUrl =
      Deno.env.get('STORE_APP_URL') ??
      Deno.env.get('STORE_BASE_URL') ??
      'https://boletocoqueto.com';

    // -------------------------------------------------------------------------
    // 2b. Idempotency check: if paypalOrderId was already processed (e.g. by
    //     paypal-webhook or a retry), verify ownership (SEC-11) before returning.
    // -------------------------------------------------------------------------
    if (paypalOrderId) {
      const { data: existingOrder, error: existingOrderErr } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('payment_provider', 'paypal')
        .eq('payment_reference', paypalOrderId)
        .maybeSingle();

      if (existingOrderErr) {
        logWarn(ctx, 'Idempotency order lookup failed', {
          dbCode: existingOrderErr.code,
          dbMessage: existingOrderErr.message,
        });
      }

      if (existingOrder) {
        addContext(ctx, { orderId: existingOrder.id });
        const isOwner = await verifyIdempotentOrderOwnership({
          supabaseAdmin,
          existingOrder,
          paypalOrderId,
          user,
          sessionId,
          guestEmail,
        });

        if (!isOwner) {
          await logSecurityEvent(supabaseAdmin, {
            severity: 'high',
            eventType: 'idempotent_order_access_denied',
            source: 'create-order',
            actorId: user?.id ?? null,
            ipAddress: getClientIp(req),
            targetTable: 'orders',
            targetId: existingOrder.id,
            metadata: {
              stage: 'pre_quote',
              order_id: existingOrder.id,
              paypal_order_id: paypalOrderId,
              is_authenticated: Boolean(user),
              has_guest_email: Boolean(guestEmail?.trim()),
            },
          });
          return jsonResponse(
            { error: 'Esta orden de pago ya fue procesada.' },
            409,
          );
        }

        const existingTicketUrl = `${storeBaseUrl.replace(/\/$/, '')}/ticket/${existingOrder.id}?token=${existingOrder.access_token}`;
        return jsonResponse(
          {
            order: existingOrder,
            ticketUrl: existingTicketUrl,
            isGuest: !user,
            idempotent: true,
          },
          200,
        );
      }
    }

    // -------------------------------------------------------------------------
    // 3. Server-side quote (validates locks ↔ event, coupon, SKU restriction)
    // -------------------------------------------------------------------------
    const { data: quote, error: quoteErr } = await supabaseAdmin.rpc('calculate_checkout_quote', {
      p_session_id: sessionId,
      p_event_id:   eventId,
      p_coupon_id:  couponId ?? null,
    });

    if (quoteErr || !quote) {
      logWarn(ctx, 'calculate_checkout_quote failed', {
        dbCode: quoteErr?.code ?? null,
        dbMessage: quoteErr?.message ?? null,
      });
      return jsonResponse({ error: 'Las reservas han expirado o no son válidas. Por favor reinicia el proceso de compra.' }, 409);
    }

    const expectedTotal = Number((quote as { total: number }).total);
    const isFree = expectedTotal === 0;

    // -------------------------------------------------------------------------
    // 4. Verify + capture PayPal payment (only when the computed total > 0)
    // -------------------------------------------------------------------------
    let paymentReference = `FREE-${crypto.randomUUID()}`;
    let captureId: string | null = null;
    let paypalBase = '';
    let ppAccessToken = '';

    if (!isFree) {
      if (!paypalOrderId) {
        return jsonResponse({ error: 'Esta orden requiere pago.' }, 402);
      }

      const ppBaseConfig = getPayPalConfig();
      const mode = (Deno.env.get('PAYPAL_MODE') ?? 'sandbox').trim().toLowerCase();
      const paypalConfig = {
        ...ppBaseConfig,
        apiBase:
          Deno.env.get('PAYPAL_API_BASE')?.trim() ||
          (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'),
      };
      paypalBase = paypalConfig.apiBase;

      ppAccessToken = await getPayPalAccessToken(ctx, paypalConfig);

      // 4a. Verify BEFORE capturing: approved (or already completed), bound to this session, right amount
      const ppOrder = await getPayPalOrder(ctx, paypalBase, ppAccessToken, paypalOrderId);
      const unit = ppOrder.purchase_units?.[0];

      if (ppOrder.status !== 'APPROVED' && ppOrder.status !== 'COMPLETED') {
        return jsonResponse({ error: `Pago PayPal no aprobado: ${ppOrder.status}` }, 402);
      }
      if (unit?.custom_id !== sessionId) {
        logWarn(ctx, 'PayPal order custom_id mismatch', {
          paypalCustomId: unit?.custom_id ?? null,
        });
        return jsonResponse({ error: 'La orden de pago no corresponde a esta compra.' }, 400);
      }
      if (unit?.amount?.currency_code !== 'MXN' || !amountsMatch(unit?.amount?.value, expectedTotal)) {
        logWarn(ctx, 'PayPal amount mismatch before capture', {
          paypalAmount: unit?.amount?.value ?? null,
          paypalCurrency: unit?.amount?.currency_code ?? null,
          expectedTotal,
        });
        return jsonResponse({ error: 'El monto del pago no coincide con el total de la orden. Por favor reinicia el pago.' }, 409);
      }

      // 4b. Capture (or reuse capture if already COMPLETED) and verify the captured amount
      const captureResult =
        ppOrder.status === 'COMPLETED'
          ? ppOrder
          : await capturePayPalOrder(ctx, paypalBase, ppAccessToken, paypalOrderId);

      const capture = captureResult.purchase_units?.[0]?.payments?.captures?.[0];
      captureId = capture?.id ?? null;
      addContext(ctx, { captureId });

      if (captureResult.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') {
        return jsonResponse({ error: `Pago PayPal no completado: ${captureResult.status}` }, 402);
      }

      if (capture.amount?.currency_code !== 'MXN' || !amountsMatch(capture.amount?.value, expectedTotal)) {
        logError(ctx, 'CRITICAL: captured amount differs from expected', undefined, {
          capturedAmount: capture.amount?.value ?? null,
          expectedTotal,
        });
        const refunded = await autoRefundPayPalCapture(ctx, paypalBase, ppAccessToken, capture.id);

        const { error: mismatchIntentErr } = await supabaseAdmin
          .from('paypal_payment_intents')
          .update({
            paypal_capture_id: capture.id,
            captured_amount:   Number(capture.amount?.value ?? 0),
            status:            refunded ? 'auto_refunded' : 'needs_manual_refund',
            error_message:     `Captured amount ${capture.amount?.value} differs from expected ${expectedTotal}`,
            updated_at:        new Date().toISOString(),
          })
          .eq('paypal_order_id', paypalOrderId);

        if (mismatchIntentErr) {
          logError(ctx, 'CRITICAL: Failed to update paypal_payment_intents after amount mismatch', mismatchIntentErr, {
            refunded,
          });
        }

        return jsonResponse({
          error: refunded
            ? 'El monto cobrado no coincide con la orden. El pago fue reembolsado automáticamente.'
            : 'El monto cobrado no coincide con la orden. Contacta a soporte para tu reembolso.',
        }, 409);
      }

      paymentReference = captureResult.id;
    }

    // -------------------------------------------------------------------------
    // 5. Call atomic DB function — re-validates total against amount charged
    // -------------------------------------------------------------------------
    const { data: orderResult, error: rpcErr } = await supabaseAdmin.rpc('create_order_atomic', {
      p_customer_id:       user?.id ?? null,
      p_event_id:          eventId,
      p_session_id:        sessionId,
      p_coupon_id:         couponId ?? null,
      p_payment_provider:  isFree ? 'courtesy' : 'paypal',
      p_payment_reference: paymentReference,
      p_guest_email:       guestEmail ?? null,
      p_guest_name:        guestName  ?? null,
      p_expected_total:    expectedTotal,
    });

    if (rpcErr) {
      // Check if paypal-webhook concurrently created the order while we were capturing
      if (paypalOrderId) {
        const { data: concurrentOrder, error: concurrentErr } = await supabaseAdmin
          .from('orders')
          .select('*')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', paypalOrderId)
          .maybeSingle();

        if (concurrentErr) {
          logWarn(ctx, 'Concurrent order recovery lookup failed', {
            dbCode: concurrentErr.code,
            dbMessage: concurrentErr.message,
          });
        }

        if (concurrentOrder) {
          addContext(ctx, { orderId: concurrentOrder.id });
          const isOwner = await verifyIdempotentOrderOwnership({
            supabaseAdmin,
            existingOrder: concurrentOrder,
            paypalOrderId,
            user,
            sessionId,
            guestEmail,
          });

          if (!isOwner) {
            await logSecurityEvent(supabaseAdmin, {
              severity: 'high',
              eventType: 'idempotent_order_access_denied',
              source: 'create-order',
              actorId: user?.id ?? null,
              ipAddress: getClientIp(req),
              targetTable: 'orders',
              targetId: concurrentOrder.id,
              metadata: {
                stage: 'concurrent_recovery',
                order_id: concurrentOrder.id,
                paypal_order_id: paypalOrderId,
                is_authenticated: Boolean(user),
                has_guest_email: Boolean(guestEmail?.trim()),
              },
            });
            return jsonResponse(
              { error: 'Esta orden de pago ya fue procesada.' },
              409,
            );
          }

          const concurrentTicketUrl = `${storeBaseUrl.replace(/\/$/, '')}/ticket/${concurrentOrder.id}?token=${concurrentOrder.access_token}`;
          return jsonResponse(
            {
              order: concurrentOrder,
              ticketUrl: concurrentTicketUrl,
              isGuest: !user,
              reconciledWithWebhook: true,
            },
            200,
          );
        }
      }

      logError(ctx, 'create_order_atomic RPC failed', rpcErr);
      let refunded = false;
      if (captureId) {
        refunded = await autoRefundPayPalCapture(ctx, paypalBase, ppAccessToken, captureId);
        if (!refunded) {
          logError(ctx, 'CRITICAL: PayPal capture succeeded, DB order failed, and auto-refund failed. Needs manual refund.', undefined, {
            captureId,
            paymentReference,
          });
        }

        if (paypalOrderId) {
          const { error: refundIntentErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              paypal_capture_id: captureId,
              captured_amount:   expectedTotal,
              status:            refunded ? 'auto_refunded' : 'needs_manual_refund',
              error_message:     rpcErr.message,
              updated_at:        new Date().toISOString(),
            })
            .eq('paypal_order_id', paypalOrderId);

          if (refundIntentErr) {
            logError(ctx, 'CRITICAL: Failed to record refund/needs_manual_refund in paypal_payment_intents', refundIntentErr, {
              refunded,
              captureId,
            });
          }
        }
      }
      return jsonResponse({
        error: captureId
          ? (refunded
              ? 'No se pudo completar la orden. Tu pago fue reembolsado automáticamente.'
              : 'No se pudo completar la orden. Contacta a soporte para tu reembolso.')
          : 'No se pudo completar la orden.',
      }, 500);
    }

    // -------------------------------------------------------------------------
    // 6. Update reconciliation ledger & dispatch ticket email / webhook
    // -------------------------------------------------------------------------
    const order = orderResult as {
      id:            string;
      access_token:  string;
      guest_email?:  string;
      guest_name?:   string;
    };
    addContext(ctx, { orderId: order.id });

    if (paypalOrderId) {
      const { error: completedIntentErr } = await supabaseAdmin
        .from('paypal_payment_intents')
        .update({
          paypal_capture_id: captureId,
          captured_amount:   expectedTotal,
          order_id:          order.id,
          status:            'completed',
          error_message:     null,
          updated_at:        new Date().toISOString(),
        })
        .eq('paypal_order_id', paypalOrderId);

      if (completedIntentErr) {
        logWarn(ctx, 'Non-blocking paypal_payment_intents completed update failed', {
          dbCode: completedIntentErr.code,
          dbMessage: completedIntentErr.message,
        });
      }
    }

    const ticketUrl = `${storeBaseUrl.replace(/\/$/, '')}/ticket/${order.id}?token=${order.access_token}`;

    // 6a. Transactional email channel: Resend via send-ticket-email (for BOTH guests and authenticated users)
    if (order.id) {
      try {
        const { error: emailInvokeErr } = await supabaseAdmin.functions.invoke('send-ticket-email', {
          body: {
            orderId:     order.id,
            accessToken: order.access_token,
          },
        });
        if (emailInvokeErr) {
          logWarn(ctx, 'send-ticket-email returned an error', {
            errorMessage: emailInvokeErr.message,
          });
        }
      } catch (emailErr) {
        logWarn(ctx, 'send-ticket-email invocation threw an exception', {
          error: emailErr instanceof Error ? emailErr.message : String(emailErr),
        });
      }
    }

    // -------------------------------------------------------------------------
    // 7. Return result
    // -------------------------------------------------------------------------
    return jsonResponse(
      {
        order: orderResult,
        ticketUrl,      // Always return the public ticket URL (works for guests + auth)
        isGuest: !user,
      },
      200,
    );
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders);
  }
});
