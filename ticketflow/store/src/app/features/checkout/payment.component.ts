import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { CheckoutService } from './checkout.service';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import { CountdownTimerComponent } from '../../shared/ui/countdown-timer.component';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';
import {
  AuthService,
  SupabaseService,
  TimeoutError,
  ValidationError,
  getCircuitBreaker,
  resilientFetch,
  safeParseJson,
  httpResponseToAppError,
  reportError,
  toUserMessage,
} from '@ticketflow/data-access';

declare global {
  interface Window {
    paypal?: PayPalNamespace;
  }
}

interface PayPalNamespace {
  Buttons: (opts: PayPalButtonsOptions) => { render: (container: string) => Promise<void> };
}

interface PayPalButtonsOptions {
  style?: {
    layout?: 'vertical' | 'horizontal';
    color?:  'gold' | 'blue' | 'silver' | 'white' | 'black';
    shape?:  'rect' | 'pill';
    label?:  'paypal' | 'checkout' | 'buynow' | 'pay';
  };
  createOrder: () => Promise<string>;
  onApprove:   (data: { orderID: string }) => Promise<void>;
  onError:     (err: unknown) => void;
  onCancel:    () => void;
}

@Component({
  selector: 'store-payment',
  standalone: true,
  imports: [
    RouterModule,
    CountdownTimerComponent,
    SpinnerComponent,
    DatePipe,
    DecimalPipe
],
  template: `
    <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg">
    
      <!-- Steps Indicator -->
      <div class="flex items-center justify-center gap-3 sm:gap-6 font-label text-label-sm">
        <a routerLink="/checkout" class="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors">
          <span class="w-6 h-6 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-bold flex items-center justify-center text-xs">
            <i class="fa-solid fa-check text-[10px]" aria-hidden="true"></i>
          </span>
          <span>Revisión y Datos</span>
        </a>
        <div class="w-8 sm:w-12 h-0.5 bg-light-primary dark:bg-dark-primary"></div>
        <div class="flex items-center gap-2 text-light-primary dark:text-dark-primary font-bold">
          <span class="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center text-xs">2</span>
          <span>Pago Seguro</span>
        </div>
        <div class="w-8 sm:w-12 h-0.5 bg-light-outline-variant dark:bg-dark-outline-variant"></div>
        <div class="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="w-6 h-6 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-xs">3</span>
          <span>Boletos Emitidos</span>
        </div>
      </div>
    
      <!-- Empty Cart Fallback -->
      @if (!checkout.cart()) {
        <div
          class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-4"
          >
          <i class="fa-solid fa-triangle-exclamation text-4xl text-light-tertiary" aria-hidden="true"></i>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No se encontró una orden activa en el carrito.
          </p>
          <a
            routerLink="/search"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shadow-sm"
            >
            Ir a la Cartelera
          </a>
        </div>
      }
    
      @if (checkout.cart(); as cart) {
        <!-- Top Bar -->
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-4 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40">
          <a
            routerLink="/checkout"
            class="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface/85 dark:text-dark-on-surface/85 hover:text-light-primary dark:hover:text-dark-primary transition-colors"
            >
            <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
            <span>Volver al resumen</span>
          </a>
          <store-countdown-timer [expiryTime]="checkout.expiryTime()"
            (timerExpired)="onTimerExpired()"
           />
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <!-- Left: Payment Gateway -->
          <div class="lg:col-span-7 flex flex-col gap-gutter-lg">
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 sm:p-8 flex flex-col gap-gutter-md shadow-sm">
              <div class="flex items-center justify-between gap-2 pb-4 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                <div>
                  <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Método de Pago
                  </h1>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Completa tu compra para emitir tus códigos QR al instante.
                  </p>
                </div>
                <span class="inline-flex items-center gap-1.5 text-light-primary dark:text-dark-primary font-label text-label-sm font-semibold shrink-0">
                  <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
                  <span>TLS 256-bit</span>
                </span>
              </div>
              <!-- Error alert -->
              @if (errorMessage()) {
                <div
                  class="p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-sm flex items-center gap-2.5"
                  >
                  <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
                  <span>{{ errorMessage() }}</span>
                </div>
              }
              <!-- Processing overlay -->
              @if (isProcessing()) {
                <div
                  class="flex flex-col items-center justify-center py-10 gap-4"
                  >
                  <tf-spinner size="lg" color="primary" />
                  <p class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    {{ processingMessage() }}
                  </p>
                </div>
              }
              <!-- 1. Zero-cost courtesy flow -->
              @if (checkout.total() === 0 && !isProcessing()) {
                <div
                  class="p-6 rounded-xl bg-light-secondary-container/50 dark:bg-dark-secondary-container/40 border border-light-secondary/40 dark:border-dark-secondary/40 text-center flex flex-col items-center gap-3"
                  >
                  <div class="w-12 h-12 rounded-full bg-light-tertiary text-light-on-tertiary flex items-center justify-center text-xl">
                    <i class="fa-solid fa-gift" aria-hidden="true"></i>
                  </div>
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Cortesía 100% Bonificada
                  </h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                    Tu orden tiene un costo de <strong>$0.00 MXN</strong> gracias al cupón o cortesía aplicado. No requieres ingresar métodos de pago.
                  </p>
                  <button
                    type="button"
                    class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm mt-2"
                    [disabled]="isProcessing()"
                    (click)="processCourtesyOrder()"
                    >
                    Canjear y Obtener Mis Boletos Gratis
                  </button>
                </div>
              }
              <!-- 2. PayPal Smart Buttons (renders when total > 0) -->
              @if (checkout.total() > 0 && !isProcessing()) {
                <div class="flex flex-col gap-4">
                  <div class="p-5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low flex flex-col gap-4">
                    <div class="flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3">
                        <i class="fa-brands fa-paypal text-2xl text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                        <div>
                          <span class="font-title text-body-md font-bold text-light-on-surface dark:text-dark-on-surface block">
                            PayPal Express Checkout
                          </span>
                          <span class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Paga con tarjeta de débito/crédito (Visa, Mastercard, AMEX) o tu cuenta PayPal, sin necesidad de registrarte
                          </span>
                        </div>
                      </div>
                      <span class="font-label text-label-sm font-semibold text-light-on-primary-container dark:text-dark-on-primary-container bg-light-primary-container dark:bg-dark-primary-container px-2.5 py-1 rounded-full">
                        Seguro
                      </span>
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Total a pagar:
                      <strong class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary">
                        \${{ checkout.total() | number:'1.2-2' }} MXN
                      </strong>
                    </p>
                    <!-- PayPal SDK renders its buttons here -->
                    <div id="paypal-button-container" class="min-h-[55px]">
                      @if (paypalLoading()) {
                        <div class="flex items-center justify-center py-4 gap-2">
                          <tf-spinner size="sm" color="primary" />
                          <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Cargando botones de pago...
                          </span>
                        </div>
                      }
                      @if (!paypalLoading() && paypalError()) {
                        <div
                          class="p-3.5 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-xs text-center"
                          >
                          <i class="fa-solid fa-triangle-exclamation mr-1" aria-hidden="true"></i>
                          {{ paypalError() }}
                          <button type="button" (click)="retryPayPal()" class="ml-2 underline font-bold">
                            Reintentar
                          </button>
                        </div>
                      }
                    </div>
                  </div>
                </div>
              }
              <!-- Cancel Button -->
              <div class="pt-2 text-center">
                <button
                  type="button"
                  (click)="cancelCheckout()"
                  [disabled]="isProcessing()"
                  class="font-label text-label-sm font-bold text-light-error dark:text-dark-error hover:underline disabled:opacity-40"
                  >
                  Cancelar reserva y regresar a la cartelera
                </button>
              </div>
            </section>
          </div>
          <!-- Right: Order Summary & QR Notice -->
          <aside class="lg:col-span-5 lg:sticky lg:top-24 flex flex-col gap-gutter-md">
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-sm">
              <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                Resumen de Compra
              </h2>
              <div class="flex flex-col gap-1">
                <p class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {{ cart.eventName }}
                </p>
                @if (cart.venueName) {
                  <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ cart.venueName }}
                  </p>
                }
                @if (cart.eventDate) {
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ cart.eventDate | date:'mediumDate' }}
                  </p>
                }
              </div>
              <div class="bg-light-surface dark:bg-dark-surface-container-low rounded-lg p-4 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2">
                @for (item of cart.items; track item) {
                  <div class="flex items-center justify-between gap-2 text-sm">
                    <span class="font-body text-light-on-surface dark:text-dark-on-surface">
                      {{ item.quantity }} × {{ item.name }}
                    </span>
                    <span class="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      \${{ (item.price * item.quantity) | number:'1.2-2' }} MXN
                    </span>
                  </div>
                }
                <div class="pt-2 mt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-1 text-sm">
                  <div class="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>Subtotal</span>
                    <span class="font-mono tabular-nums">\${{ checkout.subtotal() | number:'1.2-2' }} MXN</span>
                  </div>
                  @if (checkout.discount() > 0) {
                    <div class="flex justify-between text-light-primary dark:text-dark-primary font-semibold">
                      <span>Descuento ({{ checkout.appliedCoupon()?.code }})</span>
                      <span class="font-mono tabular-nums">-\${{ checkout.discount() | number:'1.2-2' }} MXN</span>
                    </div>
                  }
                </div>
                <div class="pt-2.5 mt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
                  <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Total</span>
                  <span class="font-mono text-lg font-bold text-light-primary dark:text-dark-primary tabular-nums">
                    \${{ checkout.total() | number:'1.2-2' }} MXN
                  </span>
                </div>
              </div>
              <!-- Delivery Email Recap -->
              <div class="flex items-center gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface dark:bg-dark-surface-container-low rounded-lg px-3.5 py-2.5 border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                <i class="fa-regular fa-envelope text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true"></i>
                <span class="truncate">
                  Envío a: <strong class="text-light-on-surface dark:text-dark-on-surface">{{ recipientEmail() }}</strong>
                </span>
              </div>
            </div>
            <!-- QR Preview Card -->
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex items-center gap-4">
              <div class="w-12 h-12 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                <i class="fa-solid fa-qrcode text-xl" aria-hidden="true"></i>
              </div>
              <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Tus códigos QR oficiales se emitirán automáticamente al confirmar el pago y estarán disponibles en <strong>Mis Boletos</strong> y tu correo.
              </p>
            </div>
          </aside>
        </div>
      }
    </div>
    `,
})
export class PaymentComponent implements OnInit, OnDestroy {
  readonly checkout         = inject(CheckoutService);
  private  readonly auth    = inject(AuthService);
  private  readonly router  = inject(Router);
  private  readonly platformId = inject(PLATFORM_ID);
  private  readonly supabaseService = inject(SupabaseService);
  private  readonly supabase        = this.supabaseService.client;
  private  readonly toast      = inject(ToastService);
  private  readonly metaPixel  = inject(MetaPixelService);

  readonly isProcessing     = signal(false);
  readonly processingMessage = signal('Procesando pago...');
  readonly errorMessage     = signal<string | null>(null);
  readonly paypalLoading    = signal(true);
  readonly paypalError      = signal<string | null>(null);

  private paypalClientId = '';

  recipientEmail(): string {
    return this.auth.user()?.email || this.checkout.guestEmail() || '';
  }

  ngOnInit(): void {
    const c = this.checkout.loadCart();
    this.checkout.loadGuestInfo();

    if (!c || c.items.length === 0) {
      this.router.navigate(['/search']);
      return;
    }

    if (!this.auth.user() && !this.checkout.guestEmail().trim()) {
      this.router.navigate(['/checkout']);
      return;
    }

    if (isPlatformBrowser(this.platformId) && c.artistMetaPixelId) {
      this.metaPixel.load(c.artistMetaPixelId);
    }

    if (isPlatformBrowser(this.platformId) && this.checkout.total() > 0) {
      this.initPayPal();
    } else {
      this.paypalLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      const existing = document.getElementById('paypal-sdk-script');
      existing?.remove();
    }
    this.metaPixel.unload();
  }

  private async initPayPal(): Promise<void> {
    const sdkBreaker = getCircuitBreaker('paypal-sdk', {
      failureThreshold: 3,
      cooldownMs: 30_000,
    });

    this.paypalLoading.set(true);
    this.paypalError.set(null);

    const cartCtx = this.checkout.cart();

    try {
      sdkBreaker.beforeRequest();

      const { data: setting, error: settingErr } = await this.supabase
        .from('platform_settings')
        .select('value')
        .eq('key', 'paypal_client_id')
        .maybeSingle();

      if (settingErr) {
        reportError(settingErr, {
          operation: 'payment.initPayPal.loadSetting',
          eventId: cartCtx?.eventId ?? null,
        });
      }

      this.paypalClientId = (setting?.value as string | undefined)
        ?? (window as unknown as Record<string, string>)['PAYPAL_CLIENT_ID']
        ?? '';

      if (!this.paypalClientId) {
        this.paypalError.set('Pasarela de pago no configurada. Contacta a soporte.');
        this.paypalLoading.set(false);
        return;
      }

      await this.loadPayPalScript(this.paypalClientId);

      if (!window.paypal) {
        throw new Error('PayPal SDK failed to load.');
      }

      await window.paypal.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'pay' },

        createOrder: async (): Promise<string> => {
          const c = this.checkout.cart();
          if (!c) throw new ValidationError('Carrito vacío.');

          const session = await this.supabase.auth.getSession();
          const token   = session.data.session?.access_token;
          const gEmail  = this.checkout.guestEmail();
          const gName   = this.checkout.guestName();

          if (!token && (!gEmail || !gEmail.trim())) {
            throw new ValidationError('Correo electrónico de invitado requerido.');
          }

          const anonKey =
            this.supabaseService.anonKey ??
            (this.supabase as unknown as { supabaseKey?: string }).supabaseKey ??
            '';
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (anonKey) {
            headers['apikey'] = anonKey;
          }
          const bearer = token || anonKey;
          if (bearer) {
            headers['Authorization'] = `Bearer ${bearer}`;
          }

          const supabaseUrl =
            this.supabaseService.url ??
            (this.supabase as unknown as { supabaseUrl?: string }).supabaseUrl ??
            'https://kevgwhiosnyemaftbjqs.supabase.co';

          const res = await resilientFetch(
            `${supabaseUrl}/functions/v1/create-paypal-order`,
            {
              method: 'POST',
              headers,
              body: JSON.stringify({
                eventId: c.eventId,
                eventName: c.eventName,
                amountMXN: this.checkout.total(),
                sessionId: c.sessionId,
                couponId: this.checkout.appliedCoupon()?.id ?? null,
                guestEmail: token ? null : gEmail.trim(),
                guestName: token ? null : (gName.trim() || gEmail.trim()),
              }),
            },
            {
              service: 'edge:create-paypal-order',
              operation: 'payment.createPayPalOrder',
              timeoutMs: 18_000,
              maxRetries: 2,
              retryable: true,
              context: { eventId: c.eventId, sessionId: c.sessionId },
            },
          );

          const data = await safeParseJson<{
            paypalOrderId?: string;
            error?: string;
            code?: string;
            requestId?: string;
          }>(res);
          if (!res.ok || !data?.paypalOrderId) {
            throw httpResponseToAppError(
              res.status,
              data,
              'Error al crear la orden de PayPal.',
              { eventId: c.eventId, sessionId: c.sessionId, service: 'edge:create-paypal-order' },
            );
          }

          return data.paypalOrderId;
        },

        onApprove: async (data: { orderID: string }): Promise<void> => {
          this.isProcessing.set(true);
          this.processingMessage.set('Confirmando pago con PayPal...');
          this.errorMessage.set(null);

          const cartSnapshot = this.checkout.cart();
          const totalBeforeClear = this.checkout.total();
          const itemCount =
            cartSnapshot?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

          try {
            const result = await this.checkout.finalizeOrder(data.orderID, false);
            if (cartSnapshot && result.order?.id) {
              this.metaPixel.trackPurchaseOnce(result.order.id, {
                value: totalBeforeClear,
                currency: 'MXN',
                content_name: cartSnapshot.eventName,
                content_ids: [cartSnapshot.eventId],
                content_type: 'product',
                num_items: itemCount,
              });
            }
            if (result.order?.access_token) {
              this.router.navigate(['/ticket', result.order.id], {
                queryParams: { token: result.order.access_token },
              });
            } else {
              this.router.navigate(['/checkout/confirmation', result.order.id]);
            }
          } catch (err: unknown) {
            const classified = reportError(err, {
              operation: 'payment.onApprove',
              eventId: cartSnapshot?.eventId ?? null,
              sessionId: cartSnapshot?.sessionId ?? null,
              paypalOrderId: data.orderID,
            });
            this.errorMessage.set(
              toUserMessage(classified, 'Error al procesar la orden. Intenta de nuevo.'),
            );
            this.isProcessing.set(false);
          }
        },

        onError: (err: unknown): void => {
          reportError(err, {
            operation: 'payment.paypalButtonError',
            eventId: this.checkout.cart()?.eventId ?? null,
            sessionId: this.checkout.cart()?.sessionId ?? null,
          });
          this.paypalError.set('Error en la pasarela de PayPal. Intenta de nuevo.');
        },

        onCancel: (): void => {
          this.errorMessage.set('Pago cancelado. Puedes intentarlo de nuevo cuando gustes.');
        },
      }).render('#paypal-button-container');

      sdkBreaker.recordSuccess();
      this.paypalLoading.set(false);
    } catch (err) {
      sdkBreaker.recordFailure();
      const classified = reportError(err, {
        operation: 'payment.initPayPal',
        eventId: cartCtx?.eventId ?? null,
        sessionId: cartCtx?.sessionId ?? null,
      });
      this.paypalError.set(
        toUserMessage(classified, 'No se pudo inicializar PayPal. Por favor recarga la página.'),
      );
      this.paypalLoading.set(false);
    }
  }

  private loadPayPalScript(clientId: string): Promise<void> {
    const SCRIPT_TIMEOUT_MS = 15_000;
    return new Promise((resolve, reject) => {
      document.getElementById('paypal-sdk-script')?.remove();

      const script  = document.createElement('script');
      script.id     = 'paypal-sdk-script';
      script.src    = `https://www.paypal.com/sdk/js?client-id=${clientId}&currency=MXN&intent=capture&locale=es_MX`;

      let settled = false;
      const cleanup = (removeNode: boolean) => {
        clearTimeout(timer);
        script.onload = null;
        script.onerror = null;
        if (removeNode) script.remove();
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reject(new TimeoutError('paypal-sdk-script', SCRIPT_TIMEOUT_MS));
      }, SCRIPT_TIMEOUT_MS);

      script.onload = () => {
        if (settled) return;
        settled = true;
        cleanup(false);
        resolve();
      };
      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reject(new Error('Failed to load PayPal SDK script.'));
      };
      document.head.appendChild(script);
    });
  }

  retryPayPal(): void {
    if (isPlatformBrowser(this.platformId)) {
      const container = document.getElementById('paypal-button-container');
      if (container) container.innerHTML = '';
      this.initPayPal();
    }
  }

  async processCourtesyOrder(): Promise<void> {
    this.isProcessing.set(true);
    this.processingMessage.set('Generando boletos de cortesía...');
    this.errorMessage.set(null);

    const cartSnapshot = this.checkout.cart();
    const totalBeforeClear = this.checkout.total();
    const itemCount =
      cartSnapshot?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

    try {
      const result = await this.checkout.finalizeOrder('', true);
      if (cartSnapshot && result.order?.id) {
        this.metaPixel.trackPurchaseOnce(result.order.id, {
          value: totalBeforeClear,
          currency: 'MXN',
          content_name: cartSnapshot.eventName,
          content_ids: [cartSnapshot.eventId],
          content_type: 'product',
          num_items: itemCount,
        });
      }
      if (result.order?.access_token) {
        this.router.navigate(['/ticket', result.order.id], {
          queryParams: { token: result.order.access_token },
        });
      } else {
        this.router.navigate(['/checkout/confirmation', result.order.id]);
      }
    } catch (err: unknown) {
      const classified = reportError(err, {
        operation: 'payment.processCourtesyOrder',
        eventId: cartSnapshot?.eventId ?? null,
        sessionId: cartSnapshot?.sessionId ?? null,
      });
      this.errorMessage.set(
        toUserMessage(classified, 'Error al procesar la cortesía. Intenta de nuevo.'),
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  async cancelCheckout(): Promise<void> {
    this.isProcessing.set(true);
    this.processingMessage.set('Liberando reservas...');
    await this.checkout.cancelCheckout();
    this.router.navigate(['/search']);
  }

  async onTimerExpired(): Promise<void> {
    this.toast.error(
      'Reserva Expirada',
      'Tu tiempo de reserva ha concluido. Los boletos se liberaron para otros usuarios.'
    );
    await this.checkout.cancelCheckout();
    this.router.navigate(['/search'], {
      queryParams: { expired: '1' },
    });
  }
}
