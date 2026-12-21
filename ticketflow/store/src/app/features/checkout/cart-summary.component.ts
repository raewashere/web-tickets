import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CheckoutService } from './checkout.service';
import { CountdownTimerComponent } from '../../shared/ui/countdown-timer.component';
import { AuthService } from '@ticketflow/data-access';
import { ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-cart-summary',
  standalone: true,
  imports: [
    RouterModule,
    FormsModule,
    CountdownTimerComponent,
    NgClass
],
  template: `
    <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg">
    
      <!-- Steps Indicator -->
      <div class="flex items-center justify-center gap-3 sm:gap-6 font-label text-label-sm">
        <div class="flex items-center gap-2 text-light-primary dark:text-dark-primary font-bold">
          <span class="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center text-xs">1</span>
          <span>Revisión y Datos</span>
        </div>
        <div class="w-8 sm:w-12 h-0.5 bg-light-outline-variant dark:bg-dark-outline-variant"></div>
        <div class="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="w-6 h-6 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-xs">2</span>
          <span>Pago Seguro</span>
        </div>
        <div class="w-8 sm:w-12 h-0.5 bg-light-outline-variant dark:bg-dark-outline-variant"></div>
        <div class="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="w-6 h-6 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-xs">3</span>
          <span>Boletos Emitidos</span>
        </div>
      </div>
    
      <!-- Empty Cart State -->
      @if (!hasActiveCart()) {
        <div
          class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-4"
          >
          <div class="w-16 h-16 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center text-2xl">
            <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
          </div>
          <div class="space-y-1 max-w-md">
            <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Tu carrito está vacío
            </h2>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No tienes boletos reservados en este momento. Explora la cartelera para elegir tu próximo evento.
            </p>
          </div>
          <a
            routerLink="/search"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shadow-sm"
            >
            <i class="fa-solid fa-compass" aria-hidden="true"></i>
            <span>Explorar Cartelera</span>
          </a>
        </div>
      }
    
      <!-- Active Cart View -->
      @if (checkout.cart(); as cart) {
        @if (cart.items.length > 0) {
          <!-- Top Header / Bar inside Page -->
          <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-4 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40">
            <a
              [routerLink]="['/events', cart.eventId]"
              class="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface/85 dark:text-dark-on-surface/85 hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-md px-1 shrink-0 transition-colors duration-state-change"
              >
              <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
              <span>Cambiar boletos</span>
            </a>
            <store-countdown-timer [expiryTime]="checkout.expiryTime()"
              (timerExpired)="onTimerExpired()"
             />
          </div>
          <!-- Page Title & Reservation Notice -->
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
            <div>
              <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Revisa tu Orden
              </h1>
              <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Confirma tus datos y aplica un cupón antes de pasar al pago seguro.
              </p>
            </div>
            <span class="self-start sm:self-auto inline-flex items-center gap-1.5 bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-3 py-1 rounded-full font-label text-label-sm">
              <i class="fa-solid" [ngClass]="auth.user() ? 'fa-circle-check' : 'fa-bolt'" aria-hidden="true"></i>
              <span>{{ auth.user() ? 'Cuenta Autenticada' : 'Compra como Invitado · Sin registro' }}</span>
            </span>
          </div>
          <!-- Two-Column Checkout Grid -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <!-- Left Column: Buyer Info, Coupon, Continue CTA -->
            <div class="lg:col-span-7 flex flex-col gap-gutter-lg">
              <!-- Step 1: Buyer Details -->
              <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    1. Datos de entrega de boletos
                  </h2>
                  <span class="font-label text-label-sm text-light-primary dark:text-dark-primary font-semibold">
                    {{ auth.user() ? 'Cuenta vinculada' : 'Sin contraseña' }}
                  </span>
                </div>
                <!-- Authenticated user summary -->
                @if (auth.user(); as u) {
                  <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-user-check" aria-hidden="true"></i>
                      </div>
                      <div class="min-w-0">
                        <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                          {{ u.user_metadata['full_name'] || u.email }}
                        </p>
                        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          Tus boletos QR se guardarán en Mis Boletos y se enviarán a {{ u.email }}
                        </p>
                      </div>
                    </div>
                  </div>
                }
                <!-- Guest Checkout Inputs -->
                @if (!auth.user()) {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <label class="flex flex-col gap-1.5">
                      <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre completo *</span>
                      <input
                        id="buyer-name"
                        type="text"
                        [(ngModel)]="buyerName"
                        placeholder="Ej. Ana García"
                        aria-describedby="buyer-name-hint"
                        class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm transition-colors duration-state-change"
                        />
                      <span id="buyer-name-hint" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Aparecerá en tu boleto digital.
                      </span>
                    </label>
                    <label class="flex flex-col gap-1.5">
                      <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo electrónico *</span>
                      <div class="relative flex items-center">
                        <span aria-hidden="true" class="absolute left-3.5 text-light-outline dark:text-dark-outline">
                          <i class="fa-regular fa-envelope"></i>
                        </span>
                        <input
                          id="buyer-email"
                          type="email"
                          [(ngModel)]="buyerEmail"
                          placeholder="tu@correo.com"
                          inputmode="email"
                          aria-describedby="buyer-email-hint"
                          class="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm transition-colors duration-state-change"
                          />
                      </div>
                      <span id="buyer-email-hint" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Enviaremos tus códigos QR aquí.
                      </span>
                    </label>
                  </div>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ¿Ya tienes cuenta?
                    <a
                      routerLink="/login"
                      [queryParams]="{ returnUrl: '/checkout' }"
                      class="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                      >
                      Inicia sesión aquí
                    </a>
                    para guardar tus boletos en tu historial.
                  </p>
                }
                @if (buyerError()) {
                  <p class="text-xs text-light-error dark:text-dark-error font-semibold flex items-center gap-1.5">
                    <i class="fa-solid fa-triangle-exclamation"></i> {{ buyerError() }}
                  </p>
                }
              </section>
              <!-- Step 2: Coupon Code -->
              <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  2. Cupón de descuento (opcional)
                </h2>
                <!-- Applied Coupon Badge -->
                @if (checkout.appliedCoupon(); as coupon) {
                  <div
                    class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/60 border border-light-primary/30 dark:border-dark-primary/30"
                    >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <i class="fa-solid fa-tag text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true"></i>
                      <div class="min-w-0">
                        <p class="font-mono text-mono-md font-bold text-light-on-primary-container dark:text-dark-on-primary-container">
                          {{ coupon.code }}
                          <span class="font-body text-body-sm font-normal ml-1">
                            (-{{ formatCurrency(checkout.discount()) }})
                          </span>
                        </p>
                        @if (coupon.ticket_sku) {
                          <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Aplica a localidad SKU: {{ coupon.ticket_sku }}
                          </p>
                        }
                      </div>
                    </div>
                    <button
                      type="button"
                      (click)="removeCoupon()"
                      class="shrink-0 text-xs font-label font-semibold text-light-error dark:text-dark-error hover:underline px-2 py-1"
                      >
                      Quitar
                    </button>
                  </div>
                }
                <!-- Coupon Form (hidden while one is applied) -->
                @if (!checkout.appliedCoupon()) {
                  <form
                    (ngSubmit)="applyCoupon()"
                    id="coupon-form"
                    class="flex flex-col sm:flex-row items-stretch sm:items-start gap-gutter-sm"
                    >
                    <div class="flex-1 flex flex-col gap-1.5">
                      <input
                        id="coupon-input"
                        type="text"
                        [(ngModel)]="couponInput"
                        name="couponInput"
                        aria-label="Código de cupón"
                        placeholder="Ingresa tu código promocional"
                        class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md uppercase transition-colors duration-state-change"
                        />
                      @if (couponFeedback()) {
                        <span
                          id="coupon-feedback"
                          [class]="couponIsSuccess() ? 'text-light-primary dark:text-dark-primary font-medium font-body text-body-sm' : 'text-light-error dark:text-dark-error font-medium font-body text-body-sm'"
                          >
                          {{ couponFeedback() }}
                        </span>
                      }
                    </div>
                    <button
                      type="submit"
                      [disabled]="isCheckingCoupon() || !couponInput.trim()"
                      class="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change"
                      >
                      <span>{{ isCheckingCoupon() ? 'Validando...' : 'Aplicar Cupón' }}</span>
                    </button>
                  </form>
                }
              </section>
              <!-- Step 3: Proceed to Payment Step -->
              <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    3. Continuar al Pago Seguro
                  </h2>
                  <span class="inline-flex items-center gap-1.5 text-light-primary dark:text-dark-primary font-label text-label-sm font-semibold">
                    <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
                    <span>TLS 256-bit</span>
                  </span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ checkout.total() === 0
                  ? 'Tu orden es 100% bonificada ($0.00 MXN). Continúa para emitir tus boletos QR de cortesía.'
                  : 'En el siguiente paso podrás pagar de forma segura con PayPal o tarjeta de crédito/débito.' }}
                </p>
                <div class="flex flex-col sm:flex-row gap-gutter-sm">
                  <button
                    id="proceed-payment-btn"
                    type="button"
                    (click)="proceedToPayment()"
                    class="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity shadow-sm"
                    >
                    <span>{{ checkout.total() === 0 ? 'Continuar a Cortesía ($0.00 MXN)' : 'Proceder al Pago Seguro' }}</span>
                    <i class="fa-solid fa-arrow-right text-sm" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    (click)="cancelOrder()"
                    class="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error font-label text-label-sm font-semibold hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 transition-colors"
                    >
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    <span>Cancelar reserva</span>
                  </button>
                </div>
              </section>
            </div>
            <!-- Right Column: Sticky Order Summary -->
            <aside class="lg:col-span-5 lg:sticky lg:top-24 flex flex-col gap-gutter-md">
              <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-lg shadow-sm">
                <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  Resumen de tu Orden
                </h2>
                <!-- Event Snapshot -->
                <div class="flex items-center gap-3.5">
                  @if (cart.flyerUrl) {
                    <img
                      [src]="cart.flyerUrl"
                      [alt]="cart.eventName"
                      class="w-20 h-20 rounded-md object-cover shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
                      />
                  }
                  @if (!cart.flyerUrl) {
                    <div
                      class="w-20 h-20 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
                      >
                      <i class="fa-solid fa-ticket text-2xl" aria-hidden="true"></i>
                    </div>
                  }
                  <div class="flex flex-col gap-1 min-w-0">
                    <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                      {{ cart.eventName }}
                    </h3>
                    @if (cart.eventDate) {
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ formatEventDate(cart.eventDate) }}
                      </p>
                    }
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {{ cart.venueName || 'Recinto confirmado' }}
                    </p>
                  </div>
                </div>
                <!-- Line Items -->
                <div class="bg-light-surface dark:bg-dark-surface-container-low rounded-lg p-4 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2.5">
                  @for (item of cart.items; track item) {
                    <div
                      class="flex items-start justify-between gap-2"
                      >
                      <div class="flex flex-col">
                        <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                          {{ item.quantity }} × {{ item.name }}
                        </span>
                        @if (item.sku) {
                          <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            SKU: {{ item.sku }}
                          </span>
                        }
                      </div>
                      <span class="font-mono text-mono-md font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
                        {{ formatCurrency(item.price * item.quantity) }}
                      </span>
                    </div>
                  }
                  <!-- Discount Row -->
                  @if (checkout.discount() > 0) {
                    <div
                      id="discount-row"
                      class="flex items-center justify-between gap-2 text-light-primary dark:text-dark-primary font-medium pt-1"
                      >
                      <span class="font-body text-body-sm">
                        Cupón {{ checkout.appliedCoupon()?.code }}
                      </span>
                      <span class="font-mono text-mono-md font-semibold tabular-nums">
                        -{{ formatCurrency(checkout.discount()) }}
                      </span>
                    </div>
                  }
                  <!-- Service Fee -->
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Cargo por servicio
                    </span>
                    <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                      $0.00 MXN
                    </span>
                  </div>
                  <!-- Total Row -->
                  <div class="pt-2.5 mt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
                    <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Total
                    </span>
                    <span id="order-total" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums text-lg">
                      {{ formatCurrency(checkout.total()) }}
                    </span>
                  </div>
                </div>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                  Al continuar aceptas los términos de BoletoCoqueto y la política de reembolsos del organizador.
                </p>
              </div>
            </aside>
          </div>
        }
      }
    
    </div>
    `,
})
export class CartSummaryComponent implements OnInit {
  readonly checkout = inject(CheckoutService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  buyerName = '';
  buyerEmail = '';
  readonly buyerError = signal<string | null>(null);

  couponInput = '';
  readonly isCheckingCoupon = signal(false);
  readonly couponFeedback = signal<string | null>(null);
  readonly couponIsSuccess = signal(false);

  readonly hasActiveCart = computed(() => {
    const c = this.checkout.cart();
    return Boolean(c && c.items && c.items.length > 0);
  });

  ngOnInit(): void {
    this.checkout.loadCart();
    this.checkout.loadGuestInfo();

    const u = this.auth.user();
    if (u) {
      this.buyerName = (u.user_metadata?.['full_name'] as string) || '';
      this.buyerEmail = u.email || '';
    } else {
      this.buyerName = this.checkout.guestName();
      this.buyerEmail = this.checkout.guestEmail();
    }
  }

  formatCurrency(amount: number): string {
    return `$${amount.toFixed(2)} MXN`;
  }

  formatEventDate(isoDate: string): string {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return (
      d.toLocaleDateString('es-MX', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' hrs'
    );
  }

  async applyCoupon(): Promise<void> {
    const code = (this.couponInput || '').trim().toUpperCase();
    if (!code) return;

    this.isCheckingCoupon.set(true);
    this.couponFeedback.set(null);

    try {
      const res = await this.checkout.applyCoupon(code);
      if (res.valid) {
        this.couponIsSuccess.set(true);
        this.couponFeedback.set(`Cupón ${res.code || code} aplicado.`);
        this.couponInput = '';
        this.toast.success(`¡Cupón ${res.code || code} aplicado exitosamente!`);
      } else {
        this.couponIsSuccess.set(false);
        this.couponFeedback.set(res.message || 'Cupón inválido o expirado.');
      }
    } catch {
      this.couponIsSuccess.set(false);
      this.couponFeedback.set('Error de conexión al validar el cupón.');
    } finally {
      this.isCheckingCoupon.set(false);
    }
  }

  removeCoupon(): void {
    this.checkout.removeCoupon();
    this.couponFeedback.set(null);
    this.couponIsSuccess.set(false);
  }

  proceedToPayment(): void {
    this.buyerError.set(null);

    if (!this.auth.user()) {
      if (!this.buyerName.trim()) {
        this.buyerError.set('Por favor ingresa tu nombre completo.');
        return;
      }
      const email = this.buyerEmail.trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        this.buyerError.set('Por favor ingresa un correo electrónico válido para enviar tus boletos.');
        return;
      }
      this.checkout.setGuestInfo(email, this.buyerName.trim());
    }

    this.router.navigate(['/checkout/payment']);
  }

  async cancelOrder(): Promise<void> {
    await this.checkout.cancelCheckout();
    this.toast.info('Reserva cancelada', 'Los boletos se han liberado.');
    this.router.navigate(['/search']);
  }

  async onTimerExpired(): Promise<void> {
    this.toast.error(
      'Reserva Expirada',
      'Tu tiempo de reserva ha concluido. Los boletos se liberaron para otros usuarios.'
    );
    await this.checkout.cancelCheckout();
    this.router.navigate(['/search'], { queryParams: { expired: '1' } });
  }
}
