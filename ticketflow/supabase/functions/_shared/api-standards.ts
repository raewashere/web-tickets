// supabase/functions/_shared/api-standards.ts
// Shared API governance primitives for BoletoCoqueto Supabase Edge Functions:
//   - API Versioning (X-API-Version / ?api_version, non-breaking evolution & deprecation headers)
//   - Sliding-Window Rate Limiting (per IP + endpoint, RFC X-RateLimit-* & Retry-After headers)
//   - Standardized Pagination helpers (bounded page/pageSize -> range + metadata)

import { getClientIp } from './security.ts';
import {
  RateLimitError,
  RequestContext,
  ValidationError,
  logWarn,
} from './resilience.ts';

// ---------------------------------------------------------------------------
// 1. API Versioning
// ---------------------------------------------------------------------------

export const CURRENT_API_VERSION = 'v1';
export const SUPPORTED_API_VERSIONS = ['v1'] as const;
export type SupportedApiVersion = (typeof SUPPORTED_API_VERSIONS)[number];

const DEPRECATED_VERSIONS: Record<string, { sunset: string }> = {};

export interface ApiVersionResult {
  version: SupportedApiVersion;
  headers: Record<string, string>;
}

/**
 * Resolves and validates the API version requested via `X-API-Version` header
 * or `?api_version=` query parameter. Defaults to `v1` for backwards compatibility.
 * Throws `ValidationError` (400) if an unsupported version is explicitly requested.
 */
export function resolveApiVersion(
  req: Request,
  ctx?: RequestContext,
): ApiVersionResult {
  const headerVersion = req.headers.get('x-api-version')?.trim().toLowerCase();
  let queryVersion: string | null = null;
  try {
    queryVersion = new URL(req.url).searchParams.get('api_version')?.trim().toLowerCase() ?? null;
  } catch {
    queryVersion = null;
  }

  const requested = headerVersion || queryVersion || CURRENT_API_VERSION;

  if (!(SUPPORTED_API_VERSIONS as readonly string[]).includes(requested)) {
    if (ctx) {
      logWarn(ctx, 'Unsupported API version requested', { requested });
    }
    throw new ValidationError(
      `Versión de API no soportada ("${requested}"). Versiones soportadas: ${SUPPORTED_API_VERSIONS.join(', ')}.`,
      { requestedVersion: requested, supportedVersions: [...SUPPORTED_API_VERSIONS] },
    );
  }

  const version = requested as SupportedApiVersion;
  const headers: Record<string, string> = {
    'X-API-Version': version,
    'X-API-Supported-Versions': SUPPORTED_API_VERSIONS.join(', '),
  };

  const deprecation = DEPRECATED_VERSIONS[version];
  if (deprecation) {
    headers['Deprecation'] = 'true';
    headers['Sunset'] = deprecation.sunset;
  }

  return { version, headers };
}

// ---------------------------------------------------------------------------
// 2. Sliding-Window Rate Limiting
// ---------------------------------------------------------------------------

export interface RateLimitOptions {
  /** Logical endpoint identifier (e.g. 'apply-coupon', 'create-order'). */
  endpoint: string;
  /** Maximum allowed requests within `windowMs`. */
  maxRequests: number;
  /** Window duration in milliseconds (default: 60_000 = 1 minute). */
  windowMs?: number;
  /** Optional identity discriminator (e.g. userId) combined with IP. */
  identity?: string | null;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtEpochSec: number;
  retryAfterSec: number;
  headers: Record<string, string>;
}

const rateBuckets = new Map<string, number[]>();
let lastPruneAt = 0;
const PRUNE_INTERVAL_MS = 60_000;
const MAX_BUCKETS = 10_000;

function pruneStaleBuckets(now: number, maxWindowMs: number): void {
  if (now - lastPruneAt < PRUNE_INTERVAL_MS && rateBuckets.size < MAX_BUCKETS) {
    return;
  }
  lastPruneAt = now;
  const cutoff = now - maxWindowMs;
  for (const [key, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      rateBuckets.delete(key);
    } else {
      rateBuckets.set(key, active);
    }
  }
}

/**
 * Evaluates a sliding-window rate limit for the incoming request.
 * Throws `RateLimitError` (HTTP 429) when exceeded, or returns standard
 * `X-RateLimit-*` headers to attach to the response.
 */
export function enforceRateLimit(
  req: Request,
  options: RateLimitOptions,
  ctx?: RequestContext,
): RateLimitResult {
  const now = Date.now();
  const windowMs = options.windowMs ?? 60_000;
  const limit = Math.max(1, options.maxRequests);

  pruneStaleBuckets(now, windowMs);

  const ip = getClientIp(req) ?? 'unknown';
  const bucketKey = options.identity
    ? `${options.endpoint}:${ip}:${options.identity}`
    : `${options.endpoint}:${ip}`;

  const cutoff = now - windowMs;
  const existing = (rateBuckets.get(bucketKey) ?? []).filter((t) => t > cutoff);

  const oldest = existing.length > 0 ? existing[0] : now;
  const resetAtMs = oldest + windowMs;
  const resetAtEpochSec = Math.ceil(resetAtMs / 1000);
  const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));

  if (existing.length >= limit) {
    rateBuckets.set(bucketKey, existing);
    const headers: Record<string, string> = {
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': String(resetAtEpochSec),
      'Retry-After': String(retryAfterSec),
    };
    if (ctx) {
      logWarn(ctx, 'Rate limit exceeded', {
        endpoint: options.endpoint,
        ip,
        limit,
        windowMs,
        retryAfterSec,
      });
    }
    throw new RateLimitError(
      'Demasiadas solicitudes en poco tiempo. Espera unos segundos antes de intentar de nuevo.',
      {
        endpoint: options.endpoint,
        limit,
        windowMs,
        retryAfterSec,
        rateLimitHeaders: headers,
      },
    );
  }

  existing.push(now);
  rateBuckets.set(bucketKey, existing);

  const remaining = Math.max(0, limit - existing.length);
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(resetAtEpochSec),
  };

  return {
    allowed: true,
    limit,
    remaining,
    resetAtEpochSec,
    retryAfterSec: 0,
    headers,
  };
}

/**
 * Convenience wrapper combining API versioning + rate limiting + CORS headers
 * at the very edge of an Edge Function.
 */
export function applyApiEdgeControls(
  req: Request,
  corsHeaders: Record<string, string>,
  rateLimit: RateLimitOptions,
  ctx?: RequestContext,
): { version: SupportedApiVersion; headers: Record<string, string> } {
  const { version, headers: versionHeaders } = resolveApiVersion(req, ctx);
  const { headers: rateHeaders } = enforceRateLimit(req, rateLimit, ctx);
  return {
    version,
    headers: {
      ...corsHeaders,
      ...versionHeaders,
      ...rateHeaders,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Standardized Pagination Helpers (for Edge Functions returning lists)
// ---------------------------------------------------------------------------

export interface PaginationBounds {
  page: number;
  pageSize: number;
  from: number;
  to: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function normalizePagination(
  rawPage: unknown,
  rawPageSize: unknown,
  defaults: { pageSize?: number; maxPageSize?: number } = {},
): PaginationBounds {
  const defaultSize = defaults.pageSize ?? 25;
  const maxSize = defaults.maxPageSize ?? 100;

  const parsedPage = Number(rawPage);
  const parsedSize = Number(rawPageSize);

  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
  const pageSize =
    Number.isFinite(parsedSize) && parsedSize >= 1
      ? Math.min(Math.floor(parsedSize), maxSize)
      : defaultSize;

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  return { page, pageSize, from, to };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number,
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  return {
    page,
    pageSize,
    total: safeTotal,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}
