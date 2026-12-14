import {
  AuthError,
  CircuitOpenError,
  ForbiddenError,
  NetworkError,
  NotFoundError,
  TimeoutError,
  classifyError,
  redactSensitive,
  redactString,
  toUserMessage,
} from './app-errors';
import { CircuitBreaker, httpResponseToAppError, resilientFetch, safeParseJson } from './resilient-fetch';
import { ErrorRateTracker } from './global-error-handler';

describe('Error handling utilities (12 Rules)', () => {
  describe('Rule 7: No Secrets in Errors (redaction)', () => {
    it('redacts Bearer tokens, JWTs, and URL secret params in strings', () => {
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePart12345';
      const input = `Auth: Bearer sk_live_secret123 jwt=${jwt} url=https://app.com/invite?token=supersecret&foo=bar`;
      const out = redactString(input);
      expect(out).not.toContain('sk_live_secret123');
      expect(out).not.toContain('signaturePart12345');
      expect(out).not.toContain('supersecret');
      expect(out).toContain('Bearer [REDACTED]');
      expect(out).toContain('[REDACTED_JWT]');
      expect(out).toContain('token=[REDACTED]&foo=bar');
    });

    it('recursively redacts sensitive object keys', () => {
      const redacted = redactSensitive({
        orderId: 'ord-1',
        password: '123',
        nested: { apiKey: 'abc', safe: 'ok' },
      }) as Record<string, unknown>;
      expect(redacted['orderId']).toBe('ord-1');
      expect(redacted['password']).toBe('[REDACTED]');
      expect((redacted['nested'] as Record<string, unknown>)['apiKey']).toBe('[REDACTED]');
      expect((redacted['nested'] as Record<string, unknown>)['safe']).toBe('ok');
    });
  });

  describe('Rule 6 & 8: Typed Errors and User vs Log', () => {
    it('classifies NotFound differently from Timeout and Auth errors', () => {
      const notFound = classifyError({ code: 'PGRST116', message: '0 rows' });
      const timeout = classifyError(new DOMException('Aborted', 'AbortError'));
      const auth = classifyError({ status: 401, message: 'Invalid login credentials' });
      const forbidden = classifyError({ code: '42501', message: 'permission denied' });
      const network = classifyError(new TypeError('Failed to fetch'));

      expect(notFound).toBeInstanceOf(NotFoundError);
      expect(timeout).toBeInstanceOf(TimeoutError);
      expect(auth).toBeInstanceOf(AuthError);
      expect(forbidden).toBeInstanceOf(ForbiddenError);
      expect(network).toBeInstanceOf(NetworkError);
    });

    it('never leaks raw technical errors to end users', () => {
      const msg = toUserMessage(new Error('column "xyz" violates foreign key constraint'));
      expect(msg).not.toContain('foreign key');
      expect(msg).not.toContain('xyz');
    });

    it('maps HTTP statuses to typed AppErrors', () => {
      expect(httpResponseToAppError(404, { error: 'No encontrado' }, 'fallback')).toBeInstanceOf(
        NotFoundError,
      );
      expect(httpResponseToAppError(504, null, 'fallback')).toBeInstanceOf(TimeoutError);
      expect(httpResponseToAppError(503, null, 'fallback')).toBeInstanceOf(CircuitOpenError);
    });
  });

  describe('Rule 9: Circuit Breaker', () => {
    it('opens after threshold failures and rejects fast until cooldown expires', () => {
      const cb = new CircuitBreaker('test-svc', { failureThreshold: 2, cooldownMs: 5000 });
      expect(cb.getState()).toBe('CLOSED');
      cb.recordFailure();
      expect(cb.getState()).toBe('CLOSED');
      cb.recordFailure();
      expect(cb.getState()).toBe('OPEN');
      expect(() => cb.beforeRequest()).toThrow(CircuitOpenError);
      cb.reset();
      expect(cb.getState()).toBe('CLOSED');
    });
  });

  describe('Rule 4 & 5: Resilient Fetch (Timeout + Retry + Safe JSON)', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('retries retryable 503 responses with backoff and succeeds', async () => {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        if (calls === 1) {
          return new Response('unavailable', { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch;

      const res = await resilientFetch(
        'https://example.test/api',
        { method: 'GET' },
        { service: 'retry-test', maxRetries: 2, baseDelayMs: 10, timeoutMs: 2000 },
      );

      expect(calls).toBe(2);
      expect(res.ok).toBe(true);
      const parsed = await safeParseJson<{ ok: boolean }>(res);
      expect(parsed?.ok).toBe(true);
    });

    it('returns null on non-JSON gateway HTML instead of throwing SyntaxError', async () => {
      const res = new Response('<html>502 Bad Gateway</html>', { status: 502 });
      const parsed = await safeParseJson(res);
      expect(parsed).toBeNull();
    });
  });

  describe('Rule 11: Alert on Rates (Sliding Window)', () => {
    it('alerts only once threshold is reached and respects cooldown', () => {
      const tracker = new ErrorRateTracker(60_000, 3, 120_000);
      expect(tracker.record(1000).shouldAlert).toBe(false);
      expect(tracker.record(2000).shouldAlert).toBe(false);
      expect(tracker.record(3000).shouldAlert).toBe(true);
      // Within cooldown -> suppressed
      expect(tracker.record(4000).shouldAlert).toBe(false);
      // After cooldown -> alerts again when threshold met
      expect(tracker.record(130_000).shouldAlert).toBe(false);
      expect(tracker.record(131_000).shouldAlert).toBe(false);
      expect(tracker.record(132_000).shouldAlert).toBe(true);
    });
  });
});
