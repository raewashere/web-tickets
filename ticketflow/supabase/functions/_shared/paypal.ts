// supabase/functions/_shared/paypal.ts
// Shared PayPal API client for BoletoCoqueto Edge Functions.
// Consolidates duplicated PayPal helpers (Rule 12) with timeouts, retries,
// circuit breaker protection, and typed errors (Rules 4, 5, 8, 9).

import {
  ConfigError,
  RequestContext,
  UpstreamError,
  requireEnv,
  resilientFetch,
} from './resilience.ts';

export interface PayPalConfig {
  clientId: string;
  clientSecret: string;
  apiBase: string;
}

export function getPayPalConfig(): PayPalConfig {
  const clientId = Deno.env.get('PAYPAL_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('PAYPAL_CLIENT_SECRET')?.trim();
  if (!clientId) throw new ConfigError('PAYPAL_CLIENT_ID');
  if (!clientSecret) throw new ConfigError('PAYPAL_CLIENT_SECRET');
  const explicitBase = Deno.env.get('PAYPAL_API_BASE')?.trim();
  const mode = Deno.env.get('PAYPAL_MODE')?.trim().toLowerCase();
  const apiBase =
    explicitBase ||
    (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
  return { clientId, clientSecret, apiBase };
}

export async function getPayPalAccessToken(
  ctx: RequestContext,
  config?: PayPalConfig,
): Promise<string> {
  const cfg = config ?? getPayPalConfig();
  const credentials = btoa(`${cfg.clientId}:${cfg.clientSecret}`);
  const res = await resilientFetch(
    `${cfg.apiBase}/v1/oauth2/token`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    },
    {
      service: 'paypal-auth',
      timeoutMs: 8_000,
      maxRetries: 2,
      retryable: true, // OAuth client_credentials token grant is idempotent
      ctx,
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new UpstreamError('paypal-auth', `OAuth failed (${res.status}): ${errText.slice(0, 300)}`, {
      status: 502,
      userMessage: 'No se pudo conectar con el procesador de pagos. Intenta de nuevo.',
    });
  }

  const data = await res.json();
  if (!data?.access_token) {
    throw new UpstreamError('paypal-auth', 'Missing access_token in PayPal OAuth response', {
      status: 502,
      userMessage: 'No se pudo conectar con el procesador de pagos. Intenta de nuevo.',
    });
  }

  return data.access_token as string;
}

export async function refundPayPalCapture(
  ctx: RequestContext,
  accessToken: string,
  captureId: string,
  idempotencyKey: string,
  amount?: { value: string; currency_code: string },
  noteToPayer?: string,
  apiBase?: string,
): Promise<{ ok: boolean; status: number; refundId: string | null; body: string }> {
  const base =
    apiBase || Deno.env.get('PAYPAL_API_BASE')?.trim() || 'https://api-m.sandbox.paypal.com';

  const payload: Record<string, unknown> = {};
  if (amount) payload.amount = amount;
  if (noteToPayer) payload.note_to_payer = noteToPayer;

  const res = await resilientFetch(
    `${base}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
    {
      service: 'paypal-refund',
      timeoutMs: 12_000,
      maxRetries: 2,
      retryable: true, // Safe because PayPal-Request-Id guarantees idempotency
      ctx,
    },
  );

  const body = await res.text().catch(() => '');
  let refundId: string | null = null;
  if (res.ok) {
    try {
      const parsed = JSON.parse(body);
      refundId = parsed?.id ?? null;
    } catch {
      refundId = null;
    }
  }

  return { ok: res.ok, status: res.status, refundId, body };
}

export function requireSupabaseEnv(): { url: string; serviceRoleKey: string; anonKey: string } {
  return {
    url: requireEnv('SUPABASE_URL'),
    serviceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    anonKey: requireEnv('SUPABASE_ANON_KEY'),
  };
}
