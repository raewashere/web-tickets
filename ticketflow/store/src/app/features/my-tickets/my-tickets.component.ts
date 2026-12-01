import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MyTicketsService } from './my-tickets.service';
import { WaitlistService } from '../../core/services/waitlist.service';
import { AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations, RefundRequest, CustomerWaitlistSummary } from '@ticketflow/models';
import { generateQrDataUrl } from '../../shared/utils/qr.utils';
import { SpinnerComponent } from '@ticketflow/shared-ui';

interface DisplayPass {
  id: string;
  orderId: string;
  orderNumber: string;
  eventTitle: string;
  eventFlyer: string;
  eventDate: string;
  venueName: string;
  attendeeName: string;
  tierName: string;
  ticketIndex: number;
  totalTickets: number;
  qrPayload: string;
  qrCodeId: string;
  priceFormatted: string;
  publicToken: string;
  canRefund: boolean;
  isPast?: boolean;
}

@Component({
  selector: 'store-my-tickets',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    SpinnerComponent,
  ],
  template: `
    <main id="mis-boletos" class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6 sm:gap-8">

      <!-- Page Header & Filter Tabs -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 class="font-headline text-2xl sm:text-3xl lg:text-4xl font-bold text-light-on-surface dark:text-dark-on-surface tracking-tight">
            Mis Boletos
          </h1>
          <p class="font-body text-sm sm:text-base text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Presenta tu código QR en la puerta del recinto para validar tu acceso.
          </p>
        </div>

        <div class="flex items-center gap-2" role="tablist" aria-label="Estado de boletos">
          <button
            type="button"
            role="tab"
            (click)="activeTab.set('upcoming')"
            [attr.aria-selected]="activeTab() === 'upcoming'"
            [class]="activeTab() === 'upcoming'
              ? 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm transition-colors'
              : 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors'"
          >
            Próximos ({{ upcomingOrders().length }})
          </button>
          <button
            type="button"
            role="tab"
            (click)="activeTab.set('past')"
            [attr.aria-selected]="activeTab() === 'past'"
            [class]="activeTab() === 'past'
              ? 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm transition-colors'
              : 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors'"
          >
            Pasados ({{ pastOrders().length }})
          </button>
        </div>
      </div>

      <!-- Feedback Toast Banner -->
      <div
        *ngIf="feedbackMessage()"
        class="p-4 rounded-xl flex items-center justify-between transition-all"
        [ngClass]="feedbackType() === 'success' ? 'bg-light-tertiary-container/80 text-light-on-tertiary-container border border-light-tertiary' : 'bg-light-error-container text-light-on-error-container border border-light-error'"
      >
        <div class="flex items-center gap-3 text-sm font-semibold">
          <i class="fa-solid" [ngClass]="feedbackType() === 'success' ? 'fa-circle-check text-base' : 'fa-triangle-exclamation text-base'"></i>
          <span>{{ feedbackMessage() }}</span>
        </div>
        <button
          type="button"
          (click)="feedbackMessage.set(null)"
          class="text-xs font-bold underline opacity-80 hover:opacity-100"
        >
          Cerrar
        </button>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-20 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg"></tf-spinner>
        <p class="text-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando tus boletos...</p>
      </div>

      <!-- UPCOMING TICKETS PANEL -->
      <section
        *ngIf="!isLoading() && activeTab() === 'upcoming'"
        class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <!-- Left Column: Active QR Pass Spotlight -->
        <div class="lg:col-span-5" *ngIf="activePass() as pass">
          <article class="bg-light-inverse-surface text-light-inverse-on-surface rounded-2xl overflow-hidden shadow-xl border border-light-outline-variant/20 sticky top-24">
            <!-- Event Hero Banner -->
            <div class="relative h-40 overflow-hidden">
              <img
                [src]="pass.eventFlyer"
                [alt]="pass.eventTitle"
                class="w-full h-full object-cover opacity-60"
              />
              <div class="absolute inset-0 bg-light-inverse-surface/55"></div>
              <div class="absolute inset-x-5 bottom-4 flex items-end justify-between gap-2">
                <div>
                  <span class="inline-flex items-center gap-1.5 bg-light-tertiary text-light-on-tertiary px-2.5 py-0.5 rounded-full font-label text-xs font-bold mb-1.5 shadow-sm">
                    <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                    <span>Válido</span>
                  </span>
                  <h2 class="font-title text-xl font-bold text-light-inverse-on-surface line-clamp-1">
                    {{ pass.eventTitle }}
                  </h2>
                </div>
              </div>
            </div>

            <div class="p-6 flex flex-col items-center gap-6">
              <!-- Ticket Switcher for Multi-Ticket Order -->
              <div class="w-full flex items-center justify-between gap-2 bg-light-inverse-on-surface/10 rounded-xl px-3 py-2">
                <button
                  type="button"
                  (click)="prevPass()"
                  aria-label="Boleto anterior"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-light-inverse-on-surface hover:bg-light-inverse-on-surface/15 transition-colors"
                >
                  <i class="fa-solid fa-chevron-left text-xs" aria-hidden="true"></i>
                </button>
                <span class="font-label text-sm font-bold text-light-inverse-on-surface tabular-nums">
                  Boleto {{ pass.ticketIndex }} de {{ pass.totalTickets }} · {{ pass.tierName }}
                </span>
                <button
                  type="button"
                  (click)="nextPass()"
                  aria-label="Siguiente boleto"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-light-inverse-on-surface hover:bg-light-inverse-on-surface/15 transition-colors"
                >
                  <i class="fa-solid fa-chevron-right text-xs" aria-hidden="true"></i>
                </button>
              </div>

              <!-- High-Contrast QR Code Surface -->
              <div class="bg-white p-4 rounded-xl shadow-md flex flex-col items-center gap-2">
                <ng-container *ngIf="passQrUrl(); else defaultQrSvg">
                  <img
                    [src]="passQrUrl()"
                    [alt]="'Código QR ' + pass.qrCodeId"
                    class="w-44 h-44 object-contain rounded"
                  />
                </ng-container>
                <ng-template #defaultQrSvg>
                  <svg width="176" height="176" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg" role="img" class="text-brand-aubergine">
                    <rect width="21" height="21" fill="#FFFFFF"></rect>
                    <rect x="0" y="0" width="7" height="7" fill="currentColor"></rect>
                    <rect x="1" y="1" width="5" height="5" fill="#FFFFFF"></rect>
                    <rect x="2" y="2" width="3" height="3" fill="currentColor"></rect>
                    <rect x="14" y="0" width="7" height="7" fill="currentColor"></rect>
                    <rect x="15" y="1" width="5" height="5" fill="#FFFFFF"></rect>
                    <rect x="16" y="2" width="3" height="3" fill="currentColor"></rect>
                    <rect x="0" y="14" width="7" height="7" fill="currentColor"></rect>
                    <rect x="1" y="15" width="5" height="5" fill="#FFFFFF"></rect>
                    <rect x="2" y="16" width="3" height="3" fill="currentColor"></rect>
                    <rect x="8" y="0" width="1" height="1" fill="currentColor"></rect>
                    <rect x="10" y="0" width="2" height="1" fill="currentColor"></rect>
                    <rect x="8" y="2" width="2" height="1" fill="currentColor"></rect>
                    <rect x="11" y="2" width="1" height="2" fill="currentColor"></rect>
                    <rect x="8" y="4" width="1" height="2" fill="currentColor"></rect>
                    <rect x="10" y="5" width="2" height="1" fill="currentColor"></rect>
                    <rect x="0" y="8" width="2" height="1" fill="currentColor"></rect>
                    <rect x="3" y="8" width="2" height="1" fill="currentColor"></rect>
                    <rect x="6" y="8" width="3" height="1" fill="currentColor"></rect>
                    <rect x="10" y="8" width="2" height="2" fill="currentColor"></rect>
                    <rect x="14" y="8" width="2" height="1" fill="currentColor"></rect>
                    <rect x="17" y="8" width="3" height="1" fill="currentColor"></rect>
                    <rect x="1" y="10" width="2" height="2" fill="currentColor"></rect>
                    <rect x="4" y="10" width="1" height="2" fill="currentColor"></rect>
                    <rect x="7" y="10" width="2" height="1" fill="currentColor"></rect>
                    <rect x="13" y="10" width="2" height="2" fill="currentColor"></rect>
                    <rect x="16" y="10" width="1" height="3" fill="currentColor"></rect>
                    <rect x="19" y="10" width="2" height="1" fill="currentColor"></rect>
                    <rect x="0" y="12" width="1" height="1" fill="currentColor"></rect>
                    <rect x="3" y="12" width="3" height="1" fill="currentColor"></rect>
                    <rect x="8" y="12" width="2" height="2" fill="currentColor"></rect>
                    <rect x="11" y="12" width="1" height="2" fill="currentColor"></rect>
                    <rect x="14" y="13" width="2" height="1" fill="currentColor"></rect>
                    <rect x="18" y="13" width="3" height="1" fill="currentColor"></rect>
                    <rect x="8" y="15" width="2" height="1" fill="currentColor"></rect>
                    <rect x="11" y="15" width="2" height="2" fill="currentColor"></rect>
                    <rect x="14" y="15" width="1" height="3" fill="currentColor"></rect>
                    <rect x="16" y="15" width="2" height="1" fill="currentColor"></rect>
                    <rect x="19" y="15" width="2" height="2" fill="currentColor"></rect>
                    <rect x="8" y="17" width="1" height="2" fill="currentColor"></rect>
                    <rect x="10" y="18" width="3" height="1" fill="currentColor"></rect>
                    <rect x="16" y="18" width="2" height="2" fill="currentColor"></rect>
                    <rect x="19" y="19" width="2" height="2" fill="currentColor"></rect>
                    <rect x="9" y="20" width="2" height="1" fill="currentColor"></rect>
                    <rect x="13" y="20" width="2" height="1" fill="currentColor"></rect>
                  </svg>
                </ng-template>
                <span class="font-mono text-sm font-semibold text-brand-aubergine tabular-nums tracking-wider">
                  {{ pass.qrCodeId }}
                </span>
              </div>

              <!-- Pass Metadata -->
              <div class="w-full grid grid-cols-2 gap-4 pt-3 border-t border-light-inverse-on-surface/15">
                <div>
                  <span class="font-label text-xs text-light-inverse-on-surface/70">Fecha</span>
                  <p class="font-label text-sm font-bold text-light-inverse-on-surface">{{ pass.eventDate }}</p>
                </div>
                <div>
                  <span class="font-label text-xs text-light-inverse-on-surface/70">Recinto</span>
                  <p class="font-label text-sm font-bold text-light-inverse-on-surface">{{ pass.venueName }}</p>
                </div>
                <div>
                  <span class="font-label text-xs text-light-inverse-on-surface/70">Asistente</span>
                  <p class="font-label text-sm font-bold text-light-inverse-on-surface">{{ pass.attendeeName }}</p>
                </div>
                <div>
                  <span class="font-label text-xs text-light-inverse-on-surface/70">Orden</span>
                  <p class="font-mono text-sm font-bold text-light-tertiary tabular-nums">{{ pass.orderNumber }}</p>
                </div>
              </div>

              <!-- Public Token Link & Refund Action -->
              <div class="w-full flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  (click)="copyPublicLink(pass)"
                  class="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-light-tertiary text-light-on-tertiary font-label text-sm font-bold hover:opacity-90 transition-opacity shadow-sm"
                >
                  <i class="fa-solid fa-share-nodes text-xs" aria-hidden="true"></i>
                  <span>{{ copyFeedback() ? '¡Enlace Copiado!' : 'Enlace Público' }}</span>
                </button>

                <button
                  *ngIf="pass.canRefund"
                  type="button"
                  (click)="toggleRefundPanel(pass.orderId)"
                  class="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-sm font-semibold hover:bg-light-inverse-on-surface/10 transition-colors"
                >
                  <span>Solicitar Reembolso</span>
                </button>
              </div>
            </div>
          </article>
        </div>

        <!-- Right Column: Purchase History & Refund Drawer -->
        <div class="lg:col-span-7 flex flex-col gap-6">
          <div class="flex items-center justify-between">
            <h2 class="font-title text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              Historial de Órdenes
            </h2>
            <span class="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ upcomingOrders().length }} órdenes vigentes
            </span>
          </div>

          <!-- Order Cards List -->
          <div class="flex flex-col gap-4">
            <article
              *ngFor="let ord of upcomingOrders(); let i = index"
              class="bg-light-surface-container dark:bg-dark-surface-container rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all"
              [ngClass]="activePass()?.orderId === ord.id ? 'border-2 border-light-primary dark:border-dark-primary shadow-sm' : 'border border-light-outline-variant/50 dark:border-dark-outline-variant/40 hover:border-light-primary/40'"
            >
              <div class="flex items-center gap-4">
                <img
                  [src]="ord.eventFlyer"
                  [alt]="ord.eventTitle"
                  class="w-20 h-20 rounded-xl object-cover shrink-0 shadow-sm"
                />
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-mono text-sm font-bold text-light-primary dark:text-dark-primary tabular-nums">
                      {{ ord.orderNumber }}
                    </span>
                    <span class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-xs font-semibold">
                      <span>{{ ord.statusLabel }}</span>
                    </span>
                  </div>
                  <h3 class="font-title text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                    {{ ord.eventTitle }}
                  </h3>
                  <p class="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ ord.ticketCount }} × {{ ord.tierName }} · {{ ord.eventDate }} · {{ ord.venueName }}
                  </p>
                </div>
              </div>

              <div class="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 shrink-0">
                <span class="font-mono text-sm sm:text-base font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {{ ord.totalAmountFormatted }}
                </span>
                <button
                  type="button"
                  (click)="selectOrder(ord)"
                  class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all"
                  [ngClass]="activePass()?.orderId === ord.id
                    ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40'
                    : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90'"
                >
                  {{ activePass()?.orderId === ord.id ? 'Mostrando QR' : 'Ver QR' }}
                </button>
              </div>
            </article>
          </div>

          <!-- Inline Refund Request Panel (toggled by Solicitar Reembolso) -->
          <div
            *ngIf="refundOrderId()"
            class="bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 flex flex-col gap-4 animate-in fade-in duration-200"
          >
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-title text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                Solicitar Reembolso — {{ activePass()?.orderNumber }}
              </h3>
              <button
                type="button"
                (click)="refundOrderId.set(null)"
                aria-label="Cerrar formulario de reembolso"
                class="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-variant transition-colors"
              >
                <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <div class="flex flex-col gap-3">
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Motivo de la solicitud
                </span>
                <textarea
                  rows="3"
                  [(ngModel)]="refundReason"
                  placeholder="Cuéntanos brevemente por qué solicitas el reembolso..."
                  class="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-sm"
                ></textarea>
              </label>

              <p *ngIf="refundError()" class="text-xs font-bold text-light-error dark:text-dark-error">
                {{ refundError() }}
              </p>

              <div class="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  (click)="refundOrderId.set(null)"
                  [disabled]="isSubmittingRefund()"
                  class="px-4 py-2 rounded-xl border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-variant transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  (click)="submitRefund()"
                  [disabled]="isSubmittingRefund()"
                  class="px-5 py-2 rounded-xl bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-sm font-bold hover:opacity-90 transition-opacity flex items-center gap-2"
                >
                  <tf-spinner *ngIf="isSubmittingRefund()" size="sm" color="white"></tf-spinner>
                  <span>{{ isSubmittingRefund() ? 'Enviando...' : 'Enviar Solicitud' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- PAST TICKETS PANEL -->
      <section
        *ngIf="!isLoading() && activeTab() === 'past'"
        class="flex flex-col gap-4"
      >
        <div class="flex items-center justify-between mb-2">
          <h2 class="font-title text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Historial Pasado
          </h2>
          <span class="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {{ pastOrders().length }} eventos completados
          </span>
        </div>

        <article
          *ngFor="let ord of pastOrders()"
          class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/50 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div class="flex items-center gap-4">
            <img
              [src]="ord.eventFlyer"
              [alt]="ord.eventTitle"
              class="w-20 h-20 rounded-xl object-cover shrink-0 grayscale opacity-80"
            />
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {{ ord.orderNumber }}
                </span>
                <span class="inline-flex items-center bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant px-2.5 py-0.5 rounded-full font-label text-xs font-semibold">
                  <span>Usado en puerta</span>
                </span>
              </div>
              <h3 class="font-title text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                {{ ord.eventTitle }}
              </h3>
              <p class="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {{ ord.ticketCount }} × {{ ord.tierName }} · {{ ord.eventDate }} · {{ ord.venueName }}
              </p>
            </div>
          </div>

          <span class="font-mono text-sm sm:text-base font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {{ ord.totalAmountFormatted }}
          </span>
        </article>
      </section>

    </main>
  `,
})
export class MyTicketsComponent implements OnInit {
  private readonly myTicketsService = inject(MyTicketsService);
  private readonly waitlistService = inject(WaitlistService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly auth = inject(AuthService);

  readonly activeTab = signal<'upcoming' | 'past'>('upcoming');
  readonly isLoading = signal(false);
  readonly rawOrders = signal<OrderWithRelations[]>([]);

  // Multi-pass index for the currently spotlighted order
  readonly currentPassIndex = signal(0);
  readonly passQrUrl = signal<string | null>(null);
  readonly copyFeedback = signal(false);

  // Refund panel state
  readonly refundOrderId = signal<string | null>(null);
  readonly isSubmittingRefund = signal(false);
  readonly refundError = signal<string | null>(null);
  refundReason = '';

  // Toast feedback
  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  // Currently selected order ID for QR spotlight
  readonly selectedOrderId = signal<string>('sample-1');

  // Mapped Upcoming Orders
  readonly upcomingOrders = computed(() => {
    const raw = this.rawOrders().filter((o) => {
      const isPast = o.events?.event_date ? new Date(o.events.event_date).getTime() < Date.now() : false;
      return !isPast && o.status !== 'cancelled';
    });

    if (raw.length > 0) {
      return raw.map((o) => {
        const item = o.order_items?.[0];
        const tierName = item?.ticket_types?.name || 'Acceso General';
        const qty = o.order_items?.reduce((sum, it) => sum + (it.quantity || 1), 0) || 1;
        const eventDateStr = o.events?.event_date
          ? new Date(o.events.event_date).toLocaleDateString('es-MX', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Sáb 12 Dic · 20:00';

        return {
          id: o.id,
          orderNumber: `#BC-${o.id.substring(0, 4).toUpperCase()}`,
          eventTitle: o.events?.name || 'Los Blenders — Gira Nocturna',
          eventFlyer: o.events?.flyer_url || 'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA',
          eventDate: eventDateStr,
          venueName: o.events?.venues?.name || 'Foro Indie Rocks!',
          attendeeName: o.guest_name || this.auth.user()?.user_metadata?.['full_name'] || 'Sofía Hernández',
          tierName: tierName,
          ticketCount: qty,
          totalAmountFormatted: `$${Number(o.total || 56).toFixed(2)} USD`,
          statusLabel: o.status === 'confirmed' ? 'Confirmada' : o.status,
          publicToken: o.access_token || o.id,
          canRefund: this.checkCanRefund(o),
        };
      });
    }

    // Curated prototype upcoming orders
    return [
      {
        id: 'sample-1',
        orderNumber: '#BC-9042',
        eventTitle: 'Los Blenders — Gira Nocturna',
        eventFlyer: 'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA',
        eventDate: 'Sáb 12 Dic · 20:00',
        venueName: 'Foro Indie Rocks!',
        attendeeName: 'Sofía Hernández',
        tierName: 'Acceso General',
        ticketCount: 2,
        totalAmountFormatted: '$56.00 USD',
        statusLabel: 'Confirmada',
        publicToken: 'sample-token-9042',
        canRefund: true,
      },
      {
        id: 'sample-2',
        orderNumber: '#BC-8815',
        eventTitle: 'Sesión de Jazz & Vinilos',
        eventFlyer: 'https://lh3.googleusercontent.com/aida/ALJJyrB0z41oojHYuwnbwxGp-pl5HXOVETYRhlggT1AJVSYHJUex2OvW_5GqAYY3IMpLfy_0TesiV3XW-ajEwjT0hvrHerEZj_NGp1Lv4QyjsUIHDEDPsKazrnZAuv-E6r61S2qa5GRtoMeImtooNMtBfmM-5P0clmdwWVlHwwqFE1ElZybhq8siu3lbak3XmSvuU_YhU95uKUJYXRZBuzwFMQa0pyNRd2YicBPc70vcYKHy4eKQd4glVqR7P1A',
        eventDate: 'Sáb 19 Dic · 19:30',
        venueName: 'Café Iguana',
        attendeeName: 'Sofía Hernández',
        tierName: 'Mesa + Trago',
        ticketCount: 1,
        totalAmountFormatted: '$18.00 USD',
        statusLabel: 'Confirmada',
        publicToken: 'sample-token-8815',
        canRefund: true,
      },
    ];
  });

  // Mapped Past Orders
  readonly pastOrders = computed(() => {
    const raw = this.rawOrders().filter((o) => {
      const isPast = o.events?.event_date ? new Date(o.events.event_date).getTime() < Date.now() : false;
      return isPast || o.status === 'cancelled';
    });

    if (raw.length > 0) {
      return raw.map((o) => {
        const item = o.order_items?.[0];
        const tierName = item?.ticket_types?.name || 'General';
        const qty = o.order_items?.reduce((sum, it) => sum + (it.quantity || 1), 0) || 1;
        const eventDateStr = o.events?.event_date
          ? new Date(o.events.event_date).toLocaleDateString('es-MX', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })
          : 'Vie 28 Nov';

        return {
          id: o.id,
          orderNumber: `#BC-${o.id.substring(0, 4).toUpperCase()}`,
          eventTitle: o.events?.name || 'Noche de Stand Up: Sin Filtro',
          eventFlyer: o.events?.flyer_url || 'https://lh3.googleusercontent.com/aida/ALJJyrDFcAiMTroYNli5ipvWuIXVizLKscnztpgfcy_OdvgA3RmZGb1Vfy0cseUvAi06spAVySyJwP7RX5IxROTHn2QhuI1UgwxCFWQc9tTIXqnxOJNl75ybAiJHxf6zTai6BdeFaFzL0IlGqIVMVXJxyFaYXKoQKWHeA-Twicdhzmkcd-Ei4TTs4rr2sXiJxS7yWoFciZhJTOUxB3NUImnTWq_5sIcABz2NPSeSXtgni_hMxs4VbOkQVA',
          eventDate: eventDateStr,
          venueName: o.events?.venues?.name || 'Teatro Varsovia · CDMX',
          tierName: tierName,
          ticketCount: qty,
          totalAmountFormatted: `$${Number(o.total || 35).toFixed(2)} USD`,
        };
      });
    }

    // Prototype past order
    return [
      {
        id: 'sample-past-1',
        orderNumber: '#BC-7402',
        eventTitle: 'Noche de Stand Up: Sin Filtro',
        eventFlyer: 'https://lh3.googleusercontent.com/aida/ALJJyrDFcAiMTroYNli5ipvWuIXVizLKscnztpgfcy_OdvgA3RmZGb1Vfy0cseUvAi06spAVySyJwP7RX5IxROTHn2QhuI1UgwxCFWQc9tTIXqnxOJNl75ybAiJHxf6zTai6BdeFaFzL0IlGqIVMVXJxyFaYXKoQKWHeA-Twicdhzmkcd-Ei4TTs4rr2sXiJxS7yWoFciZhJTOUxB3NUImnTWq_5sIcABz2NPSeSXtgni_hMxs4VbOkQVA',
        eventDate: 'Vie 28 Nov',
        venueName: 'Teatro Varsovia · CDMX',
        tierName: 'Preferente',
        ticketCount: 1,
        totalAmountFormatted: '$35.00 USD',
      },
    ];
  });

  // Current Active Pass computed for Left Column
  readonly activePass = computed<DisplayPass | null>(() => {
    const orders = this.upcomingOrders();
    if (!orders.length) return null;

    const currentOrd = orders.find((o) => o.id === this.selectedOrderId()) || orders[0];
    const total = currentOrd.ticketCount || 1;
    const index = Math.min(this.currentPassIndex(), total - 1);
    const passNumStr = String(index + 1).padStart(2, '0');
    const qrCodeId = `${currentOrd.orderNumber.replace('#', '')}-GEN-${passNumStr}`;

    return {
      id: `${currentOrd.id}-${index}`,
      orderId: currentOrd.id,
      orderNumber: currentOrd.orderNumber,
      eventTitle: currentOrd.eventTitle,
      eventFlyer: currentOrd.eventFlyer,
      eventDate: currentOrd.eventDate,
      venueName: currentOrd.venueName,
      attendeeName: currentOrd.attendeeName,
      tierName: currentOrd.tierName,
      ticketIndex: index + 1,
      totalTickets: total,
      qrPayload: `BC-TICKET-${currentOrd.id}-${index + 1}`,
      qrCodeId: qrCodeId,
      priceFormatted: currentOrd.totalAmountFormatted,
      publicToken: currentOrd.publicToken,
      canRefund: currentOrd.canRefund,
    };
  });

  async ngOnInit(): Promise<void> {
    const user = this.auth.user();
    if (user) {
      await this.loadOrders(user.id);
    }
    this.updatePassQr();
  }

  async loadOrders(userId: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.myTicketsService.getMyOrders(userId);
      this.rawOrders.set(data || []);
      if (data && data.length > 0) {
        this.selectedOrderId.set(data[0].id);
      }
    } catch (err) {
      console.error('Error loading my tickets:', err);
    } finally {
      this.isLoading.set(false);
      this.updatePassQr();
    }
  }

  private checkCanRefund(order: OrderWithRelations): boolean {
    if (order.status !== 'confirmed') return false;
    const hasRefund = Array.isArray(order.refund_requests)
      ? order.refund_requests.length > 0
      : Boolean(order.refund_requests);
    if (hasRefund) return false;
    if (!order.events?.event_date) return false;
    return new Date(order.events.event_date).getTime() > Date.now();
  }

  selectOrder(ord: any): void {
    this.selectedOrderId.set(ord.id);
    this.currentPassIndex.set(0);
    this.refundOrderId.set(null);
    this.updatePassQr();
  }

  prevPass(): void {
    const pass = this.activePass();
    if (!pass) return;
    const current = this.currentPassIndex();
    if (current > 0) {
      this.currentPassIndex.set(current - 1);
    } else {
      this.currentPassIndex.set(pass.totalTickets - 1);
    }
    this.updatePassQr();
  }

  nextPass(): void {
    const pass = this.activePass();
    if (!pass) return;
    const current = this.currentPassIndex();
    if (current < pass.totalTickets - 1) {
      this.currentPassIndex.set(current + 1);
    } else {
      this.currentPassIndex.set(0);
    }
    this.updatePassQr();
  }

  async updatePassQr(): Promise<void> {
    const pass = this.activePass();
    if (!pass || !isPlatformBrowser(this.platformId)) {
      this.passQrUrl.set(null);
      return;
    }

    try {
      const url = await generateQrDataUrl(pass.qrPayload, 300);
      this.passQrUrl.set(url);
    } catch {
      this.passQrUrl.set(null);
    }
  }

  copyPublicLink(pass: DisplayPass): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const origin = window.location.origin;
    const publicUrl = `${origin}/tickets/pass/${pass.publicToken}`;

    navigator.clipboard.writeText(publicUrl).then(() => {
      this.copyFeedback.set(true);
      setTimeout(() => this.copyFeedback.set(false), 2500);
    }).catch(() => {
      this.feedbackType.set('error');
      this.feedbackMessage.set('No se pudo copiar el enlace.');
    });
  }

  toggleRefundPanel(orderId: string): void {
    if (this.refundOrderId() === orderId) {
      this.refundOrderId.set(null);
    } else {
      this.refundOrderId.set(orderId);
      this.refundReason = '';
      this.refundError.set(null);
    }
  }

  async submitRefund(): Promise<void> {
    const orderId = this.refundOrderId();
    if (!orderId) return;

    if (!this.refundReason.trim() || this.refundReason.trim().length < 5) {
      this.refundError.set('Por favor escribe un motivo con al menos 5 caracteres.');
      return;
    }

    this.isSubmittingRefund.set(true);
    this.refundError.set(null);

    try {
      // If mock/sample order
      if (orderId.startsWith('sample-')) {
        await new Promise((res) => setTimeout(res, 600));
        this.refundOrderId.set(null);
        this.feedbackType.set('success');
        this.feedbackMessage.set('Solicitud enviada al organizador. Recibirás respuesta por correo en menos de 24 horas.');
        return;
      }

      const res = await this.myTicketsService.requestRefund(orderId, this.refundReason);
      if (res.success) {
        this.refundOrderId.set(null);
        this.feedbackType.set('success');
        this.feedbackMessage.set('Solicitud de reembolso enviada con éxito. El organizador la revisará a la brevedad.');
        const userId = this.auth.user()?.id;
        if (userId) {
          await this.loadOrders(userId);
        }
      } else {
        this.refundError.set(res.error || 'No se pudo registrar la solicitud.');
      }
    } catch (err: any) {
      this.refundError.set(err.message || 'Error al enviar la solicitud.');
    } finally {
      this.isSubmittingRefund.set(false);
    }
  }
}
