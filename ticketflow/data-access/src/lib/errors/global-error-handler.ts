// Angular Global ErrorHandler + Sliding-Window Error Rate Tracker (Rules 1, 3, 6, 7, 11).

import { ErrorHandler, Injectable, InjectionToken, inject } from '@angular/core';
import { AppError, classifyError, redactSensitive, reportError } from './app-errors';

export interface ErrorRateAlertPayload {
  count: number;
  windowMs: number;
  lastError: AppError;
  appName: string;
}

export interface GlobalErrorConfig {
  appName: string;
  /** Sliding window duration in ms for rate alerting (default: 60s). */
  windowMs?: number;
  /** Number of errors within windowMs required to trigger an alert (default: 5). */
  alertThreshold?: number;
  /** Minimum cooldown between consecutive rate alerts in ms (default: 5 min). */
  cooldownMs?: number;
  /** Optional callback invoked only when error rate exceeds threshold (Rule 11). */
  onRateAlert?: (payload: ErrorRateAlertPayload) => void;
}

export const GLOBAL_ERROR_CONFIG = new InjectionToken<GlobalErrorConfig>(
  'GLOBAL_ERROR_CONFIG',
);

/**
 * Tracks error occurrences in a sliding time window and fires an alert only
 * when the rate exceeds `threshold` (with cooldown), never on every single error (Rule 11).
 */
export class ErrorRateTracker {
  private timestamps: number[] = [];
  private lastAlertAt: number | null = null;

  constructor(
    private readonly windowMs = 60_000,
    private readonly threshold = 5,
    private readonly cooldownMs = 300_000,
  ) {}

  record(now = Date.now()): { shouldAlert: boolean; count: number } {
    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((t) => t >= cutoff);
    this.timestamps.push(now);

    const count = this.timestamps.length;
    const cooldownElapsed =
      this.lastAlertAt === null || now - this.lastAlertAt >= this.cooldownMs;
    if (count >= this.threshold && cooldownElapsed) {
      this.lastAlertAt = now;
      return { shouldAlert: true, count };
    }
    return { shouldAlert: false, count };
  }

  reset(): void {
    this.timestamps = [];
    this.lastAlertAt = null;
  }
}

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly config = inject(GLOBAL_ERROR_CONFIG, { optional: true });
  private readonly tracker = new ErrorRateTracker(
    this.config?.windowMs ?? 60_000,
    this.config?.alertThreshold ?? 5,
    this.config?.cooldownMs ?? 300_000,
  );

  handleError(error: unknown): void {
    const appName = this.config?.appName ?? 'ticketflow';
    const route = typeof window !== 'undefined' ? window.location.pathname : 'unknown';

    // Unwrap Angular zone/promise rejection wrappers if present
    const unwrapped =
      error && typeof error === 'object' && 'rejection' in error
        ? (error as { rejection: unknown }).rejection
        : error;

    const classified = reportError(unwrapped, {
      operation: `${appName}:unhandled`,
      route,
    });

    const { shouldAlert, count } = this.tracker.record();
    if (shouldAlert) {
      const payload: ErrorRateAlertPayload = {
        count,
        windowMs: this.config?.windowMs ?? 60_000,
        lastError: classified,
        appName,
      };
      console.error(
        `[TicketFlow:${appName}] ERROR RATE ALERT: ${count} errors in ${payload.windowMs}ms`,
        redactSensitive({ code: classified.code, route }),
      );
      try {
        this.config?.onRateAlert?.(payload);
      } catch (callbackErr) {
        console.warn(`[TicketFlow:${appName}] onRateAlert callback failed:`, callbackErr);
      }
    }
  }
}

export function provideGlobalErrorHandling(config: GlobalErrorConfig) {
  return [
    { provide: GLOBAL_ERROR_CONFIG, useValue: config },
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ];
}

export { classifyError };
