// supabase/functions/_shared/resilience.ts
// Shared error-handling & resilience utilities for BoletoCoqueto Supabase Edge Functions:
//   Rule 1  Never Swallow   - Explicit error propagation & structured logging
//   Rule 2  Fail Fast       - Edge env/JSON/field validators
//   Rule 3  Add Context     - Request correlation ID + entity context on every log
//   Rule 4  Retry Safely    - Exponential backoff + jitter for idempotent/retryable calls
//   Rule 5  Timeouts        - AbortController timeout on every outbound fetch()
//   Rule 6  User vs Log     - Friendly Spanish message out, full structured details in logs
//   Rule 7  No Secrets      - Recursive redaction of keys, tokens, auth headers & URL tokens
//   Rule 8  Typed Errors    - AppError hierarchy with HTTP status + machine error codes
//   Rule 9  Circuit Breaker - Per-upstream-service circuit breaker (CLOSED / OPEN / HALF_OPEN)
//   Rule 10 Clean Up        - Guaranteed timer cleanup in finally blocks

// ---------------------------------------------------------------------------
// Rule 8: Typed Errors
// ---------------------------------------------------------------------------

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTH_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'CIRCUIT_OPEN'
  | 'CONFIG_ERROR'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  code: ErrorCode;
  status: number;
  userMessage: string;
  retryable?: boolean;
  context?: Record<string, unknown>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly context: Record<string, unknown>;
  override readonly cause?: unknown;

  constructor(message: string, options: AppErrorOptions) {
    super(message);
    this.name = this.constructor.name;
    this.code = options.code;
    this.status = options.status;
    this.userMessage = options.userMessage;
    this.retryable = options.retryable ?? false;
    this.context = options.context ?? {};
    this.cause = options.cause;
  }
}

export class ValidationError extends AppError {
  constructor(userMessage: string, context?: Record<string, unknown>, cause?: unknown) {
    super(userMessage, {
      code: 'VALIDATION_ERROR',
      status: 400,
      userMessage,
      retryable: false,
      context,
      cause,
    });
  }
}

export class AuthError extends AppError {
  constructor(
    userMessage = 'Sesión inválida o expirada. Inicia sesión nuevamente.',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(userMessage, {
      code: 'AUTH_ERROR',
      status: 401,
      userMessage,
      retryable: false,
      context,
      cause,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(
    userMessage = 'No tienes permisos para realizar esta acción.',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(userMessage, {
      code: 'FORBIDDEN',
      status: 403,
      userMessage,
      retryable: false,
      context,
      cause,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(
    userMessage = 'El recurso solicitado no fue encontrado.',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(userMessage, {
      code: 'NOT_FOUND',
      status: 404,
      userMessage,
      retryable: false,
      context,
      cause,
    });
  }
}

export class ConflictError extends AppError {
  constructor(
    userMessage = 'La operación entró en conflicto con el estado actual.',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(userMessage, {
      code: 'CONFLICT',
      status: 409,
      userMessage,
      retryable: false,
      context,
      cause,
    });
  }
}

export class RateLimitError extends AppError {
  constructor(
    userMessage = 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(userMessage, {
      code: 'RATE_LIMIT',
      status: 429,
      userMessage,
      retryable: true,
      context,
      cause,
    });
  }
}

export class TimeoutError extends AppError {
  constructor(
    service: string,
    timeoutMs: number,
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(`${service} timed out after ${timeoutMs}ms`, {
      code: 'TIMEOUT',
      status: 504,
      userMessage: 'El servicio tardó demasiado en responder. Intenta de nuevo.',
      retryable: true,
      context: { service, timeoutMs, ...context },
      cause,
    });
  }
}

export class UpstreamError extends AppError {
  constructor(
    service: string,
    detail: string,
    opts?: {
      status?: number;
      userMessage?: string;
      retryable?: boolean;
      context?: Record<string, unknown>;
      cause?: unknown;
    },
  ) {
    super(`${service} error: ${detail}`, {
      code: 'UPSTREAM_ERROR',
      status: opts?.status ?? 502,
      userMessage:
        opts?.userMessage ??
        'Un servicio externo no pudo procesar la solicitud. Intenta de nuevo.',
      retryable: opts?.retryable ?? true,
      context: { service, ...opts?.context },
      cause: opts?.cause,
    });
  }
}

export class CircuitOpenError extends AppError {
  constructor(service: string, retryAfterMs: number, context?: Record<string, unknown>) {
    super(`Circuit breaker OPEN for ${service} (retry in ${retryAfterMs}ms)`, {
      code: 'CIRCUIT_OPEN',
      status: 503,
      userMessage:
        'El servicio está temporalmente no disponible. Intenta de nuevo en unos momentos.',
      retryable: false,
      context: { service, retryAfterMs, ...context },
    });
  }
}

export class ConfigError extends AppError {
  constructor(missingKey: string, context?: Record<string, unknown>) {
    super(`Missing required configuration: ${missingKey}`, {
      code: 'CONFIG_ERROR',
      status: 500,
      userMessage: 'Error de configuración del servidor. Contacta a soporte.',
      retryable: false,
      context: { missingKey, ...context },
    });
  }
}

// ---------------------------------------------------------------------------
// Rule 7: No Secrets in Errors (Redaction)
// ---------------------------------------------------------------------------

const SENSITIVE_KEY_RE =
  /password|secret|token|authorization|apikey|api_key|service_role|private_key|cookie|credential|signature|client_secret/i;

const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const URL_SECRET_PARAM_RE =
  /([?&](?:token|access_token|apikey|api_key|secret|sig|signature|key)=)[^&\s]+/gi;

export function redactString(input: string): string {
  return input
    .replace(BEARER_RE, '$1 [REDACTED]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(URL_SECRET_PARAM_RE, '$1[REDACTED]');
}

export function redactSecrets(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;

  if (value instanceof Error) {
    const out: Record<string, unknown> = {
      name: value.name,
      message: redactString(value.message),
    };
    if (value instanceof AppError) {
      out.code = value.code;
      out.status = value.status;
      out.context = redactSecrets(value.context, depth + 1);
    }
    if (value.cause) {
      out.cause = redactSecrets(value.cause, depth + 1);
    }
    return out;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSecrets(item, depth + 1));
  }

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        result[k] = '[REDACTED]';
      } else {
        result[k] = redactSecrets(v, depth + 1);
      }
    }
    return result;
  }

  return String(value);
}

// ---------------------------------------------------------------------------
// Rule 3 & 6: Structured Context Logging & User-Safe Error Responses
// ---------------------------------------------------------------------------

export interface RequestContext {
  readonly fn: string;
  readonly requestId: string;
  readonly startedAt: number;
  readonly meta: Record<string, unknown>;
}

export function createRequestContext(req: Request, fn: string): RequestContext {
  const incomingId = req.headers.get('x-request-id')?.trim();
  const requestId =
    incomingId && incomingId.length <= 64 ? incomingId : crypto.randomUUID();
  return {
    fn,
    requestId,
    startedAt: Date.now(),
    meta: {},
  };
}

export function addContext(
  ctx: RequestContext,
  fields: Record<string, unknown>,
): void {
  Object.assign(ctx.meta, fields);
}

export function logWarn(
  ctx: RequestContext,
  message: string,
  extra?: Record<string, unknown>,
): void {
  const payload = {
    level: 'warn',
    timestamp: new Date().toISOString(),
    fn: ctx.fn,
    requestId: ctx.requestId,
    elapsedMs: Date.now() - ctx.startedAt,
    message: redactString(message),
    context: redactSecrets({ ...ctx.meta, ...extra }),
  };
  console.warn(JSON.stringify(payload));
}

export function logError(
  ctx: RequestContext,
  message: string,
  error?: unknown,
  extra?: Record<string, unknown>,
): void {
  const payload = {
    level: 'error',
    timestamp: new Date().toISOString(),
    fn: ctx.fn,
    requestId: ctx.requestId,
    elapsedMs: Date.now() - ctx.startedAt,
    message: redactString(message),
    context: redactSecrets({ ...ctx.meta, ...extra }),
    ...(error !== undefined ? { error: redactSecrets(error) } : {}),
  };
  console.error(JSON.stringify(payload));
}

/**
 * Converts any thrown error into a user-safe JSON Response (Rule 6 & 8).
 * Internal details are logged with full context and redaction, never returned to clients.
 */
export function toErrorResponse(
  err: unknown,
  ctx: RequestContext,
  corsHeaders: Record<string, string>,
  fallbackMessage = 'Ocurrió un error interno. Intenta de nuevo en unos momentos.',
): Response {
  if (err instanceof AppError) {
    if (err.status >= 500) {
      logError(ctx, err.message, err);
    } else {
      logWarn(ctx, err.message, { code: err.code, status: err.status, ...err.context });
    }
    const extraHeaders =
      err.context &&
      typeof err.context['rateLimitHeaders'] === 'object' &&
      err.context['rateLimitHeaders'] !== null
        ? (err.context['rateLimitHeaders'] as Record<string, string>)
        : {};
    return new Response(
      JSON.stringify({
        error: err.userMessage,
        code: err.code,
        requestId: ctx.requestId,
      }),
      {
        status: err.status,
        headers: {
          ...corsHeaders,
          ...extraHeaders,
          'Content-Type': 'application/json',
          'X-Request-Id': ctx.requestId,
        },
      },
    );
  }

  logError(ctx, 'Unhandled exception', err);
  return new Response(
    JSON.stringify({
      error: fallbackMessage,
      code: 'INTERNAL_ERROR' as ErrorCode,
      requestId: ctx.requestId,
    }),
    {
      status: 500,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'X-Request-Id': ctx.requestId,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// Rule 2: Fail Fast Validators
// ---------------------------------------------------------------------------

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new ConfigError(name);
  }
  return value;
}

export async function parseJsonBody<T = Record<string, unknown>>(
  req: Request,
): Promise<T> {
  try {
    const parsed = await req.json();
    if (parsed === null || typeof parsed !== 'object') {
      throw new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON válido.');
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new ValidationError(
      'El cuerpo de la solicitud no es un JSON válido.',
      undefined,
      err,
    );
  }
}

export function assertUuid(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    throw new ValidationError(`El campo "${fieldName}" debe ser un identificador válido.`, {
      field: fieldName,
    });
  }
  return value.trim();
}

export function assertEmail(value: unknown, fieldName = 'email'): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`El campo "${fieldName}" debe ser un correo válido.`, {
      field: fieldName,
    });
  }
  const normalized = value.trim().toLowerCase();
  if (normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    throw new ValidationError(`El campo "${fieldName}" no tiene un formato de correo válido.`, {
      field: fieldName,
    });
  }
  return normalized;
}

export function assertNonEmptyString(
  value: unknown,
  fieldName: string,
  maxLength = 500,
): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ValidationError(`El campo "${fieldName}" es requerido.`, {
      field: fieldName,
    });
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(
      `El campo "${fieldName}" excede el límite de ${maxLength} caracteres.`,
      { field: fieldName, maxLength },
    );
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// Rule 9: Circuit Breaker
// ---------------------------------------------------------------------------

type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures = 0;
  private openedAt = 0;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(
    readonly service: string,
    opts?: CircuitBreakerOptions,
  ) {
    this.failureThreshold = opts?.failureThreshold ?? 5;
    this.cooldownMs = opts?.cooldownMs ?? 30_000;
  }

  beforeRequest(): void {
    if (this.state === 'OPEN') {
      const elapsed = Date.now() - this.openedAt;
      if (elapsed >= this.cooldownMs) {
        this.state = 'HALF_OPEN';
        return;
      }
      throw new CircuitOpenError(this.service, this.cooldownMs - elapsed);
    }
  }

  recordSuccess(): void {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  recordFailure(): void {
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
    }
  }

  getState(): CircuitState {
    return this.state;
  }
}

const circuitRegistry = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(
  service: string,
  opts?: CircuitBreakerOptions,
): CircuitBreaker {
  let cb = circuitRegistry.get(service);
  if (!cb) {
    cb = new CircuitBreaker(service, opts);
    circuitRegistry.set(service, cb);
  }
  return cb;
}

// ---------------------------------------------------------------------------
// Rules 4, 5, 9, 10: Resilient Fetch (Timeout + Backoff Retry + Circuit Breaker)
// ---------------------------------------------------------------------------

export interface ResilientFetchOptions {
  service: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  /** Set true for GET/HEAD or POST with idempotency key (e.g. PayPal-Request-Id). */
  retryable?: boolean;
  ctx?: RequestContext;
}

const RETRYABLE_HTTP_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function isRetryableMethod(method?: string): boolean {
  const m = (method ?? 'GET').toUpperCase();
  return m === 'GET' || m === 'HEAD' || m === 'OPTIONS' || m === 'PUT' || m === 'DELETE';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function resilientFetch(
  url: string,
  init: RequestInit = {},
  options: ResilientFetchOptions,
): Promise<Response> {
  const {
    service,
    timeoutMs = 10_000,
    maxRetries = 2,
    baseDelayMs = 300,
    ctx,
  } = options;
  const canRetry = options.retryable ?? isRetryableMethod(init.method);
  const attempts = canRetry ? maxRetries + 1 : 1;
  const breaker = getCircuitBreaker(service);

  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt++) {
    breaker.beforeRequest();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (response.status >= 500 || response.status === 429 || response.status === 408) {
        breaker.recordFailure();
        if (canRetry && RETRYABLE_HTTP_STATUS.has(response.status) && attempt < attempts - 1) {
          // Consume body to release connection resources before retrying (Rule 10)
          await response.body?.cancel().catch(() => undefined);
          const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
          if (ctx) {
            logWarn(ctx, `Retrying ${service} after HTTP ${response.status}`, {
              service,
              status: response.status,
              attempt: attempt + 1,
              delayMs: delay,
            });
          }
          await sleep(delay);
          continue;
        }
      } else {
        breaker.recordSuccess();
      }

      return response;
    } catch (err) {
      breaker.recordFailure();
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      lastError = isAbort
        ? new TimeoutError(service, timeoutMs, { attempt: attempt + 1 }, err)
        : new UpstreamError(
            service,
            err instanceof Error ? err.message : String(err),
            { retryable: true, context: { attempt: attempt + 1 }, cause: err },
          );

      if (canRetry && attempt < attempts - 1) {
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        if (ctx) {
          logWarn(ctx, `Retrying ${service} after transient error`, {
            service,
            attempt: attempt + 1,
            delayMs: delay,
            reason: err instanceof Error ? err.name : 'unknown',
          });
        }
        await sleep(delay);
        continue;
      }

      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new UpstreamError(service, 'Exhausted retries');
}
