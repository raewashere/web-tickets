import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';

/** Standard Meta Pixel event names supported by TicketFlow */
export type MetaPixelEvent =
  | 'PageView'
  | 'ViewContent'
  | 'InitiateCheckout'
  | 'Purchase'
  | 'AddToCart'
  | 'Search'
  | 'Lead';

export interface MetaPixelParams {
  content_name?: string;
  content_category?: string;
  content_type?: string;
  content_ids?: string[];
  value?: number;
  currency?: string;
  num_items?: number;
  search_string?: string;
}

/** Typed Meta Pixel fbq stub function */
interface MetaFbqFunction {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: MetaFbqFunction;
  loaded: boolean;
  version: string;
}

/** Augment the global window to include fbq */
declare global {
  interface Window {
    fbq?: MetaFbqFunction;
    _fbq?: MetaFbqFunction;
  }
}

/**
 * MetaPixelService — dynamically loads a Meta (Facebook) Pixel per artist.
 *
 * Each artist can configure their own Pixel ID in their Admin profile.
 * The Store app calls this service when loading an event page and fires
 * standard conversion events (ViewContent, InitiateCheckout, Purchase).
 *
 * If no Pixel ID is configured, this service is a no-op — zero impact.
 */
@Injectable({ providedIn: 'root' })
export class MetaPixelService {
  private readonly document = inject(DOCUMENT);

  private activePixelId: string | null = null;
  private readonly SCRIPT_ID = 'tf-meta-pixel-sdk';
  private readonly NOSCRIPT_ID = 'tf-meta-pixel-noscript';

  /**
   * Load the Meta Pixel for a given Pixel ID.
   * Safe to call multiple times — it will skip re-injection if the same
   * pixel is already loaded, or cleanly swap to a new pixel if different.
   */
  load(pixelId: string | null | undefined): void {
    if (!pixelId || typeof window === 'undefined') return;

    const cleanId = pixelId.trim();
    if (!/^[0-9]{10,20}$/.test(cleanId)) return;

    // Already loaded for the same artist — nothing to do
    if (this.activePixelId === cleanId) {
      this.track('PageView');
      return;
    }

    // Different artist: clean up previous pixel first
    if (this.activePixelId) {
      this.unload();
    }

    this.activePixelId = cleanId;
    this.injectScript(cleanId);
  }

  /**
   * Fire a standard Meta Pixel event.
   * Accepts an optional `eventId` forwarded as `{ eventID: eventId }` for CAPI deduplication.
   * Safe to call even if no pixel is loaded — will silently no-op.
   */
  track(event: MetaPixelEvent, params?: MetaPixelParams, eventId?: string): void {
    if (typeof window === 'undefined' || !window.fbq || !this.activePixelId) return;
    if (eventId) {
      window.fbq('track', event, params ?? {}, { eventID: eventId });
    } else if (params) {
      window.fbq('track', event, params);
    } else {
      window.fbq('track', event);
    }
  }

  /**
   * Fires `Purchase` at most once per order ID in the current browser session,
   * guarding against duplicate conversion events via `sessionStorage`.
   */
  trackPurchaseOnce(orderId: string, params: MetaPixelParams): void {
    if (!orderId || typeof window === 'undefined' || !window.fbq || !this.activePixelId) return;

    const storageKey = `bc_px_purchased_${orderId}`;
    try {
      if (window.sessionStorage.getItem(storageKey)) {
        return;
      }
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // Proceed even if sessionStorage is unavailable in private mode
    }

    this.track('Purchase', params, orderId);
  }

  /**
   * Remove the pixel script and reset fbq.
   * Called when navigating between events from different artists.
   */
  unload(): void {
    this.activePixelId = null;

    // Remove injected script tags
    const script = this.document.getElementById(this.SCRIPT_ID);
    if (script) script.remove();
    const noscript = this.document.getElementById(this.NOSCRIPT_ID);
    if (noscript) noscript.remove();

    // Reset fbq so the next init() starts fresh
    if (typeof window !== 'undefined') {
      delete window.fbq;
      delete window._fbq;
    }
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private injectScript(pixelId: string): void {
    const doc = this.document;
    const head = doc.head || doc.getElementsByTagName('head')[0];

    // Initialize window.fbq stub directly in TypeScript (no inline script evaluation)
    if (!window.fbq) {
      const fbqStub: MetaFbqFunction = Object.assign(
        (...args: unknown[]) => {
          if (fbqStub.callMethod) {
            fbqStub.callMethod.apply(fbqStub, args);
          } else {
            fbqStub.queue.push(args);
          }
        },
        {
          queue: [] as unknown[][],
          loaded: true,
          version: '2.0',
        }
      ) as MetaFbqFunction;
      fbqStub.push = fbqStub;
      window.fbq = fbqStub;
      if (!window._fbq) {
        window._fbq = fbqStub;
      }
    }

    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');

    // Defer Meta Pixel external script until after initial page load / browser idle
    // (window.fbq stub already queues events synchronously so nothing is lost).
    const injectScript = () => {
      if (doc.getElementById(this.SCRIPT_ID)) return;
      const script = doc.createElement('script');
      script.id = this.SCRIPT_ID;
      script.async = true;
      script.defer = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      head.appendChild(script);
    };

    const scheduleIdleInject = () => {
      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(injectScript, { timeout: 2500 });
      } else {
        setTimeout(injectScript, 1500);
      }
    };

    if (doc.readyState === 'complete') {
      scheduleIdleInject();
    } else {
      window.addEventListener('load', scheduleIdleInject, { once: true });
    }

    // <noscript> fallback img
    const noscript = doc.createElement('noscript');
    noscript.id = this.NOSCRIPT_ID;
    const img = doc.createElement('img');
    img.height = 1;
    img.width = 1;
    img.style.display = 'none';
    img.src = `https://www.facebook.com/tr?id=${encodeURIComponent(pixelId)}&ev=PageView&noscript=1`;
    noscript.appendChild(img);
    head.appendChild(noscript);
  }
}
