import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { MetaPixelService } from './meta-pixel.service';

describe('MetaPixelService (Security S-05)', () => {
  let service: MetaPixelService;
  let routerEvents$: Subject<unknown>;

  beforeEach(() => {
    routerEvents$ = new Subject<unknown>();

    // Ensure clean URL & window state
    window.history.replaceState({}, '', '/event/evt-123');
    delete window.fbq;
    delete window._fbq;

    TestBed.configureTestingModule({
      providers: [
        MetaPixelService,
        {
          provide: Router,
          useValue: { events: routerEvents$.asObservable() },
        },
      ],
    });

    service = TestBed.inject(MetaPixelService);
  });

  afterEach(() => {
    service.unload();
    window.history.replaceState({}, '', '/');
  });

  it('sets fbq.disablePushState = true when loading a valid numeric pixel ID', () => {
    service.load('123456789012345');

    expect(window.fbq).toBeDefined();
    expect(window.fbq?.disablePushState).toBe(true);
  });

  it('rejects non-numeric pixel IDs to prevent script injection', () => {
    service.load('12345" onclick="alert(1)');
    expect(window.fbq).toBeUndefined();
  });

  it('detects all capability-token routes and token query parameters', () => {
    expect(service.isSensitiveTokenUrl('/ticket/ord-1?token=secret')).toBe(true);
    expect(service.isSensitiveTokenUrl('/transfer/abcdef123456')).toBe(true);
    expect(service.isSensitiveTokenUrl('/thank-you?orderId=1&token=abc')).toBe(true);
    expect(service.isSensitiveTokenUrl('/gracias?orderId=1')).toBe(true);
    expect(service.isSensitiveTokenUrl('/checkout/confirmation/ord-1?token=abc')).toBe(true);
    expect(service.isSensitiveTokenUrl('/staff-invite?token=xyz')).toBe(true);
    expect(service.isSensitiveTokenUrl('/accept-invite/xyz')).toBe(true);
    expect(service.isSensitiveTokenUrl('/any-route?token=secret')).toBe(true);

    expect(service.isSensitiveTokenUrl('/event/evt-123')).toBe(false);
    expect(service.isSensitiveTokenUrl('/checkout/payment')).toBe(false);
    expect(service.isSensitiveTokenUrl('/search?q=rock')).toBe(false);
  });

  it('refuses to load Meta Pixel when current URL carries a capability token', () => {
    window.history.replaceState({}, '', '/ticket/ord-1?token=supersecret');

    service.load('123456789012345');

    expect(window.fbq).toBeUndefined();
  });

  it('unloads Meta Pixel and refuses to transmit events if URL becomes sensitive', () => {
    service.load('123456789012345');
    expect(window.fbq).toBeDefined();

    window.history.replaceState({}, '', '/transfer/secret-transfer-token');
    service.track('Purchase', { value: 500, currency: 'MXN' });

    expect(window.fbq).toBeUndefined();
  });

  it('automatically unloads Meta Pixel on NavigationStart to a capability-token route', () => {
    service.initRouteGuard();
    service.load('123456789012345');
    expect(window.fbq).toBeDefined();

    routerEvents$.next(new NavigationStart(1, '/ticket/ord-99?token=secret123'));

    expect(window.fbq).toBeUndefined();
  });

  it('keeps Meta Pixel loaded on NavigationStart to non-sensitive checkout routes', () => {
    service.initRouteGuard();
    service.load('123456789012345');
    expect(window.fbq).toBeDefined();

    routerEvents$.next(new NavigationStart(2, '/checkout/payment'));

    expect(window.fbq).toBeDefined();
  });
});
