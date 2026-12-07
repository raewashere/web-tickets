import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService, AuthService } from '@ticketflow/data-access';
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
  private readonly supabase = inject(SupabaseService).client;
  private readonly auth     = inject(AuthService);

  /** The Supabase project URL used to invoke Edge Functions */
  private get supabaseUrl(): string {
    // Access the same URL the SupabaseService uses
    return (this.supabase as unknown as { supabaseUrl: string }).supabaseUrl
      ?? 'https://kevgwhiosnyemaftbjqs.supabase.co';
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

  async loadCommissionRate(): Promise<void> {
    try {
      const { data } = await this.supabase
        .from('platform_settings')
        .select('value')
        .eq('key', 'commission_rate')
        .maybeSingle();

      if (data && data.value !== undefined && data.value !== null) {
        const parsed = typeof data.value === 'number'
          ? data.value
          : parseFloat(String(data.value).replace(/['"]/g, ''));
        if (!isNaN(parsed) && parsed >= 0) {
          this.commissionRate.set(parsed);
        }
      }
    } catch (err) {
      console.error('Error loading platform commission rate:', err);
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

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`${this.supabaseUrl}/functions/v1/apply-coupon`, {
        method:  'POST',
        headers,
        body: JSON.stringify({
          code,
          eventId:   c.eventId,
          sessionId: c.sessionId,
          subtotal:  this.subtotal(),
          items: (c.items || []).map((i) => ({
            sku: i.sku,
            price: i.price,
            quantity: i.quantity,
          })),
        }),
      });

      const result = await res.json() as CouponResult & { error?: string };

      if (!res.ok) {
        return { valid: false, message: result.error ?? 'Error al validar el cupón.' };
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
      console.error('applyCoupon error:', err);
      return { valid: false, message: 'Error de conexión al validar el cupón.' };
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
      throw new Error('Sesión de compra no válida.');
    }

    if (!user && (!gEmail || !gEmail.trim())) {
      throw new Error('Por favor proporciona tu correo electrónico para enviarte los boletos.');
    }

    const session = await this.supabase.auth.getSession();
    const token   = session.data.session?.access_token;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const coup = this.appliedCoupon();

    const res = await fetch(`${this.supabaseUrl}/functions/v1/create-order`, {
      method:  'POST',
      headers,
      body: JSON.stringify({
        paypalOrderId,
        sessionId:  c.sessionId,
        eventId:    c.eventId,
        couponId:   coup ? coup.id : null,
        isFree,
        guestEmail: user ? null : gEmail.trim(),
        guestName:  user ? null : (gName.trim() || gEmail.trim()),
      }),
    });

    const result = await res.json() as {
      order?: Order & { access_token?: string };
      ticketUrl?: string;
      isGuest?: boolean;
      error?: string;
    };

    if (!res.ok || !result.order) {
      throw new Error(result.error ?? 'No se pudo completar la orden.');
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

      await Promise.allSettled(releasePromises);
    } catch (err) {
      console.error('releaseAllLocks error:', err);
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
