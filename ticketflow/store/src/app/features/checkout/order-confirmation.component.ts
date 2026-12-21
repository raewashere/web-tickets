import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SupabaseService, AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-order-confirmation',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    DatePipe,
    DecimalPipe
],
  template: `
    <div class="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-gutter-lg">
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" color="primary" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando confirmación de tu compra...</p>
        </div>
      }
    
      <!-- Main Confirmation View -->
      @if (!isLoading() && order()) {
        <div class="flex flex-col gap-gutter-lg animate-fade-in">
          <!-- Success Hero Header -->
          <div class="text-center flex flex-col items-center gap-3">
            <div class="inline-flex w-20 h-20 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container items-center justify-center text-4xl shadow-sm mb-1">
              <i class="fa-solid fa-check" aria-hidden="true"></i>
            </div>
            <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              ¡Compra Confirmada con Éxito!
            </h1>
            <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md mx-auto">
              Hemos emitido tus entradas oficiales. Puedes consultarlas y acceder a tus códigos QR en cualquier momento desde tu cuenta.
            </p>
            <!-- Order ID Pill -->
            <div class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
              <span>Orden:</span>
              <span class="text-light-primary dark:text-dark-primary font-bold">#{{ order()!.id.substring(0, 8).toUpperCase() }}</span>
            </div>
          </div>
          <!-- Order Details Card -->
          <div class="p-6 sm:p-8 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container shadow-sm flex flex-col gap-gutter-lg">
            <!-- Event Info -->
            <div class="space-y-1 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary block">Detalles del Espectáculo</span>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ order()!.events?.name }}</h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <i class="fa-regular fa-calendar mr-1 text-light-primary dark:text-dark-primary" aria-hidden="true"></i> {{ order()!.events?.event_date | date:'fullDate' }} · {{ order()!.events?.event_date | date:'HH:mm' }} hrs
              </p>
            </div>
            <!-- Items Table -->
            <div class="space-y-3">
              <h3 class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos Emitidos</h3>
              <div class="rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-4 divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40">
                @for (item of order()!.order_items; track item) {
                  <div
                    class="py-3 flex items-center justify-between gap-4"
                    >
                    <div>
                      <span class="font-body text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface">{{ item.ticket_types?.name || 'Boleto' }}</span>
                      <span class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1.5">({{ item.quantity }}x)</span>
                    </div>
                    <div class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">
                      \${{ (item.total || (item.unit_price * item.quantity)) | number:'1.2-2' }} MXN
                    </div>
                  </div>
                }
              </div>
            </div>
            <!-- Financial Summary -->
            <div class="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 space-y-2">
              <div class="flex items-center justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Subtotal:</span>
                <span class="font-mono text-mono-md tabular-nums font-semibold">\${{ order()!.subtotal | number:'1.2-2' }} MXN</span>
              </div>
              @if (order()!.discount_amount > 0) {
                <div class="flex items-center justify-between font-body text-body-sm text-light-primary dark:text-dark-primary font-semibold">
                  <span>Descuento Aplicado:</span>
                  <span class="font-mono text-mono-md tabular-nums">-\${{ order()!.discount_amount | number:'1.2-2' }} MXN</span>
                </div>
              }
              <div class="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
                <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Total Pagado:</span>
                <span class="font-mono text-mono-md text-lg font-bold tabular-nums text-light-primary dark:text-dark-primary">
                  \${{ order()!.total | number:'1.2-2' }} MXN
                </span>
              </div>
            </div>
          </div>
          <!-- Post-Purchase Calendar & Invite Actions -->
          @if (order()!.events?.id) {
            <section
              class="p-5 sm:p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-gutter-md"
              >
              <div class="flex flex-col gap-1">
                <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                  Prepara tu asistencia
                </span>
                <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Guarda la fecha e invita a tus amigos
                </h3>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Agrega el evento a tu calendario o comparte la cartelera oficial por WhatsApp (tu código QR siempre permanece privado).
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-sm">
                @if (googleCalendarUrl()) {
                  <a
                    [href]="googleCalendarUrl()!"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-lg hover:opacity-90 transition-opacity"
                    >
                    <i class="fa-regular fa-calendar-plus text-sm" aria-hidden="true"></i>
                    <span>Agregar a Google Calendar</span>
                  </a>
                }
                @if (order()!.events?.event_date) {
                  <button
                    type="button"
                    (click)="downloadIcs()"
                    class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors"
                    >
                    <i class="fa-solid fa-download text-sm" aria-hidden="true"></i>
                    <span>Descargar .ics</span>
                  </button>
                }
                @if (whatsappInviteUrl()) {
                  <a
                    [href]="whatsappInviteUrl()!"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-lg hover:opacity-90 transition-opacity"
                    >
                    <i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i>
                    <span>Invitar amigos por WhatsApp</span>
                  </a>
                }
              </div>
            </section>
          }
          <!-- Action CTAs -->
          <div class="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm pt-2">
            @if (auth.user()) {
              <a
                [routerLink]="['/my-tickets', order()!.id]"
                class="w-full sm:w-auto"
                >
                <button
                  type="button"
                  class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
                  >
                  <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
                  <span>Ver Pase Digital (QR & PDF)</span>
                </button>
              </a>
            }
            @if (!auth.user() && order()?.access_token) {
              <a
                [routerLink]="['/ticket', order()!.id]"
                [queryParams]="{ token: order()!.access_token }"
                class="w-full sm:w-auto"
                >
                <button
                  type="button"
                  class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
                  >
                  <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
                  <span>Ver Pase Digital de Invitado</span>
                </button>
              </a>
            }
            @if (auth.user()) {
              <a routerLink="/my-tickets" class="w-full sm:w-auto">
                <button
                  type="button"
                  class="w-full sm:w-auto px-6 py-3 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg transition-colors flex items-center justify-center gap-2"
                  >
                  <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                  <span>Todos Mis Boletos</span>
                </button>
              </a>
            }
            <a routerLink="/search" class="w-full sm:w-auto">
              <button
                type="button"
                class="w-full sm:w-auto px-6 py-3 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-lg transition-colors flex items-center justify-center gap-2"
                >
                Explorar Más Shows
              </button>
            </a>
          </div>
        </div>
      }
    </div>
    `,
})
export class OrderConfirmationComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly supabase = inject(SupabaseService).client;
  private readonly platformId = inject(PLATFORM_ID);
  readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly order = signal<(OrderWithRelations & { access_token?: string }) | null>(null);

  readonly googleCalendarUrl = computed<string | null>(() => {
    const ev = this.order()?.events;
    if (!ev?.id || !ev.event_date) return null;
    const start = new Date(ev.event_date);
    if (isNaN(start.getTime())) return null;
    const durationMs = (ev.duration_minutes || 120) * 60 * 1000;
    const end = new Date(start.getTime() + durationMs);
    const location = ev.venues?.name || ev.address || 'Recinto confirmado';
    const eventUrl = `https://boletocoqueto.com/events/${ev.id}`;
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: ev.name || 'Evento BoletoCoqueto',
      dates: `${this.formatCalendarDateUtc(start)}/${this.formatCalendarDateUtc(end)}`,
      details: `Boletos oficiales en BoletoCoqueto. Más información del evento: ${eventUrl}`,
      location,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  });

  readonly whatsappInviteUrl = computed<string | null>(() => {
    const ev = this.order()?.events;
    if (!ev?.id) return null;
    const title = ev.name || 'este evento';
    const shareUrl = `https://boletocoqueto.com/events/${ev.id}?utm_source=post_purchase&utm_medium=whatsapp`;
    const message = `¡Ya tengo mis boletos para ${title} en BoletoCoqueto! Consigue los tuyos aquí: ${shareUrl}`;
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  });

  async ngOnInit(): Promise<void> {
    const orderId = this.route.snapshot.paramMap.get('orderId');
    if (orderId) {
      await this.loadOrder(orderId);
    }
  }

  downloadIcs(): void {
    const ev = this.order()?.events;
    if (!ev?.id || !ev.event_date || !isPlatformBrowser(this.platformId)) return;

    const start = new Date(ev.event_date);
    if (isNaN(start.getTime())) return;
    const durationMs = (ev.duration_minutes || 120) * 60 * 1000;
    const end = new Date(start.getTime() + durationMs);
    const title = ev.name || 'Evento BoletoCoqueto';
    const location = ev.venues?.name || ev.address || 'Recinto confirmado';
    const eventUrl = `https://boletocoqueto.com/events/${ev.id}`;
    const nowStamp = this.formatCalendarDateUtc(new Date());

    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//BoletoCoqueto//Store//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${ev.id}@boletocoqueto.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${this.formatCalendarDateUtc(start)}`,
      `DTEND:${this.formatCalendarDateUtc(end)}`,
      `SUMMARY:${this.escapeIcsText(title)}`,
      `LOCATION:${this.escapeIcsText(location)}`,
      `DESCRIPTION:${this.escapeIcsText(`Boletos oficiales en BoletoCoqueto. Más información: ${eventUrl}`)}`,
      `URL:${eventUrl}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ];

    const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `boletocoqueto-${ev.id.substring(0, 8)}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }

  private formatCalendarDateUtc(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }

  private escapeIcsText(text: string): string {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  private async loadOrder(id: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('orders')
        .select('*, events(*, venues(*), artists(id, name, photo_url)), order_items(*, ticket_types(*)), coupons(*)')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Error fetching confirmed order:', error);
      } else {
        this.order.set(data as OrderWithRelations & { access_token?: string });
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
