import { Injectable } from '@angular/core';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-memory request deduplicator & TTL cache (Rules: avoid duplicate calls + cache static catalogs).
 * - Deduplicates concurrent in-flight promises for the same key.
 * - Serves cached responses while within TTL (`ttlMs > 0`).
 * - Never caches rejected promises so transient failures can recover immediately.
 */
@Injectable({ providedIn: 'root' })
export class RequestCacheService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlMs = 0,
  ): Promise<T> {
    const now = Date.now();
    if (ttlMs > 0) {
      const cached = this.cache.get(key);
      if (cached && cached.expiresAt > now) {
        return cached.value as T;
      }
      if (cached) {
        this.cache.delete(key);
      }
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }

    const promise = fetcher()
      .then((result) => {
        if (ttlMs > 0) {
          this.cache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
        }
        return result;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  invalidate(keyOrPrefix: string): void {
    for (const key of Array.from(this.cache.keys())) {
      if (key === keyOrPrefix || key.startsWith(`${keyOrPrefix}:`)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }
}
