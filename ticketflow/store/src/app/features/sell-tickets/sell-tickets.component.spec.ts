import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SellTicketsComponent } from './sell-tickets.component';
import { SeoService } from '../../core/services/seo.service';

describe('SellTicketsComponent', () => {
  let seoServiceSpy: { updateTags: jest.Mock; setJsonLd: jest.Mock };

  beforeEach(async () => {
    seoServiceSpy = {
      updateTags: jest.fn(),
      setJsonLd: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SellTicketsComponent],
      providers: [
        provideRouter([]),
        { provide: SeoService, useValue: seoServiceSpy },
      ],
    }).compileComponents();
  });

  it('computes MXN gross, 20% commission, and 80% net payout accurately', () => {
    const fixture = TestBed.createComponent(SellTicketsComponent);
    const component = fixture.componentInstance;

    expect(component.ticketPrice()).toBe(350);
    expect(component.ticketCount()).toBe(150);
    expect(component.grossSales()).toBe(52500);
    expect(component.platformCommission()).toBe(10500);
    expect(component.organizerNet()).toBe(42000);
    expect(component.netPerTicket()).toBe(280);

    component.applyPreset({ label: 'Test', price: 500, count: 200 });
    expect(component.grossSales()).toBe(100000);
    expect(component.platformCommission()).toBe(20000);
    expect(component.organizerNet()).toBe(80000);
    expect(component.netPerTicket()).toBe(400);
  });

  it('toggles FAQ items cleanly', () => {
    const fixture = TestBed.createComponent(SellTicketsComponent);
    const component = fixture.componentInstance;

    expect(component.openFaqIndex()).toBe(0);
    component.toggleFaq(0);
    expect(component.openFaqIndex()).toBeNull();
    component.toggleFaq(2);
    expect(component.openFaqIndex()).toBe(2);
  });

  it('injects FAQPage and BreadcrumbList JSON-LD on init and clears on destroy', () => {
    const fixture = TestBed.createComponent(SellTicketsComponent);
    fixture.detectChanges();

    expect(seoServiceSpy.updateTags).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalUrl: 'https://boletocoqueto.com/vender',
      })
    );
    expect(seoServiceSpy.setJsonLd).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ '@type': 'FAQPage' }),
        expect.objectContaining({ '@type': 'BreadcrumbList' }),
      ])
    );

    fixture.destroy();
    expect(seoServiceSpy.setJsonLd).toHaveBeenLastCalledWith(null);
  });
});
