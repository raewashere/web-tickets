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

// ---------------------------------------------------------------------------
// PayPal helpers
// ---------------------------------------------------------------------------

async function getPayPalAccessToken(baseUrl: string, clientId: string, secret: string): Promise<string> {
  const credentials = btoa(`${clientId}:${secret}`);
  const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new Error(`PayPal token error: ${await res.text()}`);
  const data = await res.json();
  return data.access_token as string;
}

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
  baseUrl: string,
  accessToken: string,
  paypalOrderId: string,
): Promise<PayPalOrder> {
  const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`PayPal order lookup error: ${await res.text()}`);
  return await res.json();
}

async function capturePayPalOrder(
  baseUrl: string,
  accessToken: string,
  paypalOrderId: string,
): Promise<PayPalOrder> {
  const res = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) throw new Error(`PayPal capture error: ${await res.text()}`);
  return await res.json();
}

async function refundPayPalCapture(
  baseUrl: string,
  accessToken: string,
  captureId: string,
): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': `refund-${captureId}`,
      },
      body: '{}',
    });
    if (!res.ok) {
      console.error(`CRITICAL: PayPal auto-refund failed for capture ${captureId}: ${await res.text()}`);
      return false;
    }
    console.log(`PayPal capture ${captureId} auto-refunded.`);
    return true;
  } catch (err) {
    console.error(`CRITICAL: PayPal auto-refund error for capture ${captureId}:`, err);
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
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // -------------------------------------------------------------------------
    // 1. Resolve caller identity — authenticated user OR guest
    // -------------------------------------------------------------------------
    const authHeader = req.headers.get('Authorization');

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    let user: { id: string; email?: string } | null = null;

    if (authHeader) {
      const supabaseAnon = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user: authUser }, error: authError } = await supabaseAnon.auth.getUser();
      if (!authError && authUser) {
        user = authUser;
      }
    }

    // -------------------------------------------------------------------------
    // 2. Parse body
    // `isFree` from the client is IGNORED — the server decides based on the
    // computed total (0 → courtesy, > 0 → PayPal capture required).
    // -------------------------------------------------------------------------
    const body = await req.json() as {
      paypalOrderId?: string;
      sessionId:      string;
      eventId:        string;
      couponId?:      string | null;
      guestEmail?:    string;     // Required for guests
      guestName?:     string;
    };

    const { paypalOrderId, sessionId, eventId, couponId, guestEmail, guestName } = body;

    const jsonResponse = (payload: unknown, status: number) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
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
      const { data: existingOrder } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('payment_provider', 'paypal')
        .eq('payment_reference', paypalOrderId)
        .maybeSingle();

      if (existingOrder) {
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
      console.warn('calculate_checkout_quote error:', quoteErr);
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

      const clientId     = Deno.env.get('PAYPAL_CLIENT_ID');
      const clientSecret = Deno.env.get('PAYPAL_CLIENT_SECRET');
      const mode         = Deno.env.get('PAYPAL_MODE') ?? 'sandbox';

      if (!clientId || !clientSecret) {
        return jsonResponse({ error: 'Pasarela de pago no configurada.' }, 503);
      }

      paypalBase = mode === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';

      ppAccessToken = await getPayPalAccessToken(paypalBase, clientId, clientSecret);

      // 4a. Verify BEFORE capturing: approved (or already completed), bound to this session, right amount
      const ppOrder = await getPayPalOrder(paypalBase, ppAccessToken, paypalOrderId);
      const unit = ppOrder.purchase_units?.[0];

      if (ppOrder.status !== 'APPROVED' && ppOrder.status !== 'COMPLETED') {
        return jsonResponse({ error: `Pago PayPal no aprobado: ${ppOrder.status}` }, 402);
      }
      if (unit?.custom_id !== sessionId) {
        console.warn(`PayPal order ${paypalOrderId} custom_id mismatch for session ${sessionId}`);
        return jsonResponse({ error: 'La orden de pago no corresponde a esta compra.' }, 400);
      }
      if (unit?.amount?.currency_code !== 'MXN' || !amountsMatch(unit?.amount?.value, expectedTotal)) {
        console.warn(`PayPal amount mismatch: ${unit?.amount?.value} ${unit?.amount?.currency_code} vs ${expectedTotal} MXN`);
        return jsonResponse({ error: 'El monto del pago no coincide con el total de la orden. Por favor reinicia el pago.' }, 409);
      }

      // 4b. Capture (or reuse capture if already COMPLETED) and verify the captured amount
      const captureResult =
        ppOrder.status === 'COMPLETED'
          ? ppOrder
          : await capturePayPalOrder(paypalBase, ppAccessToken, paypalOrderId);

      const capture = captureResult.purchase_units?.[0]?.payments?.captures?.[0];
      captureId = capture?.id ?? null;

      if (captureResult.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') {
        return jsonResponse({ error: `Pago PayPal no completado: ${captureResult.status}` }, 402);
      }

      if (capture.amount?.currency_code !== 'MXN' || !amountsMatch(capture.amount?.value, expectedTotal)) {
        console.error(`CRITICAL: captured amount ${capture.amount?.value} differs from expected ${expectedTotal}`);
        const refunded = await refundPayPalCapture(paypalBase, ppAccessToken, capture.id);

        await supabaseAdmin
          .from('paypal_payment_intents')
          .update({
            paypal_capture_id: capture.id,
            captured_amount:   Number(capture.amount?.value ?? 0),
            status:            refunded ? 'auto_refunded' : 'needs_manual_refund',
            error_message:     `Captured amount ${capture.amount?.value} differs from expected ${expectedTotal}`,
            updated_at:        new Date().toISOString(),
          })
          .eq('paypal_order_id', paypalOrderId);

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
        const { data: concurrentOrder } = await supabaseAdmin
          .from('orders')
          .select('*')
          .eq('payment_provider', 'paypal')
          .eq('payment_reference', paypalOrderId)
          .maybeSingle();

        if (concurrentOrder) {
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

      console.error('create_order_atomic error:', rpcErr);
      let refunded = false;
      if (captureId) {
        refunded = await refundPayPalCapture(paypalBase, ppAccessToken, captureId);
        if (!refunded) {
          console.error(`CRITICAL: PayPal capture ${captureId} (order ${paymentReference}) succeeded but DB order failed and auto-refund failed. Needs manual refund.`);
        }

        if (paypalOrderId) {
          await supabaseAdmin
            .from('paypal_payment_intents')
            .update({
              paypal_capture_id: captureId,
              captured_amount:   expectedTotal,
              status:            refunded ? 'auto_refunded' : 'needs_manual_refund',
              error_message:     rpcErr.message,
              updated_at:        new Date().toISOString(),
            })
            .eq('paypal_order_id', paypalOrderId);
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

    if (paypalOrderId) {
      await supabaseAdmin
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
    }

    const ticketUrl = `${storeBaseUrl.replace(/\/$/, '')}/ticket/${order.id}?token=${order.access_token}`;

    // 6a. Transactional email channel: Resend via send-ticket-email (for BOTH guests and authenticated users)
    if (order.id) {
      try {
        await supabaseAdmin.functions.invoke('send-ticket-email', {
          body: {
            orderId:     order.id,
            accessToken: order.access_token,
          },
        });
      } catch (emailErr) {
        console.warn('send-ticket-email invocation warning:', emailErr);
      }
    }

    // -------------------------------------------------------------------------
    // 7. Return result
    // -------------------------------------------------------------------------
    return new Response(
      JSON.stringify({
        order: orderResult,
        ticketUrl,      // Always return the public ticket URL (works for guests + auth)
        isGuest: !user,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    console.error('create-order error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
