import { Injectable, inject, signal, computed } from '@angular/core';
import {
  SupabaseService,
  AuthService,
  RequestCacheService,
  ValidationError,
  resilientFetch,
  safeParseJson,
  httpResponseToAppError,
  reportError,
  reportWarn,
  toUserMessage,
} from '@ticketflow/data-access';
import type { Order, Coupon } from '@ticketflow/models';

export interface CartStoredItem {
  ticketTypeId: string;
  lockId: string;       // ticket_locks.id — needed to release the lock
  name: string;
  sku: string;
  price: number;
  quantity: number;
}

export interface StoredCart {
  eventId: string;
  eventName: string;
  eventDate: string;
  venueName?: string;
  flyerUrl?: string | null;
  artistMetaPixelId?: string | null;
  lockedUntil?: string | null;
  sessionId: string;    // Used to identify ticket_locks rows
  items: CartStoredItem[];
  createdAt: number;
}

// Server-calculated coupon result (returned by apply-coupon Edge Function)
export interface CouponResult {
  valid: boolean;
  couponId?: string;
  code?: string;
  type?: string;
  value?: number;
  ticketSku?: string | null;
  discountAmount?: number;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly supabaseService = inject(SupabaseService);
  private readonly supabase = this.supabaseService.client;
  private readonly auth     = inject(AuthService);

  /** The Supabase project URL used to invoke Edge Functions */
  private get supabaseUrl(): string {
    return this.supabaseService.url
      ?? (this.supabase as unknown as { supabaseUrl?: string }).supabaseUrl
      ?? 'https://kevgwhiosnyemaftbjqs.supabase.co';
  }

  /** Public anon key used by Supabase Edge Functions gateway for guest requests */
  private get supabaseAnonKey(): string {
    return this.supabaseService.anonKey
      ?? (this.supabase as unknown as { supabaseKey?: string }).supabaseKey
      ?? '';
  }

  private buildEdgeFunctionHeaders(accessToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const anonKey = this.supabaseAnonKey;
    if (anonKey) {
      headers['apikey'] = anonKey;
    }
    const bearer = accessToken || anonKey;
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }
    return headers;
  }

  readonly cart           = signal<StoredCart | null>(null);
  readonly appliedCoupon  = signal<Coupon | null>(null);

  /** Server-verified discount amount (set after apply-coupon Edge Function responds) */
  readonly serverDiscount = signal<number>(0);

  /** Platform commission rate (loaded from platform_settings, fallback 20%) */
  readonly commissionRate = signal<number>(0.20);

  readonly expiryTime = signal<number>(Date.now() + 15 * 60 * 1000);

  readonly subtotal = computed(() => {
    const c = this.cart();
    if (!c || !c.items) return 0;
    return c.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  });

  readonly discount = computed(() => this.serverDiscount());

  readonly commission = computed(() => {
    const totalAmount = this.total();
    return Math.round(totalAmount * this.commissionRate() * 100) / 100;
  });

  readonly total = computed(() =>
    Math.max(0, this.subtotal() - this.discount())
  );

  readonly guestEmail = signal<string>('');
  readonly guestName  = signal<string>('');

  constructor() {
    this.loadCart();
    this.loadCoupon();
    this.loadGuestInfo();
    this.loadCommissionRate();
  }

  private loadCoupon(): void {
    try {
      const raw = sessionStorage.getItem('tf_coupon');
      const currentSessionId = this.cart()?.sessionId;
      if (!raw || !currentSessionId) return;
      const parsed = JSON.parse(raw) as {
        sessionId?: string;
        coupon?: Coupon;
        discountAmount?: number;
      };
      if (parsed.sessionId === currentSessionId && parsed.coupon) {
        this.appliedCoupon.set(parsed.coupon);
        this.serverDiscount.set(Number(parsed.discountAmount ?? 0));
      } else {
        sessionStorage.removeItem('tf_coupon');
      }
    } catch (e) {
      console.error('Error loading coupon from storage:', e);
    }
  }

  loadGuestInfo(): void {
    try {
      const raw = sessionStorage.getItem('tf_guest_info');
      if (raw) {
        const parsed = JSON.parse(raw) as { email?: string; name?: string };
        if (parsed.email) this.guestEmail.set(parsed.email);
        if (parsed.name)  this.guestName.set(parsed.name);
      }
    } catch (e) {
      console.error('Error loading guest info:', e);
    }
  }

  setGuestInfo(email: string, name: string): void {
    this.guestEmail.set(email.trim());
    this.guestName.set(name.trim());
    sessionStorage.setItem('tf_guest_info', JSON.stringify({ email: email.trim(), name: name.trim() }));
  }

  private readonly cache = inject(RequestCacheService);

  async loadCommissionRate(): Promise<void> {
    try {
      const rate = await this.cache.getOrFetch<number | null>(
        'settings:commission_rate',
        async () => {
          const { data, error } = await this.supabase
            .from('platform_settings')
            .select('value')
            .eq('key', 'commission_rate')
            .maybeSingle();

          if (error) {
            reportError(error, { operation: 'checkout.loadCommissionRate' });
            return null;
          }

          if (data && data.value !== undefined && data.value !== null) {
            const parsed = typeof data.value === 'number'
              ? data.value
              : parseFloat(String(data.value).replace(/['"]/g, ''));
            if (!isNaN(parsed) && parsed >= 0) {
              return parsed;
            }
          }
          return null;
        },
        5 * 60_000,
      );

      if (rate !== null) {
        this.commissionRate.set(rate);
      }
    } catch (err) {
      reportError(err, { operation: 'checkout.loadCommissionRate' });
    }
  }

  loadCart(): StoredCart | null {
    try {
      const raw = sessionStorage.getItem('tf_cart');
      if (raw) {
        const parsed = JSON.parse(raw) as StoredCart;
        this.cart.set(parsed);
        const lockedMs = parsed.lockedUntil ? new Date(parsed.lockedUntil).getTime() : NaN;
        const exp = !isNaN(lockedMs)
          ? lockedMs
          : (parsed.createdAt || Date.now()) + 15 * 60 * 1000;
        this.expiryTime.set(exp);
        this.loadCoupon();
        return parsed;
      }
    } catch (e) {
      console.error('Error loading cart from storage:', e);
    }
    this.cart.set(null);
    return null;
  }

  // ---------------------------------------------------------------------------
  // Coupon — server-side validated via Edge Function
  // ---------------------------------------------------------------------------

  async applyCoupon(code: string): Promise<CouponResult> {
    const c = this.cart();
    if (!c) {
      return { valid: false, message: 'No hay boletos en el carrito.' };
    }

    const session = await this.supabase.auth.getSession();
    const token   = session.data.session?.access_token;
    const headers = this.buildEdgeFunctionHeaders(token);

    try {
      const res = await resilientFetch(
        `${this.supabaseUrl}/functions/v1/apply-coupon`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            code,
            eventId: c.eventId,
            sessionId: c.sessionId,
            subtotal: this.subtotal(),
            items: (c.items || []).map((i) => ({
              sku: i.sku,
              price: i.price,
              quantity: i.quantity,
            })),
          }),
        },
        {
          service: 'edge:apply-coupon',
          operation: 'checkout.applyCoupon',
          timeoutMs: 12_000,
          maxRetries: 2,
          retryable: true, // Coupon validation is read-only / idempotent
          context: { eventId: c.eventId, sessionId: c.sessionId },
        },
      );

      const result = await safeParseJson<CouponResult & { error?: string; code?: string; requestId?: string }>(res);

      if (!res.ok) {
        const appErr = httpResponseToAppError(
          res.status,
          result,
          'Error al validar el cupón.',
          { eventId: c.eventId, sessionId: c.sessionId, service: 'edge:apply-coupon' },
        );
        reportWarn('apply-coupon returned non-OK', {
          operation: 'checkout.applyCoupon',
          eventId: c.eventId,
          sessionId: c.sessionId,
          status: res.status,
        });
        return { valid: false, message: appErr.userMessage };
      }

      if (!result) {
        reportWarn('apply-coupon returned non-JSON body', {
          operation: 'checkout.applyCoupon',
          eventId: c.eventId,
          sessionId: c.sessionId,
        });
        return { valid: false, message: 'Error al interpretar la respuesta del cupón.' };
      }

      if (result.valid && result.couponId) {
        // Store coupon as a minimal Coupon object for display purposes
        const couponObj = {
          id:         result.couponId,
          code:       result.code ?? code,
          type:       result.type as Coupon['type'],
          value:      result.value ?? 0,
          ticket_sku: result.ticketSku ?? null,
          event_id:   c.eventId,
          is_active:  true,
          uses_count: 0,
        } as Coupon;
        const discountAmt = result.discountAmount ?? 0;
        this.appliedCoupon.set(couponObj);
        this.serverDiscount.set(discountAmt);
        sessionStorage.setItem(
          'tf_coupon',
          JSON.stringify({
            sessionId: c.sessionId,
            coupon: couponObj,
            discountAmount: discountAmt,
          })
        );
      }

      return result;
    } catch (err) {
      const classified = reportError(err, {
        operation: 'checkout.applyCoupon',
        eventId: c.eventId,
        sessionId: c.sessionId,
      });
      return { valid: false, message: toUserMessage(classified, 'Error de conexión al validar el cupón.') };
    }
  }

  removeCoupon(): void {
    this.appliedCoupon.set(null);
    this.serverDiscount.set(0);
    sessionStorage.removeItem('tf_coupon');
  }

  // ---------------------------------------------------------------------------
  // Finalize order — delegates to Edge Function (server-side atomic)
  // ---------------------------------------------------------------------------

  async finalizeOrder(
    paypalOrderId: string,
    isFree = false
  ): Promise<{ order: Order & { access_token?: string }; ticketUrl?: string; isGuest?: boolean }> {
    const c    = this.cart();
    const user = this.auth.user();
    const gEmail = this.guestEmail();
    const gName  = this.guestName();

    if (!c) {
      throw new ValidationError('Sesión de compra no válida.');
    }

    if (!user && (!gEmail || !gEmail.trim())) {
      throw new ValidationError('Por favor proporciona tu correo electrónico para enviarte los boletos.');
    }

    const session = await this.supabase.auth.getSession();
    const token   = session.data.session?.access_token;
    const headers = this.buildEdgeFunctionHeaders(token);

    const coup = this.appliedCoupon();

    const res = await resilientFetch(
      `${this.supabaseUrl}/functions/v1/create-order`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          paypalOrderId,
          sessionId: c.sessionId,
          eventId: c.eventId,
          couponId: coup ? coup.id : null,
          isFree,
          guestEmail: user ? null : gEmail.trim(),
          guestName: user ? null : (gName.trim() || gEmail.trim()),
        }),
      },
      {
        service: 'edge:create-order',
        operation: 'checkout.finalizeOrder',
        timeoutMs: 25_000,
        maxRetries: 2,
        // Safe to retry on network/5xx: create-order is idempotent on paypalOrderId/sessionId
        retryable: true,
        context: { eventId: c.eventId, sessionId: c.sessionId, userId: user?.id ?? null },
      },
    );

    const result = await safeParseJson<{
      order?: Order & { access_token?: string };
      ticketUrl?: string;
      isGuest?: boolean;
      error?: string;
      code?: string;
      requestId?: string;
    }>(res);

    if (!res.ok || !result?.order) {
      throw httpResponseToAppError(
        res.status,
        result,
        'No se pudo completar la orden.',
        { eventId: c.eventId, sessionId: c.sessionId, service: 'edge:create-order' },
      );
    }

    // Clear cart after successful server-side order creation
    this.clearCart();

    return {
      order: result.order,
      ticketUrl: result.ticketUrl,
      isGuest: result.isGuest,
    };
  }

  // ---------------------------------------------------------------------------
  // Release all ticket locks for the current session (cancel / timeout)
  // ---------------------------------------------------------------------------

  async releaseAllLocks(): Promise<void> {
    const c = this.cart();
    if (!c?.sessionId) return;

    try {
      // Call each lock individually using the existing SQL function
      const lockIds = c.items
        .map((i) => i.lockId)
        .filter(Boolean);

      const releasePromises = lockIds.map((lockId) =>
        this.supabase.rpc('release_ticket_lock', {
          p_lock_id: lockId,
          p_session_id: c.sessionId,
        })
      );

      const outcomes = await Promise.allSettled(releasePromises);
      outcomes.forEach((outcome, idx) => {
        const lockId = lockIds[idx];
        if (outcome.status === 'rejected') {
          reportError(outcome.reason, {
            operation: 'checkout.releaseAllLocks',
            eventId: c.eventId,
            sessionId: c.sessionId,
            lockId,
          });
        } else if (outcome.value?.error) {
          reportError(outcome.value.error, {
            operation: 'checkout.releaseAllLocks',
            eventId: c.eventId,
            sessionId: c.sessionId,
            lockId,
          });
        }
      });
    } catch (err) {
      reportError(err, {
        operation: 'checkout.releaseAllLocks',
        eventId: c.eventId,
        sessionId: c.sessionId,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Clear cart (also releases locks)
  // ---------------------------------------------------------------------------

  clearCart(): void {
    sessionStorage.removeItem('tf_cart');
    sessionStorage.removeItem('tf_coupon');
    this.cart.set(null);
    this.appliedCoupon.set(null);
    this.serverDiscount.set(0);
  }

  /**
   * Cancel checkout: release locks then clear cart.
   * Call this from the Cancel button and on timer expiry.
   */
  async cancelCheckout(): Promise<void> {
    await this.releaseAllLocks();
    this.clearCart();
  }
}
