// supabase/functions/apply-coupon/index.ts
// Edge Function: Server-side coupon validation & discount calculation (SEC-14, SEC-15).
// Computes all discounts 100% server-side from active `ticket_locks` via
// `calculate_checkout_quote` (NEVER trusts client-supplied subtotal or items)
// and unifies invalid-coupon responses to eliminate coupon enumeration oracles.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/security.ts';
import {
  addContext,
  createRequestContext,
  logError,
  logWarn,
  parseJsonBody,
  requireEnv,
  toErrorResponse,
} from '../_shared/resilience.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

const INVALID_COUPON_MESSAGE =
  'El código de cupón no es válido o no aplica para esta compra.';

interface CouponRow {
  id: string;
  event_id: string | null;
  ticket_sku: string | null;
  code: string;
  type: 'courtesy' | 'percentage' | 'fixed' | 'bogo';
  value: number | null;
  max_uses: number | null;
  uses_count: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
}

interface QuoteResult {
  subtotal: number;
  discount: number;
  total: number;
  commission: number;
  commission_rate: number;
  coupon_id: string | null;
  currency: string;
}

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'apply-coupon');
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
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'apply-coupon',
      maxRequests: 20,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required environment variables before DB work
    const supabaseUrl = requireEnv('SUPABASE_URL');
    const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

    // 1. Parse body — client-supplied `subtotal` and `items` are strictly IGNORED (SEC-14)
    const body = await parseJsonBody<{
      code?: string;
      eventId?: string;
      sessionId?: string;
      subtotal?: number;
      items?: unknown;
    }>(req);

    const codeClean = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

    addContext(ctx, { eventId: eventId || null, sessionId: sessionId || null });

    if (!codeClean || !eventId || !sessionId) {
      return jsonResponse({ error: 'Se requieren code, eventId y sessionId.' }, 400);
    }

    if (sessionId.length < 8) {
      return jsonResponse({
        valid: false,
        message: 'Debes tener boletos reservados para aplicar un cupón.',
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // 2. Verify caller has active server-side ticket locks before touching coupons (anti-enumeration)
    const { data: activeLocks, error: locksErr } = await supabaseAdmin
      .from('ticket_locks')
      .select('id')
      .eq('session_id', sessionId)
      .gt('locked_until', new Date().toISOString())
      .limit(1);

    if (locksErr) {
      logError(ctx, 'Failed to query active ticket_locks', locksErr);
      return jsonResponse({
        valid: false,
        message: 'No pudimos verificar tu reserva. Intenta de nuevo.',
      }, 500);
    }

    if (!activeLocks || activeLocks.length === 0) {
      return jsonResponse({
        valid: false,
        message: 'Tu reserva ha expirado. Selecciona tus boletos nuevamente.',
      });
    }

    // 3. Look up coupon and validate scope/window/usage with unified error message
    const { data: coupon, error: couponErr } = await supabaseAdmin
      .from('coupons')
      .select('id, event_id, ticket_sku, code, type, value, max_uses, uses_count, valid_from, valid_until, is_active')
      .eq('code', codeClean)
      .eq('is_active', true)
      .maybeSingle<CouponRow>();

    if (couponErr) {
      logWarn(ctx, 'Error querying coupon', { dbCode: couponErr.code, dbMessage: couponErr.message });
      return jsonResponse({ valid: false, message: INVALID_COUPON_MESSAGE });
    }

    if (!coupon) {
      return jsonResponse({ valid: false, message: INVALID_COUPON_MESSAGE });
    }

    addContext(ctx, { couponId: coupon.id });

    const now = new Date();
    const wrongEvent = Boolean(coupon.event_id && coupon.event_id !== eventId);
    const notYetValid = Boolean(coupon.valid_from && new Date(coupon.valid_from) > now);
    const expired = Boolean(coupon.valid_until && new Date(coupon.valid_until) < now);
    const exhausted = coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses;

    if (wrongEvent || notYetValid || expired || exhausted) {
      return jsonResponse({ valid: false, message: INVALID_COUPON_MESSAGE });
    }

    // 4. Compute discount 100% server-side from actual ticket_locks via calculate_checkout_quote
    const { data: quoteRaw, error: quoteErr } = await supabaseAdmin.rpc(
      'calculate_checkout_quote',
      {
        p_session_id: sessionId,
        p_event_id: eventId,
        p_coupon_id: coupon.id,
      },
    );

    if (quoteErr || !quoteRaw) {
      logWarn(ctx, 'calculate_checkout_quote failed', {
        dbCode: quoteErr?.code ?? null,
        dbMessage: quoteErr?.message ?? null,
      });
      if (quoteErr?.code === 'P0001') {
        return jsonResponse({
          valid: false,
          message: 'Tu reserva ha expirado. Selecciona tus boletos nuevamente.',
        });
      }
      return jsonResponse({ valid: false, message: INVALID_COUPON_MESSAGE });
    }

    const quote = quoteRaw as QuoteResult;
    const discountAmount = Number(quote.discount ?? 0);

    if (!quote.coupon_id) {
      // Helpful UX exception for valid event BOGO (2x1) coupons when buyer selected only 1 eligible ticket
      if (coupon.type === 'bogo') {
        const targetSku = coupon.ticket_sku?.trim().toUpperCase() || null;
        let hasEligibleTicket = !targetSku && Number(quote.subtotal ?? 0) > 0;

        if (targetSku) {
          const { data: locks, error: bogoLocksErr } = await supabaseAdmin
            .from('ticket_locks')
            .select('quantity, ticket_types(sku)')
            .eq('session_id', sessionId)
            .gt('locked_until', new Date().toISOString());

          if (bogoLocksErr) {
            logWarn(ctx, 'Failed to query ticket_locks for BOGO eligibility check', {
              dbCode: bogoLocksErr.code,
              dbMessage: bogoLocksErr.message,
            });
          }

          hasEligibleTicket = (locks ?? []).some((row) => {
            const tt = (row as { ticket_types?: { sku?: string } | null }).ticket_types;
            return Boolean(tt?.sku && tt.sku.trim().toUpperCase() === targetSku);
          });
        }

        if (hasEligibleTicket) {
          return jsonResponse({
            valid: false,
            message: 'La promoción 2x1 requiere al menos 2 boletos del mismo tipo.',
          });
        }
      }

      return jsonResponse({ valid: false, message: INVALID_COUPON_MESSAGE });
    }

    // 5. Return server-calculated discount
    return jsonResponse({
      valid: true,
      couponId: coupon.id,
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      ticketSku: coupon.ticket_sku,
      discountAmount,
      subtotal: Number(quote.subtotal ?? 0),
      total: Number(quote.total ?? 0),
      message: '¡Cupón aplicado exitosamente!',
    });
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders);
  }
});
