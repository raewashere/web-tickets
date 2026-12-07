import { Injectable } from '@angular/core';

export interface AttributionData {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  gclid?: string;
  ref?: string;
  landing_path: string;
  captured_at: number;
  expires_at: number;
}

type TrackedParamKey =
  | 'utm_source'
  | 'utm_medium'
  | 'utm_campaign'
  | 'utm_content'
  | 'utm_term'
  | 'fbclid'
  | 'gclid'
  | 'ref';

const STORAGE_KEY = 'bc_attribution_v1';
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const TRACKED_PARAMS: readonly TrackedParamKey[] = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'gclid',
  'ref',
];

/**
 * AttributionService — captures campaign query parameters (UTM, fbclid, gclid, ref)
 * using last-touch non-direct attribution with a 7-day TTL in localStorage.
 */
@Injectable({ providedIn: 'root' })
export class AttributionService {
  /**
   * Reads campaign parameters from `window.location.search` and persists them
   * under `bc_attribution_v1`. Direct visits (without tracked params) preserve
   * any existing non-expired attribution.
   */
  captureFromCurrentUrl(): void {
    if (typeof window === 'undefined') return;

    const search = window.location.search;
    if (!search) {
      this.pruneIfExpired();
      return;
    }

    const params = new URLSearchParams(search);
    const captured: Partial<Record<TrackedParamKey, string>> = {};
    let hasCampaignParam = false;

    for (const key of TRACKED_PARAMS) {
      const val = params.get(key)?.trim();
      if (val) {
        captured[key] = val;
        hasCampaignParam = true;
      }
    }

    if (!hasCampaignParam) {
      this.pruneIfExpired();
      return;
    }

    const now = Date.now();
    const record: AttributionData = {
      ...captured,
      landing_path: window.location.pathname || '/',
      captured_at: now,
      expires_at: now + TTL_MS,
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }

  /**
   * Returns the active attribution record if present and within its 7-day TTL;
   * otherwise cleans up stale storage and returns `null`.
   */
  getAttribution(): AttributionData | null {
    if (typeof window === 'undefined') return null;

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<AttributionData>;
      const expiresAt =
        typeof parsed.expires_at === 'number'
          ? parsed.expires_at
          : typeof parsed.captured_at === 'number'
            ? parsed.captured_at + TTL_MS
            : 0;

      if (!expiresAt || Date.now() > expiresAt) {
        window.localStorage.removeItem(STORAGE_KEY);
        return null;
      }

      return {
        ...parsed,
        landing_path: parsed.landing_path || '/',
        captured_at: parsed.captured_at || expiresAt - TTL_MS,
        expires_at: expiresAt,
      };
    } catch {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      return null;
    }
  }

  private pruneIfExpired(): void {
    this.getAttribution();
  }
}
