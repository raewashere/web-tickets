// supabase/functions/create-paypal-order/index.ts
// Edge Function: Creates a PayPal order and returns the orderID to the client.
// The client then renders the PayPal SDK button which captures the payment.
//
// Supports BOTH authenticated users and guests.
// Guests must provide guestEmail in the request body (no Authorization header needed).
//
// Environment variables required (set in Supabase Dashboard → Edge Functions → Secrets):
//   PAYPAL_CLIENT_ID     – PayPal REST API client ID
//   PAYPAL_CLIENT_SECRET – PayPal REST API client secret
//   PAYPAL_MODE          – "sandbox" | "live"  (default: sandbox)

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/security.ts';
import {
  RequestContext,
  UpstreamError,
  addContext,
  createRequestContext,
  logWarn,
  parseJsonBody,
  resilientFetch,
  toErrorResponse,
} from '../_shared/resilience.ts';
import {
  getPayPalAccessToken,
  getPayPalConfig,
  requireSupabaseEnv,
} from '../_shared/paypal.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

// ---------------------------------------------------------------------------
// PayPal helpers
// ---------------------------------------------------------------------------

async function createPayPalOrder(
  ctx: RequestContext,
  baseUrl: string,
  accessToken: string,
  amountMXN: number,
  description: string,
  sessionId: string,
): Promise<{ id: string; status: string }> {
  // Generate idempotency key ONCE outside retries (Rule 4)
  const idempotencyKey = crypto.randomUUID();
  const res = await resilientFetch(
    `${baseUrl}/v2/checkout/orders`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': idempotencyKey,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            description,
            // Binds the PayPal order to the checkout session; verified in create-order
            custom_id: sessionId,
            amount: {
              currency_code: 'MXN',
              value: amountMXN.toFixed(2),
            },
          },
        ],
      }),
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
    throw new UpstreamError('paypal-orders', `Order creation failed (${res.status}): ${errText.slice(0, 300)}`, {
      status: 502,
      userMessage: 'No se pudo iniciar el pago con PayPal. Intenta de nuevo.',
    });
  }

  return await res.json();
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'create-paypal-order');
  const corsHeaders = getCorsHeaders(req);

  // Handle CORS preflight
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
      endpoint: 'create-paypal-order',
      maxRequests: 15,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate Supabase + PayPal env vars before doing DB work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();
    const ppBaseConfig = getPayPalConfig();
    const mode = (Deno.env.get('PAYPAL_MODE') ?? 'sandbox').trim().toLowerCase();
    const paypalConfig = {
      ...ppBaseConfig,
      apiBase:
        Deno.env.get('PAYPAL_API_BASE')?.trim() ||
        (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'),
    };

    // -------------------------------------------------------------------------
    // 1. Resolve caller identity — authenticated user OR guest
    // -------------------------------------------------------------------------
    const authHeader = req.headers.get('Authorization');
    const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim() ?? '';
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    let user: { id: string; email?: string } | null = null;

    if (authHeader && bearerToken && bearerToken !== anonKey) {
      // Authenticated user — validate JWT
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
    // 2. Parse and validate body
    // amountMXN from the client is IGNORED — the amount is computed server-side.
    // -------------------------------------------------------------------------
    const body = await parseJsonBody<{
      eventId:     string;
      sessionId:   string;
      couponId?:   string | null;
      guestEmail?: string;   // Required when no Authorization header
      guestName?:  string;
    }>(req);

    const { eventId, sessionId, couponId, guestEmail, guestName } = body;
    addContext(ctx, { eventId: eventId || null, sessionId: sessionId || null });

    // Must have a logged-in user OR a guest email
    if (!user && (!guestEmail || guestEmail.trim() === '')) {
      return jsonResponse({ error: 'Se requiere autenticación o correo electrónico de invitado.' }, 401);
    }

    if (!eventId || !sessionId) {
      return jsonResponse({ error: 'Payload inválido. Se requiere eventId y sessionId.' }, 400);
    }

    // -------------------------------------------------------------------------
    // 3. Server-side quote: validates locks belong to the event, applies coupon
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
      return jsonResponse(
        { error: 'No se encontraron reservas activas válidas para este evento. Por favor reinicia el checkout.' },
        409,
      );
    }

    const amountMXN = Number((quote as { total: number }).total);

    if (!(amountMXN > 0)) {
      return jsonResponse({ error: 'Esta orden no requiere pago.' }, 400);
    }

    const { data: eventRow, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('name')
      .eq('id', eventId)
      .maybeSingle();

    if (eventErr) {
      logWarn(ctx, 'Non-blocking event name lookup failed', {
        dbCode: eventErr.code,
        dbMessage: eventErr.message,
      });
    }

    // -------------------------------------------------------------------------
    // 4. Create PayPal order & record reconciliation intent
    // -------------------------------------------------------------------------
    const ppAccessToken = await getPayPalAccessToken(ctx, paypalConfig);
    const ppOrder = await createPayPalOrder(
      ctx,
      paypalConfig.apiBase,
      ppAccessToken,
      amountMXN,
      `BoletoCoqueto — ${eventRow?.name ?? 'Boletos'}`.slice(0, 127),
      sessionId,
    );
    addContext(ctx, { paypalOrderId: ppOrder.id });

    // Record intent in paypal_payment_intents for asynchronous webhook reconciliation
    const { error: intentErr } = await supabaseAdmin
      .from('paypal_payment_intents')
      .upsert(
        {
          paypal_order_id: ppOrder.id,
          session_id:      sessionId,
          event_id:        eventId,
          coupon_id:       couponId ?? null,
          customer_id:     user?.id ?? null,
          guest_email:     guestEmail?.trim() ?? null,
          guest_name:      guestName?.trim() ?? null,
          expected_total:  amountMXN,
          currency:        'MXN',
          status:          'created',
          updated_at:      new Date().toISOString(),
        },
        { onConflict: 'paypal_order_id' },
      );

    if (intentErr) {
      // Non-blocking warning if migration 024 hasn't been applied yet
      logWarn(ctx, 'paypal_payment_intents upsert warning', {
        dbCode: intentErr.code,
        dbMessage: intentErr.message,
      });
    }

    // -------------------------------------------------------------------------
    // 5. Return PayPal orderID (client will render PayPal buttons and capture)
    // -------------------------------------------------------------------------
    return jsonResponse(
      {
        paypalOrderId: ppOrder.id,
        paypalStatus:  ppOrder.status,
        amount:        amountMXN,
        currency:      'MXN',
        // Echo back so the client can forward to create-order
        isGuest:    !user,
        guestEmail: guestEmail ?? null,
        guestName:  guestName  ?? null,
      },
      200,
    );
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders);
  }
});
