// Shared API versioning and sliding-window rate limiting for Vercel Serverless Functions.

const CURRENT_API_VERSION = 'v1';
const SUPPORTED_API_VERSIONS = ['v1'];
const buckets = new Map();
let lastPruneAt = 0;

function getClientIp(req) {
  const vercelXff = req.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelXff === 'string' && vercelXff.trim()) {
    return vercelXff.split(',')[0].trim();
  }
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function pruneBuckets(now, windowMs) {
  if (now - lastPruneAt < 60_000 && buckets.size < 5000) return;
  lastPruneAt = now;
  const cutoff = now - windowMs;
  for (const [k, ts] of buckets.entries()) {
    const active = ts.filter((t) => t > cutoff);
    if (active.length === 0) buckets.delete(k);
    else buckets.set(k, active);
  }
}

/**
 * Validates requested API version (`X-API-Version` header or `?api_version=`)
 * and enforces a per-IP sliding-window rate limit.
 * Returns `true` if the request may proceed, or writes a 400/429 response and returns `false`.
 */
function applyVersionAndRateLimit(
  req,
  res,
  { endpoint, maxRequests = 60, windowMs = 60_000 } = {},
) {
  const rawHeader = req.headers?.['x-api-version'];
  const rawQuery = Array.isArray(req.query?.api_version)
    ? req.query.api_version[0]
    : req.query?.api_version;
  const requested = String(rawHeader || rawQuery || CURRENT_API_VERSION)
    .trim()
    .toLowerCase();

  res.setHeader('X-API-Version', CURRENT_API_VERSION);
  res.setHeader('X-API-Supported-Versions', SUPPORTED_API_VERSIONS.join(', '));

  if (!SUPPORTED_API_VERSIONS.includes(requested)) {
    res.status(400).json({
      error: `Versión de API no soportada ("${requested}"). Versiones soportadas: ${SUPPORTED_API_VERSIONS.join(', ')}.`,
      code: 'VALIDATION_ERROR',
    });
    return false;
  }

  const now = Date.now();
  pruneBuckets(now, windowMs);

  const ip = getClientIp(req);
  const key = `${endpoint || 'api'}:${ip}`;
  const cutoff = now - windowMs;
  const timestamps = (buckets.get(key) || []).filter((t) => t > cutoff);

  const oldest = timestamps.length > 0 ? timestamps[0] : now;
  const resetAtMs = oldest + windowMs;
  const resetAtSec = Math.ceil(resetAtMs / 1000);

  if (timestamps.length >= maxRequests) {
    buckets.set(key, timestamps);
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', '0');
    res.setHeader('X-RateLimit-Reset', String(resetAtSec));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.',
      code: 'RATE_LIMIT',
    });
    return false;
  }

  timestamps.push(now);
  buckets.set(key, timestamps);

  res.setHeader('X-RateLimit-Limit', String(maxRequests));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - timestamps.length)));
  res.setHeader('X-RateLimit-Reset', String(resetAtSec));
  return true;
}

module.exports = {
  CURRENT_API_VERSION,
  SUPPORTED_API_VERSIONS,
  applyVersionAndRateLimit,
};
