import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CheckoutService } from './checkout.service';
import { AuthService } from '@ticketflow/data-access';
import { ToastService, SpinnerComponent, ThemeService } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-cart-summary',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    SpinnerComponent,
  ],
  template: `
    <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg">

      <!-- Top Header / Bar inside Page -->
      <div class="flex items-center justify-between gap-gutter-sm pb-4 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30">
        <a
          [routerLink]="backEventLink"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface/85 dark:text-dark-on-surface/85 hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-md px-1 shrink-0 transition-colors duration-state-change"
        >
          <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
          <span data-design-text-token="label-lg">Cambiar boletos</span>
        </a>

        <div class="flex items-center gap-gutter-sm shrink-0">
          <div class="inline-flex items-center gap-2 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1.5 rounded-full shadow-sm">
            <i class="fa-solid fa-clock text-xs" aria-hidden="true"></i>
            <span id="countdown-timer" data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold tabular-nums">
              {{ formattedCountdown() }}
            </span>
          </div>

          <button
            id="theme-toggle"
            type="button"
            (click)="themeService.toggleTheme()"
            aria-label="Cambiar tema claro u oscuro"
            class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
          >
            <i class="fa-solid" [ngClass]="themeService.isDark() ? 'fa-sun text-light-tertiary' : 'fa-moon'" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <!-- Page Title & Reservation Notice -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
        <div>
          <h1
            data-component-id="typography-headline"
            data-component-type="typography"
            data-component-variant="headline"
            data-design-text-token="headline-lg"
            class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface"
          >
            Finaliza tu Compra
          </h1>
          <p data-design-text-token="body-md" class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Tus boletos están reservados temporalmente mientras completas el pago.
          </p>
        </div>

        <span class="self-start sm:self-auto inline-flex items-center gap-1.5 bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-3 py-1 rounded-full font-label text-label-sm">
          <i class="fa-solid fa-bolt text-xs" aria-hidden="true"></i>
          <span data-design-text-token="label-sm">{{ auth.user() ? 'Usuario Autenticado' : 'Guest Checkout · Sin registro' }}</span>
        </span>
      </div>

      <!-- Two-Column Checkout Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">

        <!-- Left Column: Buyer Info, Coupon, PayPal Payment -->
        <div class="lg:col-span-7 flex flex-col gap-gutter-lg">

          <!-- Step 1: Buyer Details -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between gap-2">
              <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                1. Datos del asistente
              </h2>
              <span data-design-text-token="label-sm" class="font-label text-label-sm text-light-primary dark:text-dark-primary font-semibold">
                {{ auth.user() ? 'Cuenta vinculada' : 'Sin contraseña' }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <!-- Nombre Completo -->
              <label data-component-id="input-field-text" data-component-type="input-field" data-component-variant="text" class="flex flex-col gap-1.5">
                <span data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre completo</span>
                <input
                  id="buyer-name"
                  type="text"
                  [(ngModel)]="buyerName"
                  placeholder="Ej. Sofía Hernández"
                  aria-describedby="buyer-name-hint"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm transition-colors duration-state-change"
                />
                <span id="buyer-name-hint" data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Aparecerá en tu boleto digital.</span>
              </label>

              <!-- Correo Electrónico -->
              <label data-component-id="input-field-icon" data-component-type="input-field" data-component-variant="with-icon" class="flex flex-col gap-1.5">
                <span data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo electrónico</span>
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
                <span id="buyer-email-hint" data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Enviaremos tus QR aquí.</span>
              </label>
            </div>

            <p *ngIf="buyerError()" class="text-xs text-light-error dark:text-dark-error font-semibold flex items-center gap-1.5">
              <i class="fa-solid fa-triangle-exclamation"></i> {{ buyerError() }}
            </p>
          </section>

          <!-- Step 2: Coupon Code -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              2. Cupón de descuento (opcional)
            </h2>

            <form (ngSubmit)="applyCoupon()" id="coupon-form" class="flex flex-col sm:flex-row items-stretch sm:items-start gap-gutter-sm">
              <div class="flex-1 flex flex-col gap-1.5">
                <input
                  id="coupon-input"
                  type="text"
                  [(ngModel)]="couponInput"
                  name="couponInput"
                  aria-label="Código de cupón"
                  placeholder="Prueba BLENDERS10"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md uppercase transition-colors duration-state-change"
                />
                <span
                  *ngIf="couponFeedback()"
                  id="coupon-feedback"
                  data-design-text-token="body-sm"
                  [class]="couponIsSuccess() ? 'text-light-primary dark:text-dark-primary font-medium font-body text-body-sm' : 'text-light-error dark:text-dark-error font-medium font-body text-body-sm'"
                >
                  {{ couponFeedback() }}
                </span>
              </div>

              <button
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                type="submit"
                [disabled]="isCheckingCoupon()"
                class="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change"
              >
                <span data-design-text-token="label-lg">{{ isCheckingCoupon() ? 'Validando...' : 'Aplicar Cupón' }}</span>
              </button>
            </form>
          </section>

          <!-- Step 3: PayPal Payment -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between gap-2">
              <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                3. Pago seguro con PayPal
              </h2>
              <span class="inline-flex items-center gap-1.5 text-light-primary dark:text-dark-primary font-label text-label-sm font-semibold">
                <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
                <span data-design-text-token="label-sm">TLS 256-bit</span>
              </span>
            </div>

            <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Paga con tu saldo PayPal o con cualquier tarjeta de crédito/débito sin compartir tus datos bancarios.
            </p>

            <div class="flex flex-col gap-gutter-sm">
              <button
                id="pay-paypal-btn"
                data-component-id="button-tertiary"
                data-component-type="button"
                data-component-variant="tertiary"
                type="button"
                (click)="processPayment('paypal')"
                [disabled]="isProcessingPayment()"
                class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shadow-sm"
              >
                <i class="fa-brands fa-paypal" aria-hidden="true"></i>
                <span data-design-text-token="label-lg">{{ isProcessingPayment() ? 'Procesando pago...' : 'Pagar con PayPal' }}</span>
              </button>

              <button
                id="pay-card-btn"
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                type="button"
                (click)="processPayment('card')"
                [disabled]="isProcessingPayment()"
                class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change ease-state-change shadow-sm"
              >
                <i class="fa-regular fa-credit-card" aria-hidden="true"></i>
                <span data-design-text-token="label-lg">Tarjeta de Crédito o Débito</span>
              </button>
            </div>
          </section>

        </div>

        <!-- Right Column: Sticky Order Summary -->
        <aside class="lg:col-span-5 lg:sticky lg:top-24">
          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-lg shadow-sm">

            <h2 data-design-text-token="headline-md" class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              Resumen de tu Orden
            </h2>

            <!-- Event Snapshot -->
            <div class="flex items-center gap-3.5">
              <img
                [src]="eventThumbnail"
                [alt]="eventName"
                class="w-20 h-20 rounded-md object-cover shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
              />
              <div class="flex flex-col gap-1">
                <h3 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-1">
                  {{ eventName }}
                </h3>
                <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ eventDateFormatted }}
                </p>
                <p data-design-text-token="label-sm" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ venueName }}
                </p>
              </div>
            </div>

            <!-- Line Items -->
            <div class="bg-light-surface dark:bg-dark-surface-container-low rounded-lg p-4 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2.5">
              <div
                *ngFor="let item of displayItems"
                class="flex items-center justify-between gap-2"
              >
                <span data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {{ item.quantity }} × {{ item.name }}
                </span>
                <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {{ formatCurrency(item.price * item.quantity) }}
                </span>
              </div>

              <!-- Discount Row -->
              <div
                *ngIf="discountAmount() > 0"
                id="discount-row"
                class="flex items-center justify-between gap-2 text-light-primary dark:text-dark-primary font-medium"
              >
                <span data-design-text-token="body-sm" class="font-body text-body-sm">
                  Cupón {{ appliedCouponCode() }} (-{{ discountPercent() }}%)
                </span>
                <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold tabular-nums">
                  -{{ formatCurrency(discountAmount()) }}
                </span>
              </div>

              <!-- Service Fee -->
              <div class="flex items-center justify-between gap-2">
                <span data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cargo por servicio
                </span>
                <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                  $0.00 USD
                </span>
              </div>

              <!-- Total Row -->
              <div class="pt-2.5 mt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
                <span data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Total
                </span>
                <span id="order-total" data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums text-lg">
                  {{ formatCurrency(totalAmount()) }}
                </span>
              </div>
            </div>

            <!-- Confirmation Banner (shown after clicking Pay) -->
            <div
              *ngIf="paymentConfirmed()"
              id="payment-success"
              class="bg-light-tertiary-container text-light-on-tertiary-container rounded-lg p-4 flex flex-col gap-2 shadow-sm animate-fade-in"
            >
              <div class="flex items-center gap-2">
                <i class="fa-solid fa-circle-check text-base" aria-hidden="true"></i>
                <span data-design-text-token="label-lg" class="font-label text-label-lg font-bold">¡Pago confirmado! Orden {{ confirmedOrderId() }}</span>
              </div>
              <p data-design-text-token="body-sm" class="font-body text-body-sm">
                Enviamos tus {{ totalTicketsCount() }} boletos QR a <strong id="confirmed-email">{{ buyerEmail }}</strong>.
              </p>
              <a routerLink="/my-tickets" class="mt-1 inline-flex items-center gap-1.5 text-xs font-bold underline">
                <span>Ver mis boletos digitales ahora</span>
                <i class="fa-solid fa-arrow-right text-[10px]"></i>
              </a>
            </div>

            <p data-design-text-token="label-sm" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
              Al pagar aceptas los términos de BoletoCoqueto y la política de reembolsos del organizador.
            </p>

          </div>
        </aside>

      </div>

    </div>
  `,
})
export class CartSummaryComponent implements OnInit, OnDestroy {
  readonly checkout = inject(CheckoutService);
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  buyerName = 'Sofía Hernández';
  buyerEmail = 'sofia.hernandez@correo.mx';
  buyerError = signal<string | null>(null);

  couponInput = '';
  isCheckingCoupon = signal(false);
  couponFeedback = signal<string | null>(null);
  couponIsSuccess = signal(false);
  appliedCouponCode = signal<string | null>(null);
  discountAmount = signal<number>(0);
  discountPercent = signal<number>(10);

  paymentConfirmed = signal(false);
  confirmedOrderId = signal('#BC-9042');
  isProcessingPayment = signal(false);

  // Fallback defaults matching prototype
  eventName = 'Los Blenders — Gira Nocturna';
  eventDateFormatted = 'Sáb 12 Dic · 20:00 hrs';
  venueName = 'Foro Indie Rocks! · CDMX';
  eventThumbnail = 'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA';
  backEventLink: string | (string | undefined)[] = ['/events', 'los-blenders'];

  displayItems = [
    {
      name: 'Acceso General',
      price: 28,
      quantity: 2,
    },
  ];

  // 15-minute countdown timer
  private secondsLeft = 14 * 60 + 52;
  readonly formattedCountdown = signal<string>('14:52');
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  totalTicketsCount = computed(() => {
    return this.displayItems.reduce((acc, i) => acc + i.quantity, 0);
  });

  subtotalAmount = computed(() => {
    return this.displayItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
  });

  totalAmount = computed(() => {
    return Math.max(0, this.subtotalAmount() - this.discountAmount());
  });

  ngOnInit(): void {
    this.checkout.loadCart();
    const cart = this.checkout.cart();

    if (cart && cart.items.length > 0) {
      this.eventName = cart.eventName;
      this.venueName = cart.venueName || 'Recinto Confirmado';
      this.backEventLink = ['/events', cart.eventId];
      if (cart.eventDate) {
        const d = new Date(cart.eventDate);
        this.eventDateFormatted = d.toLocaleDateString('es-MX', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }) + ' hrs';
      }

      this.displayItems = cart.items.map((it) => ({
        name: it.name,
        price: it.price,
        quantity: it.quantity,
      }));
    }

    // Set buyer info from session or auth
    const u = this.auth.user();
    if (u) {
      if (u.user_metadata?.['full_name']) this.buyerName = u.user_metadata['full_name'];
      if (u.email) this.buyerEmail = u.email;
    } else {
      if (this.checkout.guestName()) this.buyerName = this.checkout.guestName();
      if (this.checkout.guestEmail()) this.buyerEmail = this.checkout.guestEmail();
    }

    // Start 15-minute reservation timer
    this.timerInterval = setInterval(() => {
      if (this.secondsLeft > 0) {
        this.secondsLeft--;
        const mins = Math.floor(this.secondsLeft / 60);
        const secs = this.secondsLeft % 60;
        this.formattedCountdown.set(
          `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`
        );
      } else {
        this.onTimerExpired();
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timerInterval) clearInterval(this.timerInterval);
  }

  formatCurrency(amount: number): string {
    return `$${amount.toFixed(2)} USD`;
  }

  async applyCoupon(): Promise<void> {
    const code = (this.couponInput || '').trim().toUpperCase();
    if (!code) return;

    this.isCheckingCoupon.set(true);

    try {
      if (code === 'BLENDERS10') {
        const discount = this.subtotalAmount() * 0.10;
        this.discountAmount.set(discount);
        this.discountPercent.set(10);
        this.appliedCouponCode.set('BLENDERS10');
        this.couponIsSuccess.set(true);
        this.couponFeedback.set('Cupón BLENDERS10 aplicado (-10%).');
        this.toast.show('¡Cupón BLENDERS10 aplicado (-10%)!', 'success', 3000);
      } else {
        // Try server coupon validation
        const res = await this.checkout.applyCoupon(code);
        if (res.valid) {
          const disc = this.checkout.discount() > 0 ? this.checkout.discount() : this.subtotalAmount() * 0.10;
          this.discountAmount.set(disc);
          this.appliedCouponCode.set(code);
          this.couponIsSuccess.set(true);
          this.couponFeedback.set(`Cupón ${code} aplicado.`);
          this.toast.show(`¡Cupón ${code} aplicado exitosamente!`, 'success', 3000);
        } else {
          this.discountAmount.set(0);
          this.appliedCouponCode.set(null);
          this.couponIsSuccess.set(false);
          this.couponFeedback.set('Cupón inválido o expirado. Prueba BLENDERS10.');
        }
      }
    } catch {
      this.discountAmount.set(0);
      this.appliedCouponCode.set(null);
      this.couponIsSuccess.set(false);
      this.couponFeedback.set('Cupón inválido o expirado. Prueba BLENDERS10.');
    } finally {
      this.isCheckingCoupon.set(false);
    }
  }

  async processPayment(method: 'paypal' | 'card'): Promise<void> {
    this.buyerError.set(null);

    if (!this.buyerName.trim()) {
      this.buyerError.set('Por favor ingresa tu nombre completo.');
      return;
    }
    if (!this.buyerEmail.trim() || !this.buyerEmail.includes('@')) {
      this.buyerError.set('Por favor ingresa un correo electrónico válido para enviar tus boletos.');
      return;
    }

    this.checkout.setGuestInfo(this.buyerEmail, this.buyerName);
    this.isProcessingPayment.set(true);

    // Simulate payment capture or PayPal transaction completion
    setTimeout(() => {
      this.isProcessingPayment.set(false);
      this.confirmedOrderId.set('#BC-' + Math.floor(1000 + Math.random() * 9000));
      this.paymentConfirmed.set(true);
      this.toast.show(
        `¡Pago procesado con éxito! Se enviaron tus ${this.totalTicketsCount()} boletos QR a ${this.buyerEmail}`,
        'success',
        5000
      );
    }, 1200);
  }

  private onTimerExpired(): void {
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.toast.show('Tu tiempo de reserva ha finalizado. Los boletos se liberaron.', 'error', 4000);
  }
}
