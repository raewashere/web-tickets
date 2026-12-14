// supabase/functions/_shared/security.ts
// Shared security utilities for BoletoCoqueto Supabase Edge Functions:
//   - Strict CORS allowlist (SEC-15)
//   - HTML, email subject, and HTTPS URL sanitization (SEC-12)
//   - Client IP extraction and constant-time secret comparison
//   - Non-blocking security audit logging to public.security_audit_logs

const DEFAULT_ALLOWED_ORIGINS = [
  'https://boletocoqueto.com',
  'https://www.boletocoqueto.com',
  'https://admin.boletocoqueto.com',
  'https://backoffice.boletocoqueto.com',
];

const DEFAULT_FALLBACK_ORIGIN = 'https://boletocoqueto.com';
const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

const BASE_ALLOW_HEADERS =
  'authorization, x-client-info, apikey, content-type, x-api-version, x-request-id';

const BASE_EXPOSE_HEADERS =
  'X-API-Version, X-API-Supported-Versions, X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, Deprecation, Sunset';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const envOrigins = Deno.env.get('ALLOWED_ORIGINS');
  if (envOrigins) {
    for (const raw of envOrigins.split(',')) {
      const normalized = normalizeOrigin(raw);
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }
  return allowed;
}

function isOriginAllowed(origin: string, allowed: Set<string>): boolean {
  const normalized = normalizeOrigin(origin);
  if (allowed.has(normalized)) {
    return true;
  }
  return LOCALHOST_ORIGIN_RE.test(normalized);
}

/**
 * Returns CORS headers validated against the BoletoCoqueto origin allowlist (SEC-15).
 * Includes `Vary: Origin`. When no `Origin` header is present (server-to-server calls
 * such as PayPal webhooks), defaults to `https://boletocoqueto.com`.
 */
export function getCorsHeaders(
  req: Request,
  extraAllowHeaders?: string,
): Record<string, string> {
  const originHeader = req.headers.get('Origin');
  let allowOrigin = DEFAULT_FALLBACK_ORIGIN;

  if (originHeader) {
    const allowed = getAllowedOrigins();
    if (isOriginAllowed(originHeader, allowed)) {
      allowOrigin = normalizeOrigin(originHeader);
    }
  }

  const allowHeaders = extraAllowHeaders
    ? `${BASE_ALLOW_HEADERS}, ${extraAllowHeaders}`
    : BASE_ALLOW_HEADERS;

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': allowHeaders,
    'Access-Control-Expose-Headers': BASE_EXPOSE_HEADERS,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

/**
 * Escapes HTML special characters to prevent HTML/XSS injection in transactional emails (SEC-12).
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitizes email subject lines by removing CR/LF and control characters and enforcing max length.
 */
export function sanitizeSubject(value: unknown, maxLength = 180): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates that a URL uses a strict `https://` scheme (rejects `javascript:`, `data:`, `http:`, etc.).
 * Returns the normalized URL string or `null` if invalid.
 */
export function sanitizeHttpsUrl(url: unknown): string | null {
  if (typeof url !== 'string') {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts the client IP address from `x-forwarded-for` (first hop) or `cf-connecting-ip`.
 */
export function getClientIp(req: Request): string | null {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }
  return null;
}

/**
 * Constant-time string comparison for secrets and bearer tokens.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

export type SecuritySeverity = 'info' | 'warn' | 'high' | 'critical';

export interface SecurityEventPayload {
  severity: SecuritySeverity;
  eventType: string;
  source?: string;
  actorId?: string | null;
  actorUserId?: string | null;
  ipAddress?: string | null;
  actorIp?: string | null;
  targetTable?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}

interface SupabaseInsertClient {
  from: (table: string) => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message?: string } | null }>;
  };
}

/**
 * Safely records a security event into `public.security_audit_logs`.
 * Non-blocking: any database error is logged to stderr and never interrupts the caller flow.
 */
export async function logSecurityEvent(
  supabaseAdmin: SupabaseInsertClient,
  payload: SecurityEventPayload,
): Promise<void> {
  try {
    const metadata: Record<string, unknown> = {
      ...(payload.source ? { source: payload.source } : {}),
      ...(payload.metadata ?? {}),
    };

    const row: Record<string, unknown> = {
      severity: payload.severity,
      event_type: payload.eventType,
      actor_user_id: payload.actorUserId ?? payload.actorId ?? null,
      actor_ip: payload.actorIp ?? payload.ipAddress ?? null,
      target_table: payload.targetTable ?? null,
      target_id: payload.targetId ?? null,
      metadata,
    };

    const { error } = await supabaseAdmin
      .from('security_audit_logs')
      .insert(row);

    if (error) {
      console.warn('[security] Failed to write security_audit_logs:', error.message);
    }
  } catch (err) {
    console.warn('[security] Non-blocking logSecurityEvent exception:', err);
  }
}
