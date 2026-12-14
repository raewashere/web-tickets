// Browser resilient fetch with timeouts, exponential backoff + jitter,
// circuit breaker, safe JSON parsing, and guaranteed cleanup (Rules 4, 5, 8, 9, 10).

import {
  AppError,
  AuthError,
  CircuitOpenError,
  ConflictError,
  ForbiddenError,
  NetworkError,
  NotFoundError,
  RateLimitError,
  TimeoutError,
  UpstreamError,
  ValidationError,
  reportWarn,
} from './app-errors';
import { API_VERSION } from '../api/pagination';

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
    this.failureThreshold = opts?.failureThreshold ?? 4;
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

  reset(): void {
    this.failures = 0;
    this.state = 'CLOSED';
    this.openedAt = 0;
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

export interface ResilientFetchOptions {
  service: string;
  operation?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  retryable?: boolean;
  context?: Record<string, unknown>;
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
    operation = service,
    timeoutMs = 15_000,
    maxRetries = 2,
    baseDelayMs = 400,
    context,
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
      const mergedHeaders = new Headers(init.headers);
      if (!mergedHeaders.has('X-API-Version')) {
        mergedHeaders.set('X-API-Version', API_VERSION);
      }

      const response = await fetch(url, {
        ...init,
        headers: mergedHeaders,
        signal: controller.signal,
      });

      if (response.status >= 500 || response.status === 429 || response.status === 408) {
        breaker.recordFailure();
        if (canRetry && RETRYABLE_HTTP_STATUS.has(response.status) && attempt < attempts - 1) {
          const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
          reportWarn(`Retrying ${service} after HTTP ${response.status}`, {
            operation,
            service,
            status: response.status,
            attempt: attempt + 1,
            delayMs: delay,
            ...context,
          });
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
        ? new TimeoutError(operation, timeoutMs, { service, attempt: attempt + 1, ...context }, err)
        : new NetworkError(
            err instanceof Error ? err.message : String(err),
            { service, attempt: attempt + 1, ...context },
            err,
          );

      if (canRetry && attempt < attempts - 1) {
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        reportWarn(`Retrying ${service} after transient network error`, {
          operation,
          service,
          attempt: attempt + 1,
          delayMs: delay,
          ...context,
        });
        await sleep(delay);
        continue;
      }

      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new UpstreamError(`Exhausted retries for ${service}`);
}

/**
 * Safely parses JSON from a Response without throwing raw SyntaxError on HTML gateway errors (Rule 4 & 6).
 */
export async function safeParseJson<T = Record<string, unknown>>(
  response: Response,
): Promise<T | null> {
  const text = await response.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/**
 * Maps a non-OK Edge Function Response + parsed body into a typed AppError (Rule 6 & 8).
 */
export function httpResponseToAppError(
  status: number,
  body: { error?: string; code?: string; requestId?: string } | null,
  fallbackUserMessage: string,
  context?: Record<string, unknown>,
): AppError {
  const userMessage =
    typeof body?.error === 'string' && body.error.trim()
      ? body.error.trim()
      : fallbackUserMessage;
  const enrichedContext = {
    httpStatus: status,
    serverCode: body?.code,
    requestId: body?.requestId,
    ...context,
  };

  switch (status) {
    case 400:
      return new ValidationError(userMessage, enrichedContext);
    case 401:
      return new AuthError(userMessage, enrichedContext);
    case 403:
      return new ForbiddenError(userMessage, enrichedContext);
    case 404:
      return new NotFoundError(userMessage, enrichedContext);
    case 409:
      return new ConflictError(userMessage, enrichedContext);
    case 429:
      return new RateLimitError(userMessage, enrichedContext);
    case 503:
      return new CircuitOpenError(String(context?.['service'] ?? 'edge-function'), 30_000, enrichedContext);
    case 504:
      return new TimeoutError(String(context?.['operation'] ?? 'edge-function'), 0, enrichedContext);
    default:
      return new UpstreamError(`HTTP ${status}: ${userMessage}`, {
        status,
        userMessage: status >= 500 ? fallbackUserMessage : userMessage,
        context: enrichedContext,
      });
  }
}
