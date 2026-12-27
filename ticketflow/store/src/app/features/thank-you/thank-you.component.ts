import { Component, OnInit, OnDestroy, inject, ElementRef, viewChild } from '@angular/core';

import { RouterModule, ActivatedRoute } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import { ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-thank-you',
  standalone: true,
  imports: [RouterModule],
  template: `
    <div class="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-gutter-xl relative">
      <!-- Canvas Confetti Overlay -->
      <canvas
        #confettiCanvas
        class="fixed inset-0 pointer-events-none z-50 w-full h-full"
      ></canvas>
    
      <!-- Success Header Card -->
      <div class="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-8 sm:p-10 shadow-sm text-center flex flex-col items-center gap-gutter-lg relative overflow-hidden">
        <div class="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-light-primary via-light-secondary to-light-tertiary"></div>
    
        <!-- Animated Check Badge -->
        <div class="relative w-24 h-24 mx-auto flex items-center justify-center">
          <div class="absolute inset-0 rounded-full bg-light-tertiary/25 animate-ping"></div>
          <div class="relative w-full h-full rounded-xl bg-light-tertiary text-light-on-tertiary flex items-center justify-center text-5xl shadow-sm transform hover:scale-105 transition-transform duration-300">
            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
          </div>
        </div>
    
        <div class="space-y-3">
          <span class="font-label text-label-sm uppercase tracking-wider text-light-on-tertiary-container bg-light-tertiary-container dark:text-dark-on-tertiary-container dark:bg-dark-tertiary-container px-4 py-1.5 rounded-full inline-flex items-center gap-1.5">
            <i class="fa-solid fa-sparkles" aria-hidden="true"></i>
            ¡Compra Confirmada Exitosamente!
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            ¡Gracias por tu compra!
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl mx-auto">
            Tus entradas oficiales han sido emitidas con código QR antifraude y enviadas a tu correo electrónico.
          </p>
        </div>
    
        <!-- Order Summary Box -->
        @if (orderTotal > 0) {
          <div class="w-full max-w-md mx-auto p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between text-left">
            <div>
              <span class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant block">Monto Total Pagado</span>
              <div class="font-mono text-mono-md text-lg font-bold tabular-nums text-light-primary dark:text-dark-primary">\${{ orderTotal.toFixed(2) }} {{ orderCurrency }}</div>
            </div>
            <div class="text-right">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary flex items-center justify-end gap-1 font-semibold">
                <i class="fa-solid fa-shield-check" aria-hidden="true"></i> Pago Verificado
              </span>
              <div class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">PayPal Instantáneo</div>
            </div>
          </div>
        }
    
        <!-- Quick actions buttons -->
        <div class="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm pt-2 w-full sm:w-auto">
          @if (guestOrderId && guestToken) {
            <a
              [routerLink]="['/ticket', guestOrderId]"
              [queryParams]="{ token: guestToken }"
              class="w-full sm:w-auto"
              >
              <button
                type="button"
                class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
                >
                <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
                <span>Ver Mi Pase Digital y Código QR</span>
              </button>
            </a>
          } @else {
            @if (auth.isAuthenticated()) {
              <a routerLink="/my-tickets" class="w-full sm:w-auto">
                <button
                  type="button"
                  class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
                  >
                  <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
                  <span>Ver Mis Boletos y Código QR</span>
                </button>
              </a>
            }
          }
    
          <a routerLink="/search" class="w-full sm:w-auto">
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg transition-colors flex items-center justify-center gap-2"
              >
              <i class="fa-solid fa-compass" aria-hidden="true"></i>
              <span>Explorar Más Conciertos</span>
            </button>
          </a>
        </div>
      </div>
    
      <!-- Features Grid -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <div class="p-6 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col gap-3 shadow-sm">
          <div class="w-11 h-11 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center text-lg">
            <i class="fa-solid fa-mobile-screen-button" aria-hidden="true"></i>
          </div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Acceso 100% Digital</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Muestra el código QR desde tu celular en la entrada del evento. No requiere impresión en papel.
          </p>
        </div>
    
        <div class="p-6 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col gap-3 shadow-sm">
          <div class="w-11 h-11 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg">
            <i class="fa-solid fa-envelope-circle-check" aria-hidden="true"></i>
          </div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Respaldo por Correo</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Hemos enviado tu boleto digital con código QR y enlace directo a tu correo electrónico.
          </p>
        </div>
    
        <div class="p-6 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col gap-3 shadow-sm">
          <div class="w-11 h-11 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center text-lg">
            <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
          </div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Protección Garantizada</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Garantía antifraude con firma criptográfica de acceso y derecho a reembolso en caso de cancelación.
          </p>
        </div>
      </div>
    </div>
    `,
})
export class ThankYouComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly metaPixel = inject(MetaPixelService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly confettiCanvas = viewChild<ElementRef<HTMLCanvasElement>>('confettiCanvas');

  orderTotal = 0;
  orderCurrency = 'MXN';
  guestOrderId: string | null = null;
  guestToken: string | null = null;
  private animationFrameId?: number;
  private confettiTimerId?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.orderTotal = parseFloat(this.route.snapshot.queryParamMap.get('total') ?? '0');
    this.orderCurrency = this.route.snapshot.queryParamMap.get('currency') ?? 'MXN';
    this.guestOrderId = this.route.snapshot.queryParamMap.get('orderId');
    this.guestToken = this.route.snapshot.queryParamMap.get('token');

    // S-05: Unload Meta Pixel on capability-token confirmation routes and strip
    // `token` from the browser URL bar so third-party scripts/history cannot read it.
    // Purchase conversion is already tracked via trackPurchaseOnce in PaymentComponent.
    this.metaPixel.unload();
    if (this.guestToken && typeof window !== 'undefined' && window.history?.replaceState) {
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }

    this.toast.success('¡Compra completada con éxito!', 'Tus entradas han sido emitidas y enviadas a tu correo.');

    // Launch Confetti Cannon
    this.confettiTimerId = setTimeout(() => this.launchConfetti(), 100);
  }

  ngOnDestroy(): void {
    if (this.confettiTimerId !== undefined) {
      clearTimeout(this.confettiTimerId);
      this.confettiTimerId = undefined;
    }
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
  }

  private launchConfetti(): void {
    const canvas = this.confettiCanvas()?.nativeElement;
    if (!canvas || typeof window === 'undefined') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#4e0a0b', '#e38792', '#14281d', '#355834', '#f2eee8'];
    const particles: Array<{
      x: number;
      y: number;
      size: number;
      color: string;
      vx: number;
      vy: number;
      rotation: number;
      vRot: number;
      opacity: number;
    }> = [];

    // Create 90 confetti pieces
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 200,
        y: canvas.height * 0.4,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 1) * 14 - 3,
        rotation: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 10,
        opacity: 1,
      });
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35; // gravity
        p.vx *= 0.98;
        p.rotation += p.vRot;
        if (p.y > canvas.height * 0.6) {
          p.opacity -= 0.02;
        }

        if (p.opacity > 0 && p.y < canvas.height) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.opacity);
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        }
      });

      if (alive) {
        this.animationFrameId = requestAnimationFrame(animate);
      }
    };

    animate();
  }
}
