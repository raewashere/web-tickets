// supabase/functions/paypal-webhook/index.ts
// Edge Function: Asynchronous PayPal Webhook Listener & Payment Reconciliation
//
// Handles PayPal webhook events:
//   - PAYMENT.CAPTURE.COMPLETED
//   - PAYMENT.CAPTURE.DENIED
//   - PAYMENT.CAPTURE.REFUNDED
//   - PAYMENT.CAPTURE.REVERSED
//   - CHECKOUT.ORDER.APPROVED
//
// Security & Reliability:
//   1. Fail-closed cryptographic webhook signature verification via PayPal
//      `/v1/notifications/verify-webhook-signature` (PAYPAL_WEBHOOK_ID is mandatory)
//      PLUS direct capture/order state verification against PayPal REST API.
//   2. Logs every event idempotently in `public.paypal_webhook_events` and records
//      high/critical anomalies in `public.security_audit_logs`.
//   3. On `PAYMENT.CAPTURE.COMPLETED`:
//      - If the order already exists in `public.orders`, marks the intent as `completed`.
//      - If the order does NOT exist and a `paypal_payment_intents` row exists:
//          a) Attempts to recover and create the order via `create_order_atomic`
//             and dispatches the QR ticket email via `send-ticket-email`.
//          b) If locks already expired or stock is unavailable, automatically refunds
//             the capture via PayPal Refund API and records `auto_refunded` (or
//             `needs_manual_refund` if the refund API fails).
//      - If NO `paypal_payment_intents` row exists (orphaned capture), NEVER blindly
//        auto-refunds; marks `needs_manual_review` and logs a critical security event.
//   4. On `PAYMENT.CAPTURE.REFUNDED` / `PAYMENT.CAPTURE.REVERSED`:
//      - Verifies state against PayPal API, marks matching order as `refunded`,
//        cancels any pending `ticket_transfers`, updates `paypal_payment_intents`,
//        and logs a critical security event.
//
// Environment variables required:
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MODE ("sandbox" | "live")
//   PAYPAL_WEBHOOK_ID (REQUIRED: Webhook ID from PayPal Developer Dashboard)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getClientIp,
  getCorsHeaders,
  logSecurityEvent,
} from '../_shared/security.ts';
import {
  RequestContext,
  addContext,
  createRequestContext,
  logError,
  logWarn,
  parseJsonBody,
  requireEnv,
  resilientFetch,
  toErrorResponse,
} from '../_shared/resilience.ts';
import {
  getPayPalAccessToken,
  getPayPalConfig,
  refundPayPalCapture as sharedRefundPayPalCapture,
} from '../_shared/paypal.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

const PAYPAL_WEBHOOK_ALLOW_HEADERS =
  'paypal-auth-algo, paypal-cert-url, paypal-transmission-id, paypal-transmission-sig, paypal-transmission-time';

interface PayPalWebhookPayload {
  id: string;
  event_type: string;
  create_time?: string;
  resource_type?: string;
  resource?: {
    id?: string;
    status?: string;
    custom_id?: string;
    amount?: {
      currency_code?: string;
      value?: string;
    };
    supplementary_data?: {
      related_ids?: {
        order_id?: string;
        capture_id?: string;
      };
    };
    links?: Array<{
      href?: string;
      rel?: string;
    }>;
    purchase_units?: Array<{
      custom_id?: string;
      amount?: {
        currency_code?: string;
        value?: string;
      };
      payments?: {
        captures?: Array<{
          id?: string;
          status?: string;
          amount?: { currency_code?: string; value?: string };
        }>;
      };
    }>;
  };
}

async function verifyPayPalWebhookSignature(
  ctx: RequestContext,
  req: Request,
  baseUrl: string,
  accessToken: string,
  webhookId: string,
  rawEvent: unknown,
): Promise<boolean> {
  const authAlgo         = req.headers.get('paypal-auth-algo');
  const certUrl          = req.headers.get('paypal-cert-url');
  const transmissionId   = req.headers.get('paypal-transmission-id');
  const transmissionSig  = req.headers.get('paypal-transmission-sig');
  const transmissionTime = req.headers.get('paypal-transmission-time');

  if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
    return false;
  }

  try {
    const res = await resilientFetch(
      `${baseUrl}/v1/notifications/verify-webhook-signature`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          auth_algo:         authAlgo,
          cert_url:          certUrl,
          transmission_id:   transmissionId,
          transmission_sig:  transmissionSig,
          transmission_time: transmissionTime,
          webhook_id:        webhookId,
          webhook_event:     rawEvent,
        }),
      },
      {
        service: 'paypal-webhook-verify',
        timeoutMs: 8_000,
        maxRetries: 2,
        retryable: true, // Read-only cryptographic verification is idempotent
        ctx,
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      logWarn(ctx, 'PayPal verify-webhook-signature non-OK', {
        status: res.status,
        detail: errText.slice(0, 300),
      });
      return false;
    }

    const data = await res.json();
    return data.verification_status === 'SUCCESS';
  } catch (err) {
    logWarn(ctx, 'PayPal verify-webhook-signature failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

async function fetchVerifiedCapture(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  captureId: string,
): Promise<{
  id: string;
  status: string;
  custom_id?: string;
  amount?: { currency_code?: string; value?: string };
  supplementary_data?: { related_ids?: { order_id?: string } };
} | null> {
  const res = await resilientFetch(
    `${baseUrl}/v2/payments/captures/${encodeURIComponent(captureId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    {
      service: 'paypal-captures',
      timeoutMs: 8_000,
      maxRetries: 2,
      retryable: true,
      ctx,
    },
  );
  if (!res.ok) {
    logWarn(ctx, 'Could not verify capture via PayPal API', {
      captureId,
      status: res.status,
    });
    return null;
  }
  return await res.json();
}

async function webhookAutoRefundCapture(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  captureId: string,
  reasonNote: string,
): Promise<{ ok: boolean; refundId: string | null }> {
  try {
    const result = await sharedRefundPayPalCapture(
      ctx,
      accessToken,
      captureId,
      `webhook-auto-refund-${captureId}`,
      undefined,
      reasonNote.slice(0, 255),
      baseUrl,
    );

    if (!result.ok) {
      if (result.body.includes('CAPTURE_FULLY_REFUNDED')) {
        return { ok: true, refundId: captureId };
      }
      logError(ctx, 'PayPal webhook auto-refund failed', undefined, {
        captureId,
        status: result.status,
        detail: result.body.slice(0, 300),
      });
      return { ok: false, refundId: null };
    }

    return { ok: true, refundId: result.refundId ?? captureId };
  } catch (err) {
    logError(ctx, 'PayPal webhook auto-refund exception', err, { captureId });
    return { ok: false, refundId: null };
  }
}

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'paypal-webhook');
  const corsHeaders = getCorsHeaders(req, PAYPAL_WEBHOOK_ALLOW_HEADERS);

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
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'paypal-webhook',
      maxRequests: 120,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required env vars at the edge
    const supabaseUrl    = requireEnv('SUPABASE_URL');
    const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const ppBaseConfig   = getPayPalConfig();
    const mode           = (Deno.env.get('PAYPAL_MODE') ?? 'sandbox').trim().toLowerCase();
    const paypalConfig   = {
      ...ppBaseConfig,
      apiBase:
        Deno.env.get('PAYPAL_API_BASE')?.trim() ||
        (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'),
    };
    const paypalBase     = paypalConfig.apiBase;
    const webhookId      = (Deno.env.get('PAYPAL_WEBHOOK_ID') ?? '').trim();
    const clientIp       = getClientIp(req);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // SEC-07 Fail-closed: NEVER process webhooks without PAYPAL_WEBHOOK_ID configured
    if (!webhookId) {
      logError(ctx, 'CRITICAL: PAYPAL_WEBHOOK_ID is not configured. Rejecting webhook fail-closed.', undefined, {
        mode,
      });
      await logSecurityEvent(supabaseAdmin, {
        severity: 'high',
        eventType: 'webhook_misconfigured',
        source: 'paypal-webhook',
        ipAddress: clientIp,
        targetTable: 'paypal_webhook_events',
        targetId: 'paypal-webhook',
        metadata: {
          reason: 'PAYPAL_WEBHOOK_ID environment variable is missing',
          mode,
          user_agent: req.headers.get('user-agent'),
        },
      });
      return jsonResponse({ error: 'PayPal webhook verification is not configured' }, 503);
    }

    const payload = await parseJsonBody<PayPalWebhookPayload>(req);
    if (!payload?.id || !payload?.event_type) {
      return jsonResponse({ error: 'Invalid PayPal webhook payload' }, 400);
    }

    addContext(ctx, { paypalEventId: payload.id, eventType: payload.event_type });

    // 1. Authenticate with PayPal API and ALWAYS verify cryptographic webhook signature (SEC-07)
    const ppAccessToken = await getPayPalAccessToken(ctx, paypalConfig);

    const signatureVerified = await verifyPayPalWebhookSignature(
      ctx,
      req,
      paypalBase,
      ppAccessToken,
      webhookId,
      payload,
    );

    if (!signatureVerified) {
      logWarn(ctx, 'PayPal webhook signature verification failed');
      await logSecurityEvent(supabaseAdmin, {
        severity: 'high',
        eventType: 'webhook_signature_failed',
        source: 'paypal-webhook',
        ipAddress: clientIp,
        targetTable: 'paypal_webhook_events',
        targetId: payload.id,
        metadata: {
          paypal_event_id: payload.id,
          event_type: payload.event_type,
          headers: {
            paypal_auth_algo: req.headers.get('paypal-auth-algo'),
            paypal_cert_url: req.headers.get('paypal-cert-url'),
            paypal_transmission_id: req.headers.get('paypal-transmission-id'),
            paypal_transmission_time: req.headers.get('paypal-transmission-time'),
            has_transmission_sig: Boolean(req.headers.get('paypal-transmission-sig')),
            user_agent: req.headers.get('user-agent'),
          },
        },
      });
      return jsonResponse({ error: 'Invalid PayPal webhook signature' }, 401);
    }

    // 2. Check idempotency in paypal_webhook_events (only after valid signature)
    const { data: existingEvent, error: existingEventErr } = await supabaseAdmin
      .from('paypal_webhook_events')
      .select('id, processing_status, order_id')
      .eq('paypal_event_id', payload.id)
      .maybeSingle();

    if (existingEventErr) {
      logWarn(ctx, 'Failed to query existing paypal_webhook_events', {
        dbCode: existingEventErr.code,
        dbMessage: existingEventErr.message,
      });
    }

    if (
      existingEvent &&
      [
        'reconciled',
        'recovered_order_created',
        'auto_refunded',
        'needs_manual_review',
        'needs_manual_refund',
        'ignored',
      ].includes(existingEvent.processing_status)
    ) {
      return jsonResponse({
        received: true,
        idempotent: true,
        status: existingEvent.processing_status,
        orderId: existingEvent.order_id,
      });
    }

    const eventType = payload.event_type;
    const resource  = payload.resource ?? {};

    // Extract order and capture IDs depending on event type
    let paypalOrderId: string | null =
      resource.supplementary_data?.related_ids?.order_id ?? null;
    let captureId: string | null =
      resource.supplementary_data?.related_ids?.capture_id ?? null;
    let amountValue: number | null = resource.amount?.value
      ? Number(resource.amount.value)
      : null;
    let currencyCode: string | null = resource.amount?.currency_code ?? 'MXN';

    if (eventType === 'PAYMENT.CAPTURE.REFUNDED') {
      // In refund webhooks, resource.id is typically the Refund ID and the original
      // capture URL is linked via rel="up" (e.g. /v2/payments/captures/{captureId})
      if (!captureId && Array.isArray(resource.links)) {
        const upHref = resource.links.find((l) => l.rel === 'up')?.href;
        const match = upHref?.match(/\/captures\/([^/?]+)/i);
        if (match?.[1]) {
          captureId = match[1];
        }
      }
      if (!captureId) {
        captureId = resource.id ?? null;
      }
    } else if (eventType.startsWith('PAYMENT.CAPTURE.')) {
      captureId = captureId ?? resource.id ?? null;
    } else if (eventType.startsWith('CHECKOUT.ORDER.')) {
      paypalOrderId = resource.id ?? null;
      const unit = resource.purchase_units?.[0];
      if (unit?.amount?.value) {
        amountValue = Number(unit.amount.value);
        currencyCode = unit.amount.currency_code ?? 'MXN';
      }
      const firstCapture = unit?.payments?.captures?.[0];
      if (firstCapture?.id) {
        captureId = firstCapture.id;
      }
    }

    addContext(ctx, { paypalOrderId, captureId });

    // Upsert initial webhook log
    const { error: initialUpsertErr } = await supabaseAdmin.from('paypal_webhook_events').upsert(
      {
        paypal_event_id:    payload.id,
        event_type:         eventType,
        paypal_order_id:    paypalOrderId,
        paypal_capture_id:  captureId,
        resource_status:    resource.status ?? null,
        amount:             amountValue,
        currency:           currencyCode,
        signature_verified: signatureVerified,
        processing_status:  'received',
        raw_payload:        payload,
      },
      { onConflict: 'paypal_event_id' },
    );

    if (initialUpsertErr) {
      logError(ctx, 'Failed to upsert initial paypal_webhook_events row', initialUpsertErr);
    }

    const finishWebhook = async (
      status:
        | 'reconciled'
        | 'recovered_order_created'
        | 'auto_refunded'
        | 'needs_manual_refund'
        | 'needs_manual_review'
        | 'ignored'
        | 'failed',
      notes: string,
      orderId: string | null = null,
    ) => {
      const { error: updateErr } = await supabaseAdmin
        .from('paypal_webhook_events')
        .update({
          paypal_order_id:   paypalOrderId,
          paypal_capture_id: captureId,
          processing_status: status,
          processing_notes:  notes,
          order_id:          orderId,
          processed_at:      new Date().toISOString(),
        })
        .eq('paypal_event_id', payload.id);

      // Graceful fallback if DB check constraint has not yet added 'needs_manual_review'
      if (updateErr && status === 'needs_manual_review' && updateErr.code === '23514') {
        const { error: fallbackErr } = await supabaseAdmin
          .from('paypal_webhook_events')
          .update({
            paypal_order_id:   paypalOrderId,
            paypal_capture_id: captureId,
            processing_status: 'needs_manual_refund',
            processing_notes:  `[needs_manual_review] ${notes}`,
            order_id:          orderId,
            processed_at:      new Date().toISOString(),
          })
          .eq('paypal_event_id', payload.id);

        if (fallbackErr) {
          logError(ctx, 'Failed fallback update on paypal_webhook_events', fallbackErr, { status });
        }
      } else if (updateErr) {
        logError(ctx, 'Failed to finalize paypal_webhook_events row', updateErr, { status });
      }

      return jsonResponse({
        received: true,
        eventType,
        status,
        notes,
        orderId,
      });
    };

    // -------------------------------------------------------------------------
    // Case 1: CHECKOUT.ORDER.APPROVED
    // -------------------------------------------------------------------------
    if (eventType === 'CHECKOUT.ORDER.APPROVED' && paypalOrderId) {
      const { error: approvedErr } = await supabaseAdmin
        .from('paypal_payment_intents')
        .update({
          status:     'approved',
          updated_at: new Date().toISOString(),
        })
        .eq('paypal_order_id', paypalOrderId)
        .eq('status', 'created');

      if (approvedErr) {
        logWarn(ctx, 'Failed to mark paypal_payment_intents as approved', {
          dbCode: approvedErr.code,
          dbMessage: approvedErr.message,
        });
      }

      return await finishWebhook(
        'reconciled',
        `Order ${paypalOrderId} marked as approved.`,
      );
    }

    // -------------------------------------------------------------------------
    // Case 2: PAYMENT.CAPTURE.COMPLETED
    // -------------------------------------------------------------------------
    if (eventType === 'PAYMENT.CAPTURE.COMPLETED' && captureId) {
      // Defense-in-depth: always verify capture directly against PayPal REST API
      const verifiedCapture = await fetchVerifiedCapture(
        ctx,
        paypalBase,
        ppAccessToken,
        captureId,
      );

      if (!verifiedCapture || verifiedCapture.status !== 'COMPLETED') {
        return await finishWebhook(
          'failed',
          `Capture ${captureId} could not be verified as COMPLETED with PayPal API.`,
        );
      }

      // S-14: Enforce MXN currency on verified PayPal capture before order recovery
      const verifiedCurrency = verifiedCapture.amount?.currency_code?.toUpperCase();
      if (verifiedCurrency !== 'MXN') {
        return await finishWebhook(
          'needs_manual_review',
          `Capture ${captureId} currency mismatch: expected MXN, got ${verifiedCurrency ?? 'unknown'}.`,
        );
      }

      if (!paypalOrderId) {
        paypalOrderId =
          verifiedCapture.supplementary_data?.related_ids?.order_id ?? null;
        addContext(ctx, { paypalOrderId });
      }

      const verifiedAmount = verifiedCapture.amount?.value
        ? Number(verifiedCapture.amount.value)
        : amountValue;

      // 2a. Check if order already exists in `public.orders`
      let existingOrder: { id: string; status: string } | null = null;

      if (paypalOrderId) {
        const { data: ordByOrderId, error: ordErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', paypalOrderId)
          .maybeSingle();
        if (ordErr) {
          logWarn(ctx, 'Error looking up order by paypalOrderId', { dbCode: ordErr.code, dbMessage: ordErr.message });
        }
        existingOrder = ordByOrderId;
      }

      if (!existingOrder) {
        const { data: ordByCaptureId, error: capOrdErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', captureId)
          .maybeSingle();
        if (capOrdErr) {
          logWarn(ctx, 'Error looking up order by captureId', { dbCode: capOrdErr.code, dbMessage: capOrdErr.message });
        }
        existingOrder = ordByCaptureId;
      }

      if (existingOrder) {
        addContext(ctx, { orderId: existingOrder.id });
        if (paypalOrderId) {
          const { error: intentCompletedErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              paypal_capture_id: captureId,
              captured_amount:   verifiedAmount,
              order_id:          existingOrder.id,
              status:            'completed',
              updated_at:        new Date().toISOString(),
            })
            .eq('paypal_order_id', paypalOrderId);

          if (intentCompletedErr) {
            logWarn(ctx, 'Failed to update paypal_payment_intents to completed', {
              dbCode: intentCompletedErr.code,
              dbMessage: intentCompletedErr.message,
            });
          }
        }

        return await finishWebhook(
          'reconciled',
          `Capture ${captureId} matches existing order ${existingOrder.id}.`,
          existingOrder.id,
        );
      }

      // 2b. No order in `public.orders` yet! Look up payment intent to recover
      //     (Wait 2.5 seconds first in case synchronous `create-order` is currently in-flight)
      await new Promise((r) => setTimeout(r, 2500));

      if (paypalOrderId) {
        const { data: recheckOrder, error: recheckErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', paypalOrderId)
          .maybeSingle();

        if (recheckErr) {
          logWarn(ctx, 'Recheck order lookup failed', { dbCode: recheckErr.code, dbMessage: recheckErr.message });
        }

        if (recheckOrder) {
          addContext(ctx, { orderId: recheckOrder.id });
          const { error: recheckIntentErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              paypal_capture_id: captureId,
              captured_amount:   verifiedAmount,
              order_id:          recheckOrder.id,
              status:            'completed',
              updated_at:        new Date().toISOString(),
            })
            .eq('paypal_order_id', paypalOrderId);

          if (recheckIntentErr) {
            logWarn(ctx, 'Failed to update paypal_payment_intents after recheck', {
              dbCode: recheckIntentErr.code,
              dbMessage: recheckIntentErr.message,
            });
          }

          return await finishWebhook(
            'reconciled',
            `Capture ${captureId} reconciled after in-flight create-order completed (${recheckOrder.id}).`,
            recheckOrder.id,
          );
        }
      }

      const { data: intent, error: intentLookupErr } = paypalOrderId
        ? await supabaseAdmin
            .from('paypal_payment_intents')
            .select('*')
            .eq('paypal_order_id', paypalOrderId)
            .maybeSingle()
        : { data: null, error: null };

      if (intentLookupErr) {
        logError(ctx, 'Failed to look up paypal_payment_intents', intentLookupErr);
      }

      if (intent) {
        // Attempt to create the order atomically using the stored session and intent metadata
        const { data: recoveredOrder, error: rpcErr } = await supabaseAdmin.rpc(
          'create_order_atomic',
          {
            p_customer_id:       intent.customer_id ?? null,
            p_event_id:          intent.event_id,
            p_session_id:        intent.session_id,
            p_coupon_id:         intent.coupon_id ?? null,
            p_payment_provider:  'paypal',
            p_payment_reference: paypalOrderId ?? captureId,
            p_guest_email:       intent.guest_email ?? null,
            p_guest_name:        intent.guest_name ?? null,
            p_expected_total:    verifiedAmount ?? Number(intent.expected_total),
          },
        );

        if (!rpcErr && recoveredOrder) {
          const ord = recoveredOrder as { id: string; access_token: string };
          addContext(ctx, { orderId: ord.id });

          const { error: recoveredIntentErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              paypal_capture_id: captureId,
              captured_amount:   verifiedAmount,
              order_id:          ord.id,
              status:            'recovered_by_webhook',
              error_message:     null,
              updated_at:        new Date().toISOString(),
            })
            .eq('id', intent.id);

          if (recoveredIntentErr) {
            logWarn(ctx, 'Failed to update paypal_payment_intents to recovered_by_webhook', {
              dbCode: recoveredIntentErr.code,
              dbMessage: recoveredIntentErr.message,
            });
          }

          // Send transactional QR ticket email via Resend
          try {
            const { error: emailInvokeErr } = await supabaseAdmin.functions.invoke('send-ticket-email', {
              body: {
                orderId:     ord.id,
                accessToken: ord.access_token,
              },
            });
            if (emailInvokeErr) {
              logWarn(ctx, 'Webhook send-ticket-email returned an error', {
                errorMessage: emailInvokeErr.message,
              });
            }
          } catch (emailErr) {
            logWarn(ctx, 'Webhook send-ticket-email invocation threw an exception', {
              error: emailErr instanceof Error ? emailErr.message : String(emailErr),
            });
          }

          return await finishWebhook(
            'recovered_order_created',
            `Orphaned capture ${captureId} recovered automatically into order ${ord.id}.`,
            ord.id,
          );
        }

        // Order recovery failed (e.g., locks expired) → Auto-refund the buyer!
        const errMessage = rpcErr?.message ?? 'Could not create order from webhook';
        logError(ctx, 'Webhook order recovery failed; attempting PayPal auto-refund', rpcErr, {
          intentId: intent.id,
        });
        const refundResult = await webhookAutoRefundCapture(
          ctx,
          paypalBase,
          ppAccessToken,
          captureId,
          'Reembolso automático BoletoCoqueto: tiempo de reserva expirado antes de confirmar la orden.',
        );

        const newIntentStatus = refundResult.ok
          ? 'auto_refunded'
          : 'needs_manual_refund';

        const { error: refundIntentErr } = await supabaseAdmin
          .from('paypal_payment_intents')
          .update({
            paypal_capture_id: captureId,
            paypal_refund_id:  refundResult.refundId,
            captured_amount:   verifiedAmount,
            status:            newIntentStatus,
            error_message:     errMessage,
            updated_at:        new Date().toISOString(),
          })
          .eq('id', intent.id);

        if (refundIntentErr) {
          logError(ctx, 'CRITICAL: Failed to update paypal_payment_intents after webhook auto-refund', refundIntentErr, {
            intentId: intent.id,
            newIntentStatus,
          });
        }

        // Rule 6: Never leak raw DB rpcErr.message into HTTP webhook response
        return await finishWebhook(
          newIntentStatus,
          `Order recovery failed. Auto-refund ${refundResult.ok ? 'succeeded' : 'FAILED'}.`,
        );
      }

      // SEC-07: Do NOT blindly auto-refund orphaned captures without an intent record.
      // Mark as needs_manual_review and alert security team for manual inspection.
      await logSecurityEvent(supabaseAdmin, {
        severity: 'critical',
        eventType: 'paypal_orphaned_capture_manual_review',
        source: 'paypal-webhook',
        ipAddress: clientIp,
        targetTable: 'paypal_webhook_events',
        targetId: captureId,
        metadata: {
          paypal_event_id: payload.id,
          paypal_order_id: paypalOrderId,
          paypal_capture_id: captureId,
          amount: verifiedAmount,
          currency: currencyCode,
        },
      });

      return await finishWebhook(
        'needs_manual_review',
        `Orphaned capture ${captureId} (order ${paypalOrderId ?? 'unknown'}) has no matching paypal_payment_intents record. Marked for manual review without auto-refund.`,
      );
    }

    // -------------------------------------------------------------------------
    // Case 3: PAYMENT.CAPTURE.REFUNDED / REVERSED / DENIED (SEC-07)
    // -------------------------------------------------------------------------
    if (
      eventType === 'PAYMENT.CAPTURE.REFUNDED' ||
      eventType === 'PAYMENT.CAPTURE.REVERSED'
    ) {
      let verifiedCaptureStatus: string | null = null;

      // Verify real capture state against PayPal API whenever captureId is available
      if (captureId) {
        const verifiedCapture = await fetchVerifiedCapture(
          ctx,
          paypalBase,
          ppAccessToken,
          captureId,
        );
        if (verifiedCapture) {
          verifiedCaptureStatus = verifiedCapture.status ?? null;
          if (!paypalOrderId) {
            paypalOrderId =
              verifiedCapture.supplementary_data?.related_ids?.order_id ?? null;
            addContext(ctx, { paypalOrderId });
          }
          // Reject contradictory state if PayPal API still reports capture as COMPLETED
          if (verifiedCapture.status === 'COMPLETED') {
            await logSecurityEvent(supabaseAdmin, {
              severity: 'high',
              eventType: 'paypal_refund_state_mismatch',
              source: 'paypal-webhook',
              ipAddress: clientIp,
              metadata: {
                paypal_event_id: payload.id,
                paypal_event_type: eventType,
                paypal_order_id: paypalOrderId,
                paypal_capture_id: captureId,
                verified_capture_status: verifiedCapture.status,
              },
            });
            return await finishWebhook(
              'failed',
              `PayPal API still reports capture ${captureId} as COMPLETED despite ${eventType}.`,
            );
          }
        }
      }

      // Resolve paypalOrderId / order_id from paypal_payment_intents if still missing
      let intentOrderId: string | null = null;
      if (!paypalOrderId && captureId) {
        const { data: intentByCapture, error: intentCapErr } = await supabaseAdmin
          .from('paypal_payment_intents')
          .select('paypal_order_id, order_id')
          .eq('paypal_capture_id', captureId)
          .maybeSingle();
        if (intentCapErr) {
          logWarn(ctx, 'Error resolving intent by captureId', { dbCode: intentCapErr.code, dbMessage: intentCapErr.message });
        }
        if (intentByCapture) {
          paypalOrderId = intentByCapture.paypal_order_id ?? null;
          intentOrderId = intentByCapture.order_id ?? null;
          addContext(ctx, { paypalOrderId, orderId: intentOrderId });
        }
      }

      // Locate matching order in public.orders
      let matchedOrder: { id: string; status: string } | null = null;
      if (paypalOrderId) {
        const { data: ordByOrderId, error: ordErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', paypalOrderId)
          .maybeSingle();
        if (ordErr) {
          logWarn(ctx, 'Error locating order by paypalOrderId for refund webhook', { dbCode: ordErr.code, dbMessage: ordErr.message });
        }
        matchedOrder = ordByOrderId;
      }
      if (!matchedOrder && captureId) {
        const { data: ordByCaptureId, error: capErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', captureId)
          .maybeSingle();
        if (capErr) {
          logWarn(ctx, 'Error locating order by captureId for refund webhook', { dbCode: capErr.code, dbMessage: capErr.message });
        }
        matchedOrder = ordByCaptureId;
      }
      if (!matchedOrder && intentOrderId) {
        const { data: ordById, error: idErr } = await supabaseAdmin
          .from('orders')
          .select('id, status')
          .eq('id', intentOrderId)
          .maybeSingle();
        if (idErr) {
          logWarn(ctx, 'Error locating order by intentOrderId for refund webhook', { dbCode: idErr.code, dbMessage: idErr.message });
        }
        matchedOrder = ordById;
      }

      if (matchedOrder) {
        addContext(ctx, { orderId: matchedOrder.id });
        if (matchedOrder.status !== 'refunded') {
          const { error: orderRefundErr } = await supabaseAdmin
            .from('orders')
            .update({
              status: 'refunded',
              updated_at: new Date().toISOString(),
            })
            .eq('id', matchedOrder.id);

          if (orderRefundErr) {
            logError(ctx, 'CRITICAL: Failed to mark order as refunded from webhook', orderRefundErr, {
              orderId: matchedOrder.id,
            });
          }
        }

        // Cancel any pending ticket transfers for this refunded/charged-back order
        const { error: transferCancelErr } = await supabaseAdmin
          .from('ticket_transfers')
          .update({ status: 'cancelled' })
          .eq('order_id', matchedOrder.id)
          .eq('status', 'pending');

        if (transferCancelErr) {
          logError(ctx, 'Failed to cancel pending ticket transfers for refunded order', transferCancelErr, {
            orderId: matchedOrder.id,
          });
        }
      }

      const isAuthorizedInternalRefund =
        eventType === 'PAYMENT.CAPTURE.REFUNDED' && matchedOrder?.status === 'refunded';

      // Update reconciliation intent ledger only for external refunds / chargebacks
      if (!isAuthorizedInternalRefund) {
        if (paypalOrderId) {
          const { error: intentRefundErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              status: 'refunded_externally',
              updated_at: new Date().toISOString(),
            })
            .eq('paypal_order_id', paypalOrderId)
            .neq('status', 'auto_refunded');

          if (intentRefundErr) {
            logWarn(ctx, 'Failed to update paypal_payment_intents to refunded_externally by orderId', {
              dbCode: intentRefundErr.code,
              dbMessage: intentRefundErr.message,
            });
          }
        } else if (captureId) {
          const { error: intentRefundErr } = await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              status: 'refunded_externally',
              updated_at: new Date().toISOString(),
            })
            .eq('paypal_capture_id', captureId)
            .neq('status', 'auto_refunded');

          if (intentRefundErr) {
            logWarn(ctx, 'Failed to update paypal_payment_intents to refunded_externally by captureId', {
              dbCode: intentRefundErr.code,
              dbMessage: intentRefundErr.message,
            });
          }
        }
      }

      await logSecurityEvent(supabaseAdmin, {
        severity: isAuthorizedInternalRefund ? 'info' : 'critical',
        eventType: isAuthorizedInternalRefund
          ? 'paypal_refund_webhook_confirmed'
          : 'paypal_external_refund_or_chargeback',
        source: 'paypal-webhook',
        ipAddress: clientIp,
        targetTable: matchedOrder ? 'orders' : 'paypal_webhook_events',
        targetId: matchedOrder?.id ?? paypalOrderId ?? captureId ?? payload.id,
        metadata: {
          paypal_event_id: payload.id,
          paypal_event_type: eventType,
          paypal_order_id: paypalOrderId,
          paypal_capture_id: captureId,
          order_id: matchedOrder?.id ?? null,
          previous_order_status: matchedOrder?.status ?? null,
          authorized_internal_refund: isAuthorizedInternalRefund,
          amount: amountValue,
          currency: currencyCode,
          verified_capture_status: verifiedCaptureStatus,
        },
      });

      return await finishWebhook(
        'reconciled',
        `Processed ${eventType} for PayPal order ${paypalOrderId ?? 'unknown'}${
          matchedOrder ? ` (order ${matchedOrder.id} marked refunded & pending transfers cancelled)` : ''
        }.`,
        matchedOrder?.id ?? null,
      );
    }

    if (eventType === 'PAYMENT.CAPTURE.DENIED') {
      if (paypalOrderId) {
        const { error: deniedErr } = await supabaseAdmin
          .from('paypal_payment_intents')
          .update({
            status:     'denied',
            updated_at: new Date().toISOString(),
          })
          .eq('paypal_order_id', paypalOrderId)
          .not('status', 'in', '("auto_refunded","completed")');

        if (deniedErr) {
          logWarn(ctx, 'Failed to update paypal_payment_intents to denied', {
            dbCode: deniedErr.code,
            dbMessage: deniedErr.message,
          });
        }
      }

      return await finishWebhook(
        'reconciled',
        `Processed ${eventType} for order ${paypalOrderId ?? 'unknown'}.`,
      );
    }

    return await finishWebhook('ignored', `Unhandled event type: ${eventType}`);
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders, 'Internal webhook error');
  }
});
