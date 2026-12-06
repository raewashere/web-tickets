import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import QRCode from 'qrcode';
import { AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations } from '@ticketflow/models';
import { generateQrDataUrl } from '../../shared/utils/qr.utils';
import { WaitlistService } from '../../core/services/waitlist.service';
import { TicketTransferService } from '../transfer-ticket/ticket-transfer.service';
import { MyTicketsComponent } from './my-tickets.component';
import { MyTicketsService } from './my-tickets.service';

jest.mock('qrcode', () => ({
  __esModule: true,
  default: {
    toDataURL: jest.fn(),
    toCanvas: jest.fn(),
  },
}));

describe('MyTicketsComponent & QR Auth Payload', () => {
  let component: MyTicketsComponent;
  let fixture: ComponentFixture<MyTicketsComponent>;
  let mockMyTicketsService: {
    getMyOrders: jest.Mock;
    requestRefund: jest.Mock;
  };
  let mockWaitlistService: { getMyWaitlist: jest.Mock };
  let mockTransferService: {
    getMyPendingTransfers: jest.Mock;
    createTransfer: jest.Mock;
    cancelTransfer: jest.Mock;
  };
  let mockAuthService: {
    waitForAuthReady: jest.Mock;
    user: ReturnType<typeof signal<{ id: string; email: string; user_metadata?: Record<string, unknown> } | null>>;
  };

  const mockedQrCode = QRCode as jest.Mocked<typeof QRCode>;

  const futureDateIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastDateIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const buildOrder = (overrides: Partial<OrderWithRelations> = {}): OrderWithRelations =>
    ({
      id: '11111111-2222-3333-4444-555555555555',
      customer_id: 'user-1',
      event_id: 'evt-1',
      status: 'confirmed',
      subtotal: 500,
      discount: 0,
      commission: 100,
      total: 500,
      access_token: 'pub-token-xyz',
      guest_name: 'Sofía Ramírez',
      created_at: new Date().toISOString(),
      events: {
        id: 'evt-1',
        name: 'Show Estelar',
        event_date: futureDateIso,
        duration_minutes: 120,
        flyer_url: null,
        venues: {
          id: 'ven-1',
          name: 'Teatro Coqueto',
        },
      },
      order_items: [
        {
          id: 'oi-1',
          order_id: '11111111-2222-3333-4444-555555555555',
          ticket_type_id: 'tt-1',
          quantity: 2,
          unit_price: 250,
          ticket_types: {
            id: 'tt-1',
            name: 'Preferente',
            sku: 'SKU-PREF-01',
          },
        },
      ],
      refund_requests: [],
      ...overrides,
    }) as unknown as OrderWithRelations;

  beforeEach(async () => {
    jest.clearAllMocks();
    (mockedQrCode.toDataURL as jest.Mock).mockResolvedValue('data:image/png;base64,MOCK_QR_PNG');

    mockMyTicketsService = {
      getMyOrders: jest.fn().mockResolvedValue([]),
      requestRefund: jest.fn().mockResolvedValue({ success: true }),
    };

    mockWaitlistService = {
      getMyWaitlist: jest.fn().mockResolvedValue([]),
    };

    mockTransferService = {
      getMyPendingTransfers: jest.fn().mockResolvedValue([]),
      createTransfer: jest.fn().mockResolvedValue({ success: true }),
      cancelTransfer: jest.fn().mockResolvedValue({ success: true }),
    };

    mockAuthService = {
      waitForAuthReady: jest.fn().mockResolvedValue(undefined),
      user: signal<{ id: string; email: string; user_metadata?: Record<string, unknown> } | null>({
        id: 'user-1',
        email: 'sofia@example.com',
        user_metadata: { full_name: 'Sofía Ramírez' },
      }),
    };

    await TestBed.configureTestingModule({
      imports: [MyTicketsComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: MyTicketsService, useValue: mockMyTicketsService },
        { provide: WaitlistService, useValue: mockWaitlistService },
        { provide: TicketTransferService, useValue: mockTransferService },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MyTicketsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('QR payload generation (TICKETFLOW-AUTH-<id>)', () => {
    it('should generate QR data URL with exact TICKETFLOW-AUTH-<id> payload via generateQrDataUrl', async () => {
      const orderId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
      const payload = `TICKETFLOW-AUTH-${orderId}`;

      const dataUrl = await generateQrDataUrl(payload, 320);

      expect(dataUrl).toBe('data:image/png;base64,MOCK_QR_PNG');
      expect(mockedQrCode.toDataURL).toHaveBeenCalledWith(payload, {
        width: 320,
        margin: 3,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });
    });

    it('should encode TICKETFLOW-AUTH-<selectedOrderId> when MyTicketsComponent updates the pass QR', async () => {
      const order = buildOrder({ id: '9999aaaa-bbbb-cccc-dddd-eeeeffff0000' });
      mockMyTicketsService.getMyOrders.mockResolvedValue([order]);

      await component.loadData('user-1');

      expect(mockedQrCode.toDataURL).toHaveBeenCalledWith(
        'TICKETFLOW-AUTH-9999aaaa-bbbb-cccc-dddd-eeeeffff0000',
        expect.objectContaining({
          width: 320,
          margin: 3,
          errorCorrectionLevel: 'H',
        })
      );
      expect(component.passQrUrl()).toBe('data:image/png;base64,MOCK_QR_PNG');
    });
  });

  describe('Filtering, courtesy pricing format, and public share link', () => {
    it('should place refunded orders in pastOrders and exclude them from upcomingOrders even for future events', () => {
      const confirmedFuture = buildOrder({
        id: 'order-confirmed-future',
        status: 'confirmed',
        events: {
          id: 'evt-future',
          name: 'Evento Futuro',
          event_date: futureDateIso,
          duration_minutes: 120,
          flyer_url: null,
          venues: { id: 'v1', name: 'Foro A' },
        } as unknown as OrderWithRelations['events'],
      });

      const refundedFuture = buildOrder({
        id: 'order-refunded-future',
        status: 'refunded',
        events: {
          id: 'evt-refunded',
          name: 'Evento Reembolsado',
          event_date: futureDateIso,
          duration_minutes: 120,
          flyer_url: null,
          venues: { id: 'v2', name: 'Foro B' },
        } as unknown as OrderWithRelations['events'],
      });

      const confirmedPast = buildOrder({
        id: 'order-confirmed-past',
        status: 'confirmed',
        events: {
          id: 'evt-past',
          name: 'Evento Pasado',
          event_date: pastDateIso,
          duration_minutes: 120,
          flyer_url: null,
          venues: { id: 'v3', name: 'Foro C' },
        } as unknown as OrderWithRelations['events'],
      });

      component.rawOrders.set([confirmedFuture, refundedFuture, confirmedPast]);

      const upcoming = component.upcomingOrders();
      const past = component.pastOrders();

      expect(upcoming.map((o) => o.id)).toEqual(['order-confirmed-future']);
      expect(upcoming.some((o) => o.status === 'refunded')).toBe(false);

      expect(past.map((o) => o.id)).toEqual(['order-refunded-future', 'order-confirmed-past']);
      const refundedMapped = past.find((o) => o.id === 'order-refunded-future');
      expect(refundedMapped?.statusLabel).toBe('Reembolsada');
      expect(refundedMapped?.statusVariant).toBe('error');
    });

    it('should display courtesy $0 orders as "Cortesía ($0.00 MXN)" and never "$56.00"', () => {
      const courtesyOrder = buildOrder({
        id: 'order-courtesy-001',
        status: 'confirmed',
        subtotal: 0,
        discount: 0,
        commission: 0,
        total: 0,
      });

      const paidOrder = buildOrder({
        id: 'order-paid-002',
        status: 'confirmed',
        subtotal: 450,
        discount: 0,
        commission: 90,
        total: 450,
      });

      component.rawOrders.set([courtesyOrder, paidOrder]);

      const upcoming = component.upcomingOrders();
      const courtesyMapped = upcoming.find((o) => o.id === 'order-courtesy-001');
      const paidMapped = upcoming.find((o) => o.id === 'order-paid-002');

      expect(courtesyMapped?.totalAmountFormatted).toBe('Cortesía ($0.00 MXN)');
      expect(courtesyMapped?.totalAmountFormatted).not.toContain('$56.00');
      expect(paidMapped?.totalAmountFormatted).toContain('450.00');
      expect(paidMapped?.totalAmountFormatted).toContain('MXN');
    });

    it('should build the public link using /ticket/:orderId?token=... when copyPublicLink is called', async () => {
      const writeTextMock = jest.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: writeTextMock },
      });

      const order = buildOrder({
        id: 'ord-public-789',
        access_token: 'tok+abc/123=',
      });
      component.rawOrders.set([order]);
      const mappedPass = component.upcomingOrders()[0];

      component.copyPublicLink(mappedPass);
      await Promise.resolve();

      const expectedUrl = `${window.location.origin}/ticket/ord-public-789?token=${encodeURIComponent('tok+abc/123=')}`;
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenCalledWith(expectedUrl);
      expect(expectedUrl).toContain('/ticket/ord-public-789?token=');
      expect(component.copyFeedback()).toBe(true);
    });
  });
});
