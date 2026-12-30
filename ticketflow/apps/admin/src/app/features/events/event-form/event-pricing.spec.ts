import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { ToastService } from '@ticketflow/shared-ui';
import { ArtistsService } from '../../artists/artists.service';
import { TicketsService } from '../../tickets/tickets.service';
import { VenuesService } from '../../venues/venues.service';
import { EventsService } from '../events.service';
import {
  EventFormComponent,
  type CouponRow,
  type SkuTierRow,
} from './event-form.component';

describe('EventFormComponent — Pricing, SKU & Coupon Formatting', () => {
  let component: EventFormComponent;
  let fixture: ComponentFixture<EventFormComponent>;

  beforeEach(async () => {
    const mockAuthService = {
      waitForAuthReady: jest.fn().mockResolvedValue(undefined),
      user: signal<{ id: string } | null>({ id: 'artist-user-1' }),
    };

    const mockArtistsService = {
      getMyArtistProfile: jest.fn().mockResolvedValue({ id: 'artist-1' }),
    };

    const mockEventsService = {
      getEventTypes: jest.fn().mockResolvedValue([]),
      getEvent: jest.fn().mockResolvedValue(null),
      createEvent: jest.fn(),
      updateEvent: jest.fn(),
    };

    const mockVenuesService = {
      getVenues: jest.fn().mockResolvedValue([]),
    };

    const mockTicketsService = {
      getCommissionRate: jest.fn().mockResolvedValue(0.12),
      createTicketType: jest.fn(),
      updateTicketType: jest.fn(),
      deleteTicketType: jest.fn(),
      createCoupon: jest.fn(),
      updateCoupon: jest.fn(),
      deleteCoupon: jest.fn(),
    };

    const mockToastService = {
      success: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [EventFormComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
        { provide: ArtistsService, useValue: mockArtistsService },
        { provide: EventsService, useValue: mockEventsService },
        { provide: VenuesService, useValue: mockVenuesService },
        { provide: TicketsService, useValue: mockTicketsService },
        { provide: ToastService, useValue: mockToastService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EventFormComponent);
    component = fixture.componentInstance;
  });

  describe('Retention commission calculation (calcCommission & calcNet)', () => {
    it('should calculate 12% retention commission and 88% artist net by default', () => {
      expect(component.commissionRate()).toBe(0.12);

      expect(component.calcCommission(500)).toBe(60);
      expect(component.calcNet(500)).toBe(440);

      expect(component.calcCommission(250)).toBe(30);
      expect(component.calcNet(250)).toBe(220);

      expect(component.calcCommission(0)).toBe(0);
      expect(component.calcNet(0)).toBe(0);
    });

    it('should clamp negative prices to 0 and round to 2 decimal places', () => {
      expect(component.calcCommission(-150)).toBe(0);
      expect(component.calcNet(-150)).toBe(0);

      // 99.99 * 0.12 = 11.9988 -> 12.00; net = 87.99
      expect(component.calcCommission(99.99)).toBe(12);
      expect(component.calcNet(99.99)).toBe(87.99);
      expect(
        Math.round((component.calcCommission(99.99) + component.calcNet(99.99)) * 100) / 100
      ).toBe(99.99);
    });

    it('should calculate commission and net correctly with a custom commission rate', () => {
      component.commissionRate.set(0.15);

      expect(component.calcCommission(1000)).toBe(150);
      expect(component.calcNet(1000)).toBe(850);

      component.commissionRate.set(0.125); // 12.5%
      expect(component.calcCommission(250)).toBe(31.25);
      expect(component.calcNet(250)).toBe(218.75);
    });
  });

  describe('SKU auto-generation (autoFillSkuIfEmpty)', () => {
    it('should generate SKU-XXXX-NN from locality name when sku is empty', () => {
      const row: SkuTierRow = {
        name: 'Acceso General',
        sku: '',
        stock: 100,
        price: 350,
      };

      component.autoFillSkuIfEmpty(row, 0);

      expect(row.sku).toBe('SKU-ACCE-01');
    });

    it('should sanitize special characters and pad index with leading zero', () => {
      const row: SkuTierRow = {
        name: '  V.I.P. Mesa #2  ',
        sku: '   ',
        stock: 20,
        price: 1200,
      };

      component.autoFillSkuIfEmpty(row, 2);

      expect(row.sku).toBe('SKU-VIPM-03');
    });

    it('should fallback to LOC prefix when name has no alphanumeric characters', () => {
      const row: SkuTierRow = {
        name: '$$$ ---',
        sku: '',
        stock: 50,
        price: 200,
      };

      component.autoFillSkuIfEmpty(row, 9);

      expect(row.sku).toBe('SKU-LOC-10');
    });

    it('should preserve an existing non-empty SKU without overwriting it', () => {
      const row: SkuTierRow = {
        name: 'Platino',
        sku: 'CUSTOM-PLAT-99',
        stock: 30,
        price: 900,
      };

      component.autoFillSkuIfEmpty(row, 0);

      expect(row.sku).toBe('CUSTOM-PLAT-99');
    });
  });

  describe('Coupon badge formatting in MXN (formatCouponBadge)', () => {
    const baseCoupon = (overrides: Partial<CouponRow>): CouponRow => ({
      code: 'TEST',
      type: 'percentage',
      value: 15,
      ticket_sku: null,
      max_uses: 50,
      uses_count: 0,
      is_active: true,
      ...overrides,
    });

    it('should format percentage coupon badges', () => {
      expect(component.formatCouponBadge(baseCoupon({ type: 'percentage', value: 25 }))).toBe(
        '25% OFF'
      );
      expect(component.formatCouponBadge(baseCoupon({ type: 'percentage', value: null }))).toBe(
        '0% OFF'
      );
    });

    it('should format fixed amount coupon badges in MXN', () => {
      expect(component.formatCouponBadge(baseCoupon({ type: 'fixed', value: 150 }))).toBe(
        '$150 MXN OFF'
      );
      expect(component.formatCouponBadge(baseCoupon({ type: 'fixed', value: null }))).toBe(
        '$0 MXN OFF'
      );
    });

    it('should format courtesy coupon badges as "Cortesía"', () => {
      expect(component.formatCouponBadge(baseCoupon({ type: 'courtesy', value: null }))).toBe(
        'Cortesía'
      );
    });

    it('should format bogo coupon badges as "2x1"', () => {
      expect(component.formatCouponBadge(baseCoupon({ type: 'bogo', value: null }))).toBe('2x1');
    });
  });
});
