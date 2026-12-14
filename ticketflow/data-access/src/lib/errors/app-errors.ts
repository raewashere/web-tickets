// Frontend typed errors, secret redaction, structured context logging,
// and user-friendly Spanish error translation (Rules 1, 3, 6, 7, 8).

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTH_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_ERROR'
  | 'CIRCUIT_OPEN'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  code: AppErrorCode;
  status?: number;
  userMessage: string;
  retryable?: boolean;
  context?: Record<string, unknown>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly context: Record<string, unknown>;
  readonly cause?: unknown;

  constructor(message: string, options: AppErrorOptions) {
    super(message);
    this.name = this.constructor.name;
    this.code = options.code;
    this.status = options.status ?? 500;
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
    userMessage = 'Tu sesión expiró o es inválida. Inicia sesión nuevamente.',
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
    userMessage = 'Esta acción entró en conflicto con un cambio reciente. Recarga e intenta de nuevo.',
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
    userMessage = 'Demasiados intentos. Espera unos segundos antes de volver a intentar.',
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
    operation: string,
    timeoutMs: number,
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(`${operation} timed out after ${timeoutMs}ms`, {
      code: 'TIMEOUT',
      status: 504,
      userMessage: 'La operación tardó demasiado en responder. Verifica tu conexión e intenta de nuevo.',
      retryable: true,
      context: { operation, timeoutMs, ...context },
      cause,
    });
  }
}

export class NetworkError extends AppError {
  constructor(
    detail = 'Network request failed',
    context?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(detail, {
      code: 'NETWORK_ERROR',
      status: 0,
      userMessage: 'No pudimos conectar con el servidor. Verifica tu conexión a internet e intenta de nuevo.',
      retryable: true,
      context,
      cause,
    });
  }
}

export class UpstreamError extends AppError {
  constructor(
    detail: string,
    opts?: {
      status?: number;
      userMessage?: string;
      retryable?: boolean;
      context?: Record<string, unknown>;
      cause?: unknown;
    },
  ) {
    super(detail, {
      code: 'UPSTREAM_ERROR',
      status: opts?.status ?? 502,
      userMessage:
        opts?.userMessage ??
        'El servicio no está respondiendo correctamente. Intenta de nuevo en unos momentos.',
      retryable: opts?.retryable ?? true,
      context: opts?.context,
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
        'El servicio está temporalmente saturado o no disponible. Intenta de nuevo en unos segundos.',
      retryable: false,
      context: { service, retryAfterMs, ...context },
    });
  }
}

// ---------------------------------------------------------------------------
// Rule 7: Redact secrets before logging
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

export function redactSensitive(value: unknown, depth = 0): unknown {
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
      out['code'] = value.code;
      out['status'] = value.status;
      out['context'] = redactSensitive(value.context, depth + 1);
    }
    return out;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitive(item, depth + 1));
  }

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactSensitive(v, depth + 1);
    }
    return result;
  }

  return String(value);
}

// ---------------------------------------------------------------------------
// Rule 6 & 8: Classify raw Supabase / Fetch / HTTP errors & map to user message
// ---------------------------------------------------------------------------

interface SupabaseLikeError {
  code?: string;
  status?: number;
  message?: string;
  details?: string;
}

function asSupabaseError(err: unknown): SupabaseLikeError | null {
  if (err && typeof err === 'object' && ('message' in err || 'code' in err || 'status' in err)) {
    return err as SupabaseLikeError;
  }
  return null;
}

export function classifyError(err: unknown, context?: Record<string, unknown>): AppError {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof DOMException && err.name === 'AbortError') {
    return new TimeoutError(String(context?.['operation'] ?? 'request'), 0, context, err);
  }

  const raw = asSupabaseError(err);
  const message = raw?.message ?? (err instanceof Error ? err.message : String(err));
  const lower = message.toLowerCase();
  const code = raw?.code ?? '';
  const status = raw?.status;

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    return new NetworkError(message, context, err);
  }

  if (lower.includes('timeout') || lower.includes('timed out') || status === 504 || status === 408) {
    return new TimeoutError(String(context?.['operation'] ?? 'request'), 0, context, err);
  }

  if (
    status === 401 ||
    lower.includes('jwt') ||
    lower.includes('invalid login credentials') ||
    lower.includes('not authenticated') ||
    lower.includes('session_not_found')
  ) {
    const msg = lower.includes('invalid login credentials')
      ? 'Correo o contraseña incorrectos.'
      : 'Tu sesión expiró o no es válida. Inicia sesión nuevamente.';
    return new AuthError(msg, context, err);
  }

  if (status === 403 || code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return new ForbiddenError('No tienes permisos para realizar esta acción.', context, err);
  }

  if (status === 404 || code === 'PGRST116') {
    return new NotFoundError('El recurso solicitado no fue encontrado.', context, err);
  }

  if (status === 409 || code === '23505') {
    return new ConflictError('Este registro ya existe o fue modificado recientemente.', context, err);
  }

  if (status === 429 || lower.includes('rate limit') || lower.includes('too many requests')) {
    return new RateLimitError(undefined, context, err);
  }

  if (status === 400 || code === '22P02' || code === '23514' || code === '23503') {
    return new ValidationError('Los datos enviados no son válidos. Revisa la información e intenta de nuevo.', context, err);
  }

  if (status && status >= 500) {
    return new UpstreamError(message, { status, context, cause: err });
  }

  return new AppError(message, {
    code: 'INTERNAL_ERROR',
    status: status ?? 500,
    userMessage: 'Ocurrió un error inesperado. Intenta de nuevo en unos momentos.',
    context,
    cause: err,
  });
}

/**
 * Returns a friendly Spanish message safe to show to end users (Rule 6).
 * Never exposes stack traces, Postgres codes, or raw English technical errors.
 */
export function toUserMessage(
  err: unknown,
  fallback = 'Ocurrió un error inesperado. Intenta de nuevo en unos momentos.',
): string {
  if (err instanceof AppError) {
    return err.userMessage;
  }
  const classified = classifyError(err);
  if (classified.code === 'INTERNAL_ERROR') {
    return fallback;
  }
  return classified.userMessage;
}

// ---------------------------------------------------------------------------
// Rule 3: Context-rich structured error reporting
// ---------------------------------------------------------------------------

export interface ErrorContext {
  operation: string;
  userId?: string | null;
  orderId?: string | null;
  eventId?: string | null;
  sessionId?: string | null;
  [key: string]: unknown;
}

export function reportError(err: unknown, context: ErrorContext): AppError {
  const classified = classifyError(err, context);
  const logEntry = {
    level: 'error',
    timestamp: new Date().toISOString(),
    operation: context.operation,
    code: classified.code,
    status: classified.status,
    context: redactSensitive(context),
    error: redactSensitive(err),
  };
  console.error(`[TicketFlow:${context.operation}]`, logEntry);
  return classified;
}

export function reportWarn(message: string, context: ErrorContext, detail?: unknown): void {
  const logEntry = {
    level: 'warn',
    timestamp: new Date().toISOString(),
    operation: context.operation,
    message: redactString(message),
    context: redactSensitive(context),
    ...(detail !== undefined ? { detail: redactSensitive(detail) } : {}),
  };
  console.warn(`[TicketFlow:${context.operation}]`, logEntry);
}
