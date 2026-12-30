import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService, SupabaseService } from '@ticketflow/data-access';
import type { Coupon } from '@ticketflow/models';
import { CheckoutService, type StoredCart } from './checkout.service';

describe('CheckoutService', () => {
  let service: CheckoutService;
  let mockRpc: jest.Mock;
  let mockMaybeSingle: jest.Mock;
  let mockGetSession: jest.Mock;
  let mockUserSignal: ReturnType<typeof signal<{ id: string; email: string } | null>>;

  const buildCart = (overrides: Partial<StoredCart> = {}): StoredCart => ({
    eventId: 'evt-001',
    eventName: 'Noche de Comedia CDMX',
    eventDate: '2026-12-20T20:00:00.000Z',
    venueName: 'Foro Coqueto',
    flyerUrl: null,
    sessionId: 'sess-abc-123',
    createdAt: 1700000000000,
    items: [
      {
        ticketTypeId: 'tt-vip',
        lockId: 'lock-1',
        name: 'VIP',
        sku: 'SKU-VIP-01',
        price: 500,
        quantity: 2,
      },
      {
        ticketTypeId: 'tt-gen',
        lockId: 'lock-2',
        name: 'General',
        sku: 'SKU-GEN-01',
        price: 250,
        quantity: 1,
      },
    ],
    ...overrides,
  });

  const setupService = (commissionDbResponse: { data: { value: unknown } | null } = { data: null }) => {
    TestBed.resetTestingModule();

    mockRpc = jest.fn().mockResolvedValue({ data: { success: true }, error: null });
    mockMaybeSingle = jest.fn().mockResolvedValue(commissionDbResponse);
    mockGetSession = jest.fn().mockResolvedValue({
      data: { session: { access_token: 'mock-jwt-token' } },
    });
    mockUserSignal = signal<{ id: string; email: string } | null>(null);

    const mockSupabaseClient = {
      supabaseUrl: 'https://test.supabase.co',
      rpc: mockRpc,
      auth: {
        getSession: mockGetSession,
      },
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: mockMaybeSingle,
          }),
        }),
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        CheckoutService,
        {
          provide: SupabaseService,
          useValue: {
            url: 'https://test.supabase.co',
            anonKey: 'mock-anon-key',
            client: mockSupabaseClient,
          },
        },
        { provide: AuthService, useValue: { user: mockUserSignal } },
      ],
    });

    service = TestBed.inject(CheckoutService);
  };

  beforeEach(() => {
    sessionStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  describe('Cart loading & expiryTime calculation', () => {
    it('should load cart from sessionStorage and compute expiryTime from server lockedUntil', () => {
      const serverLockIso = '2026-12-06T14:30:00.000Z';
      const cart = buildCart({ lockedUntil: serverLockIso });
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));

      setupService();

      expect(service.cart()).toEqual(cart);
      expect(service.expiryTime()).toBe(new Date(serverLockIso).getTime());
    });

    it('should fallback to createdAt + 15 minutes when lockedUntil is missing or invalid', () => {
      const createdAt = 1765000000000;
      const cartWithoutLock = buildCart({ lockedUntil: null, createdAt });
      sessionStorage.setItem('tf_cart', JSON.stringify(cartWithoutLock));

      setupService();

      expect(service.cart()).toEqual(cartWithoutLock);
      expect(service.expiryTime()).toBe(createdAt + 15 * 60 * 1000);

      // Invalid ISO string should also fallback to createdAt + 15 minutes
      const cartInvalidLock = buildCart({ lockedUntil: 'not-a-date', createdAt });
      sessionStorage.setItem('tf_cart', JSON.stringify(cartInvalidLock));
      service.loadCart();

      expect(service.expiryTime()).toBe(createdAt + 15 * 60 * 1000);
    });

    it('should fallback to Date.now() + 15 minutes when both lockedUntil and createdAt are missing', () => {
      const fixedNow = 1765050000000;
      jest.spyOn(Date, 'now').mockReturnValue(fixedNow);

      const cartNoTimestamps = buildCart({ lockedUntil: undefined, createdAt: 0 });
      sessionStorage.setItem('tf_cart', JSON.stringify(cartNoTimestamps));

      setupService();

      expect(service.expiryTime()).toBe(fixedNow + 15 * 60 * 1000);
    });

    it('should return null when sessionStorage has no cart or malformed JSON', () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      sessionStorage.setItem('tf_cart', '{invalid-json');

      setupService();

      expect(service.cart()).toBeNull();
      expect(errorSpy).toHaveBeenCalled();
    });
  });

  describe('Pricing totals & 12% retention commission', () => {
    it('should compute subtotal, discount, total and 12% commission on total', () => {
      const cart = buildCart(); // 2*500 + 1*250 = 1250
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));

      setupService();

      expect(service.subtotal()).toBe(1250);
      expect(service.discount()).toBe(0);
      expect(service.total()).toBe(1250);
      expect(service.commissionRate()).toBe(0.12);
      // 12% retention on total: 1250 * 0.12 = 150
      expect(service.commission()).toBe(150);
    });

    it('should recalculate total and commission after applying serverDiscount', () => {
      const cart = buildCart(); // subtotal = 1250
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      service.serverDiscount.set(250);

      expect(service.subtotal()).toBe(1250);
      expect(service.discount()).toBe(250);
      expect(service.total()).toBe(1000);
      // 12% of 1000 = 120
      expect(service.commission()).toBe(120);
    });

    it('should never produce a negative total or commission when discount exceeds subtotal', () => {
      const cart = buildCart({
        items: [
          {
            ticketTypeId: 'tt-1',
            lockId: 'lock-1',
            name: 'General',
            sku: 'SKU-GEN-01',
            price: 300,
            quantity: 1,
          },
        ],
      });
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      service.serverDiscount.set(500);

      expect(service.subtotal()).toBe(300);
      expect(service.discount()).toBe(500);
      expect(service.total()).toBe(0);
      expect(service.commission()).toBe(0);
    });

    it('should load custom commission rate from platform_settings when available', async () => {
      const cart = buildCart(); // subtotal = 1250
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService({ data: { value: '0.15' } });

      await service.loadCommissionRate();

      expect(service.commissionRate()).toBe(0.15);
      expect(service.commission()).toBe(187.5);
    });
  });

  describe('Guest info, coupon removal, and cancelCheckout', () => {
    it('should persist trimmed guest info with setGuestInfo and restore it with loadGuestInfo', () => {
      setupService();

      service.setGuestInfo('  ana@correo.com  ', '  Ana López  ');

      expect(service.guestEmail()).toBe('ana@correo.com');
      expect(service.guestName()).toBe('Ana López');
      expect(JSON.parse(sessionStorage.getItem('tf_guest_info') || '{}')).toEqual({
        email: 'ana@correo.com',
        name: 'Ana López',
      });

      // Reset signals and reload from sessionStorage
      service.guestEmail.set('');
      service.guestName.set('');
      service.loadGuestInfo();

      expect(service.guestEmail()).toBe('ana@correo.com');
      expect(service.guestName()).toBe('Ana López');
    });

    it('should clear appliedCoupon and serverDiscount on removeCoupon', () => {
      const cart = buildCart();
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      service.appliedCoupon.set({
        id: 'coup-1',
        code: 'PROMO20',
        type: 'percentage',
        value: 20,
        ticket_sku: null,
        event_id: cart.eventId,
        is_active: true,
        uses_count: 1,
      } as Coupon);
      service.serverDiscount.set(250);

      expect(service.total()).toBe(1000);

      service.removeCoupon();

      expect(service.appliedCoupon()).toBeNull();
      expect(service.serverDiscount()).toBe(0);
      expect(service.discount()).toBe(0);
      expect(service.total()).toBe(1250);
    });

    it('should release every ticket lock via release_ticket_lock RPC and clear cart on cancelCheckout', async () => {
      const cart = buildCart({
        items: [
          {
            ticketTypeId: 'tt-vip',
            lockId: 'lock-aaa',
            name: 'VIP',
            sku: 'SKU-VIP',
            price: 600,
            quantity: 1,
          },
          {
            ticketTypeId: 'tt-gen',
            lockId: 'lock-bbb',
            name: 'General',
            sku: 'SKU-GEN',
            price: 300,
            quantity: 2,
          },
          {
            ticketTypeId: 'tt-empty-lock',
            lockId: '',
            name: 'Sin Lock',
            sku: 'SKU-NOLOCK',
            price: 100,
            quantity: 1,
          },
        ],
      });
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      service.appliedCoupon.set({ id: 'coup-1', code: 'VIP10' } as Coupon);
      service.serverDiscount.set(100);

      await service.cancelCheckout();

      expect(mockRpc).toHaveBeenCalledTimes(2);
      expect(mockRpc).toHaveBeenNthCalledWith(1, 'release_ticket_lock', {
        p_lock_id: 'lock-aaa',
        p_session_id: cart.sessionId,
      });
      expect(mockRpc).toHaveBeenNthCalledWith(2, 'release_ticket_lock', {
        p_lock_id: 'lock-bbb',
        p_session_id: cart.sessionId,
      });

      expect(service.cart()).toBeNull();
      expect(service.appliedCoupon()).toBeNull();
      expect(service.serverDiscount()).toBe(0);
      expect(sessionStorage.getItem('tf_cart')).toBeNull();
    });
  });

  describe('applyCoupon authentication headers for guests and authenticated users', () => {
    it('should send anonKey in apikey and Authorization headers when user is not logged in (guest)', async () => {
      const cart = buildCart();
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      mockGetSession.mockResolvedValueOnce({ data: { session: null } });

      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            valid: true,
            couponId: 'coup-guest-1',
            code: 'GUEST20',
            type: 'percentage',
            value: 20,
            discountAmount: 250,
            message: '¡Cupón aplicado exitosamente!',
          }),
      });
      const originalFetch = globalThis.fetch;
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      try {
        const result = await service.applyCoupon('GUEST20');

        expect(result.valid).toBe(true);
        expect(service.appliedCoupon()?.code).toBe('GUEST20');
        expect(service.discount()).toBe(250);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(init.headers);
        expect(headers.get('apikey')).toBe('mock-anon-key');
        expect(headers.get('Authorization')).toBe('Bearer mock-anon-key');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('should send user JWT in Authorization header and anonKey in apikey when user is logged in', async () => {
      const cart = buildCart();
      sessionStorage.setItem('tf_cart', JSON.stringify(cart));
      setupService();

      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            valid: true,
            couponId: 'coup-auth-1',
            code: 'AUTH10',
            type: 'percentage',
            value: 10,
            discountAmount: 125,
            message: '¡Cupón aplicado exitosamente!',
          }),
      });
      const originalFetch = globalThis.fetch;
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      try {
        const result = await service.applyCoupon('AUTH10');

        expect(result.valid).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(init.headers);
        expect(headers.get('apikey')).toBe('mock-anon-key');
        expect(headers.get('Authorization')).toBe('Bearer mock-jwt-token');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
