import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MyTicketsService } from './my-tickets.service';
import { WaitlistService } from '../../core/services/waitlist.service';
import {
  TicketTransferService,
  type TicketTransferRecord,
} from '../transfer-ticket/ticket-transfer.service';
import { AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations, RefundRequest, CustomerWaitlistSummary } from '@ticketflow/models';
import { generateQrDataUrl } from '../../shared/utils/qr.utils';
import { SkeletonComponent, SpinnerComponent } from '@ticketflow/shared-ui';

interface MappedOrder {
  id: string;
  orderNumber: string;
  eventId: string | null;
  eventTitle: string;
  eventFlyer: string | null;
  eventDate: string;
  venueName: string;
  attendeeName: string;
  itemsSummary: string;
  ticketCount: number;
  totalAmountFormatted: string;
  status: string;
  statusLabel: string;
  statusVariant: 'success' | 'warning' | 'error' | 'neutral';
  publicToken: string | null;
  qrToken: string | null;
  checkedInAt: string | null;
  canRefund: boolean;
  canTransfer: boolean;
  refundRequest: RefundRequest | null;
  pendingTransfer: TicketTransferRecord | null;
}

@Component({
  selector: 'store-my-tickets',
  standalone: true,
  imports: [
    FormsModule,
    RouterModule,
    SkeletonComponent,
    SpinnerComponent,
    NgClass
],
  template: `
    <main id="mis-boletos" class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6 sm:gap-8">
    
      <!-- Page Header & Filter Tabs -->
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 class="font-headline text-2xl sm:text-3xl lg:text-4xl font-bold text-light-on-surface dark:text-dark-on-surface tracking-tight">
            Mis Boletos
          </h1>
          <p class="font-body text-sm sm:text-base text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Presenta tu código QR en la puerta del recinto para validar tu acceso.
          </p>
        </div>
    
        <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Estado de boletos">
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
          <button
            type="button"
            role="tab"
            (click)="activeTab.set('waitlist')"
            [attr.aria-selected]="activeTab() === 'waitlist'"
            [class]="activeTab() === 'waitlist'
              ? 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm transition-colors'
              : 'px-4 py-2 rounded-full font-label text-sm font-semibold bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors'"
            >
            Listas de Espera ({{ waitlistEntries().length }})
          </button>
        </div>
      </div>
    
      <!-- Feedback Banner -->
      @if (feedbackMessage()) {
        <div
          class="p-4 rounded-xl flex items-center justify-between transition-all"
          [ngClass]="feedbackType() === 'success' ? 'bg-light-tertiary-container/80 text-light-on-tertiary-container border border-light-tertiary dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container dark:border-dark-tertiary' : 'bg-light-error-container text-light-on-error-container border border-light-error dark:bg-dark-error-container dark:text-dark-on-error-container dark:border-dark-error'"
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
      }
    
      <!-- Loading State (Skeleton) -->
      @if (isLoading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="Cargando tus boletos">
          <tf-skeleton variant="event-card" />
          <tf-skeleton variant="event-card" />
          <tf-skeleton variant="event-card" />
        </div>
      }
    
      <!-- UPCOMING TICKETS PANEL -->
      @if (!isLoading() && activeTab() === 'upcoming') {
        <section>
          <!-- Empty Upcoming State -->
          @if (upcomingOrders().length === 0) {
            <div
              class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-4"
              >
              <div class="w-16 h-16 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center text-2xl">
                <i class="fa-solid fa-ticket" aria-hidden="true"></i>
              </div>
              <div class="space-y-1 max-w-md">
                <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Aún no tienes boletos próximos
                </h2>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cuando compres boletos con tu cuenta, tus códigos QR aparecerán aquí listos para escanear en puerta.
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
          <!-- Active Upcoming Grid -->
          @if (upcomingOrders().length > 0) {
            <div
              class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
              >
              <!-- Left Column: Active QR Pass Spotlight -->
              @if (selectedOrder(); as pass) {
                <div class="lg:col-span-5">
                  <article class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl overflow-hidden shadow-xl border border-light-outline-variant/20 sticky top-24">
                    <!-- Event Hero Banner -->
                    <div class="relative h-40 overflow-hidden bg-gradient-to-br from-light-inverse-surface via-light-primary to-light-secondary/60">
                      @if (pass.eventFlyer) {
                        <img
                          [src]="pass.eventFlyer"
                          [alt]="pass.eventTitle"
                          class="w-full h-full object-cover opacity-60"
                          />
                      }
                      <div class="absolute inset-0 bg-light-inverse-surface/55"></div>
                      <div class="absolute inset-x-5 bottom-4 flex items-end justify-between gap-2">
                        <div>
                          <span class="inline-flex items-center gap-1.5 bg-light-tertiary text-light-on-tertiary px-2.5 py-0.5 rounded-full font-label text-xs font-bold mb-1.5 shadow-sm">
                            <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                            <span>{{ pass.statusLabel }}</span>
                          </span>
                          <h2 class="font-title text-xl font-bold text-light-inverse-on-surface line-clamp-1">
                            {{ pass.eventTitle }}
                          </h2>
                        </div>
                      </div>
                    </div>
                    <div class="p-6 flex flex-col items-center gap-5">
                      <!-- Items Summary Banner -->
                      <div class="w-full text-center bg-light-inverse-on-surface/10 rounded-xl px-4 py-2.5">
                        <span class="font-label text-sm font-bold text-light-inverse-on-surface">
                          {{ pass.itemsSummary }}
                        </span>
                        <span class="block text-xs text-light-inverse-on-surface/70 mt-0.5">
                          {{ pass.ticketCount }} {{ pass.ticketCount === 1 ? 'acceso incluido' : 'accesos incluidos en este QR' }}
                        </span>
                      </div>
                      <!-- High-Contrast QR Code Surface (preserved pure white in dark mode for optical scanners) -->
                      <div class="bg-qr-surface p-4 rounded-xl shadow-md flex flex-col items-center gap-2">
                        @if (passQrUrl()) {
                          <img
                            [src]="passQrUrl()!"
                            [alt]="'Código QR ' + pass.orderNumber"
                            class="w-48 h-48 object-contain rounded"
                            />
                        }
                        @if (!passQrUrl()) {
                          <div
                            class="w-48 h-48 flex items-center justify-center text-light-on-surface-variant"
                            >
                            <tf-spinner size="md" />
                          </div>
                        }
                        <span class="font-mono text-xs font-semibold text-brand-aubergine tabular-nums tracking-wider">
                          {{ pass.orderNumber }}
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
                          <span class="font-label text-xs text-light-inverse-on-surface/70">Titular</span>
                          <p class="font-label text-sm font-bold text-light-inverse-on-surface truncate">{{ pass.attendeeName }}</p>
                        </div>
                        <div>
                          <span class="font-label text-xs text-light-inverse-on-surface/70">Total</span>
                          <p class="font-mono text-sm font-bold text-light-tertiary tabular-nums">{{ pass.totalAmountFormatted }}</p>
                        </div>
                      </div>
                      <!-- Refund Status Banner if already requested -->
                      @if (pass.refundRequest; as rr) {
                        <div
                          class="w-full p-3.5 rounded-xl bg-light-inverse-on-surface/10 border border-light-inverse-on-surface/20 text-xs space-y-1"
                          >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-light-tertiary">Solicitud de Reembolso</span>
                            <span class="uppercase font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-light-inverse-on-surface/15">
                              {{ refundStatusLabel(rr.status) }}
                            </span>
                          </div>
                          <p class="text-light-inverse-on-surface/80">{{ rr.reason }}</p>
                          @if (rr.admin_notes) {
                            <p class="text-light-inverse-on-surface/70 italic">
                              Nota: {{ rr.admin_notes }}
                            </p>
                          }
                        </div>
                      }
                      <!-- Pending Transfer Status Banner -->
                      @if (pass.pendingTransfer; as pt) {
                        <div
                          class="w-full p-3.5 rounded-xl bg-light-inverse-on-surface/10 border border-light-tertiary/40 text-xs space-y-1.5"
                          >
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-label text-label-sm font-bold text-light-tertiary">Transferencia Pendiente</span>
                            <button
                              type="button"
                              (click)="copyTransferLink(pt.token)"
                              class="font-label text-label-sm font-semibold underline text-light-inverse-on-surface hover:opacity-85"
                              >
                              {{ transferCopyFeedback() ? '¡Copiado!' : 'Copiar enlace' }}
                            </button>
                          </div>
                          <p class="font-body text-xs text-light-inverse-on-surface/85 truncate">
                            Para: {{ pt.recipient_name ? pt.recipient_name + ' (' + pt.recipient_email + ')' : pt.recipient_email }}
                          </p>
                        </div>
                      }
                      <!-- Actions: Download QR, Public Link, Detail, Refund, Transfer -->
                      <div class="w-full grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          (click)="downloadQr(pass)"
                          [disabled]="!passQrUrl()"
                          class="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-light-tertiary text-light-on-tertiary font-label text-xs sm:text-sm font-bold hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50"
                          >
                          <i class="fa-solid fa-download text-xs" aria-hidden="true"></i>
                          <span>Descargar QR</span>
                        </button>
                        @if (pass.publicToken) {
                          <button
                            type="button"
                            (click)="copyPublicLink(pass)"
                            class="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-light-inverse-on-surface/15 text-light-inverse-on-surface font-label text-xs sm:text-sm font-semibold hover:bg-light-inverse-on-surface/25 transition-colors"
                            >
                            <i class="fa-solid fa-share-nodes text-xs" aria-hidden="true"></i>
                            <span>{{ copyFeedback() ? '¡Copiado!' : 'Enlace Público' }}</span>
                          </button>
                        }
                        <a
                          [routerLink]="['/my-tickets', pass.id]"
                          class="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-xs sm:text-sm font-semibold hover:bg-light-inverse-on-surface/10 transition-colors"
                          [class.col-span-2]="!pass.canRefund"
                          >
                          <i class="fa-solid fa-receipt text-xs" aria-hidden="true"></i>
                          <span>Ver Detalle</span>
                        </a>
                        @if (pass.canRefund) {
                          <button
                            type="button"
                            (click)="toggleRefundPanel(pass.id)"
                            class="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-xs sm:text-sm font-semibold hover:bg-light-inverse-on-surface/10 transition-colors"
                            >
                            <span>Reembolso</span>
                          </button>
                        }
                        @if (pass.canTransfer) {
                          <button
                            type="button"
                            (click)="toggleTransferPanel(pass.id)"
                            class="col-span-2 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-light-tertiary/60 bg-light-tertiary/15 text-light-tertiary font-label text-label-lg font-semibold hover:bg-light-tertiary/25 transition-colors"
                            >
                            <i class="fa-solid fa-right-left text-xs" aria-hidden="true"></i>
                            <span>{{ pass.pendingTransfer ? 'Gestionar Transferencia' : 'Transferir Boleto' }}</span>
                          </button>
                        }
                      </div>
                    </div>
                  </article>
                </div>
              }
              <!-- Right Column: Purchase History & Refund Drawer -->
              <div class="lg:col-span-7 flex flex-col gap-6">
                <div class="flex items-center justify-between">
                  <h2 class="font-title text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                    Órdenes Vigentes
                  </h2>
                  <a
                    routerLink="/search"
                    class="font-label text-xs sm:text-sm font-bold text-light-primary dark:text-dark-primary hover:underline"
                    >
                    + Explorar Más Shows
                  </a>
                </div>
                <!-- Order Cards List -->
                <div class="flex flex-col gap-4">
                  @for (ord of upcomingOrders(); track ord) {
                    <article
                      class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all"
                      [ngClass]="selectedOrder()?.id === ord.id ? 'border-2 border-light-primary dark:border-dark-primary shadow-sm' : 'border border-light-outline-variant/50 dark:border-dark-outline-variant/40 hover:border-light-primary/40'"
                      >
                      <div class="flex items-center gap-4 min-w-0">
                        @if (ord.eventFlyer) {
                          <img
                            [src]="ord.eventFlyer"
                            [alt]="ord.eventTitle"
                            class="w-20 h-20 rounded-xl object-cover shrink-0 shadow-sm"
                            />
                        }
                        @if (!ord.eventFlyer) {
                          <div
                            class="w-20 h-20 rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0"
                            >
                            <i class="fa-solid fa-ticket text-2xl" aria-hidden="true"></i>
                          </div>
                        }
                        <div class="flex flex-col gap-1 min-w-0">
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="font-mono text-sm font-bold text-light-primary dark:text-dark-primary tabular-nums">
                              {{ ord.orderNumber }}
                            </span>
                            <span class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-xs font-semibold">
                              {{ ord.statusLabel }}
                            </span>
                            @if (ord.refundRequest; as rr) {
                              <span
                                class="inline-flex items-center gap-1 bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-2.5 py-0.5 rounded-full font-label text-xs font-semibold"
                                >
                                Reembolso: {{ refundStatusLabel(rr.status) }}
                              </span>
                            }
                            @if (ord.pendingTransfer) {
                              <span
                                class="inline-flex items-center gap-1 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-2.5 py-0.5 rounded-full font-label text-label-sm font-semibold"
                                >
                                <i class="fa-solid fa-right-left text-[10px]" aria-hidden="true"></i>
                                <span>Transferencia pendiente</span>
                              </span>
                            }
                          </div>
                          <h3 class="font-title text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                            {{ ord.eventTitle }}
                          </h3>
                          <p class="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {{ ord.itemsSummary }} · {{ ord.eventDate }} · {{ ord.venueName }}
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
                    [ngClass]="selectedOrder()?.id === ord.id
                      ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40'
                      : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90'"
                          >
                          {{ selectedOrder()?.id === ord.id ? 'Mostrando QR' : 'Ver QR' }}
                        </button>
                      </div>
                    </article>
                  }
                </div>
                <!-- Inline Transfer Ticket Panel -->
                @if (transferOrder(); as tOrder) {
                  <div
                    class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4"
                    >
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center">
                          <i class="fa-solid fa-right-left text-sm" aria-hidden="true"></i>
                        </span>
                        <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                          Transferir Boleto — <span class="font-mono text-mono-md tabular-nums">{{ tOrder.orderNumber }}</span>
                        </h3>
                      </div>
                      <button
                        type="button"
                        (click)="closeTransferPanel()"
                        aria-label="Cerrar panel de transferencia"
                        class="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                        >
                        <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
                      </button>
                    </div>
                    <!-- Pending Transfer Active View -->
                    @if (tOrder.pendingTransfer; as pending) {
                      <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col gap-3">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm font-semibold">
                            <i class="fa-regular fa-clock text-xs" aria-hidden="true"></i>
                            <span>Transferencia pendiente</span>
                          </span>
                          <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Válido hasta {{ formatEventDate(pending.expires_at) }}
                          </span>
                        </div>
                        <div class="flex flex-col gap-0.5">
                          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Destinatario
                          </span>
                          <p class="font-body text-body-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {{ pending.recipient_name ? pending.recipient_name + ' · ' + pending.recipient_email : pending.recipient_email }}
                          </p>
                        </div>
                        <div class="flex flex-col gap-1.5">
                          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Enlace seguro de transferencia
                          </span>
                          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              readonly
                              [value]="getTransferUrl(pending.token)"
                              aria-label="Enlace de transferencia de boleto"
                              class="flex-1 px-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                              />
                            <button
                              type="button"
                              (click)="copyTransferLink(pending.token)"
                              class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shrink-0"
                              >
                              <i class="fa-solid" [ngClass]="transferCopyFeedback() ? 'fa-check' : 'fa-copy'" aria-hidden="true"></i>
                              <span>{{ transferCopyFeedback() ? '¡Copiado!' : 'Copiar Enlace' }}</span>
                            </button>
                          </div>
                        </div>
                        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Comparte este enlace solo con el destinatario. Al aceptarlo, el boleto pasará a su cuenta y tu enlace público anterior quedará invalidado.
                        </p>
                      </div>
                      @if (transferError()) {
                        <p class="font-body text-body-sm font-semibold text-light-error dark:text-dark-error">
                          {{ transferError() }}
                        </p>
                      }
                      <div class="flex items-center justify-end gap-3 pt-1">
                        <button
                          type="button"
                          (click)="closeTransferPanel()"
                          [disabled]="isCancellingTransfer()"
                          class="px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                          >
                          Cerrar
                        </button>
                        <button
                          type="button"
                          (click)="cancelPendingTransfer(pending.id)"
                          [disabled]="isCancellingTransfer()"
                          class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-60"
                          >
                          @if (isCancellingTransfer()) {
                            <tf-spinner size="sm" />
                          }
                          @if (!isCancellingTransfer()) {
                            <i class="fa-solid fa-ban text-xs" aria-hidden="true"></i>
                          }
                          <span>{{ isCancellingTransfer() ? 'Cancelando...' : 'Cancelar Transferencia' }}</span>
                        </button>
                      </div>
                    } @else {
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Genera un enlace seguro válido por 48 horas. Cuando el destinatario acepte el boleto con su cuenta, pasará a ser el nuevo titular y el enlace público anterior quedará invalidado.
                      </p>
                      <form (ngSubmit)="submitTransfer()" class="flex flex-col gap-3">
                        <label class="flex flex-col gap-1.5">
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            Correo electrónico del destinatario
                          </span>
                          <input
                            type="email"
                            name="transferRecipientEmail"
                            [(ngModel)]="transferRecipientEmail"
                            placeholder="destinatario@correo.com"
                            required
                            class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                            />
                        </label>
                        <label class="flex flex-col gap-1.5">
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            Nombre del destinatario <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">(opcional)</span>
                          </span>
                          <input
                            type="text"
                            name="transferRecipientName"
                            [(ngModel)]="transferRecipientName"
                            placeholder="Ej. Carlos Mendoza"
                            class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                            />
                        </label>
                        @if (transferError()) {
                          <p class="font-body text-body-sm font-semibold text-light-error dark:text-dark-error">
                            {{ transferError() }}
                          </p>
                        }
                        <div class="flex items-center justify-end gap-3 pt-2">
                          <button
                            type="button"
                            (click)="closeTransferPanel()"
                            [disabled]="isSubmittingTransfer()"
                            class="px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                            >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            [disabled]="isSubmittingTransfer()"
                            class="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-60"
                            >
                            @if (isSubmittingTransfer()) {
                              <tf-spinner size="sm" />
                            }
                            <span>{{ isSubmittingTransfer() ? 'Generando...' : 'Generar Enlace de Transferencia' }}</span>
                          </button>
                        </div>
                      </form>
                    }
                    <!-- Create New Transfer Form -->
                  </div>
                }
                <!-- Inline Refund Request Panel -->
                @if (refundOrderId()) {
                  <div
                    class="bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4"
                    >
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="font-title text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                        Solicitar Reembolso — {{ selectedOrder()?.orderNumber }}
                      </h3>
                      <button
                        type="button"
                        (click)="refundOrderId.set(null)"
                        aria-label="Cerrar formulario de reembolso"
                        class="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                        >
                        <i class="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
                      </button>
                    </div>
                    <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Las solicitudes de reembolso son revisadas por el organizador y el equipo de BoletoCoqueto antes de la fecha del evento.
                    </p>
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
                      @if (refundError()) {
                        <p class="text-xs font-bold text-light-error dark:text-dark-error">
                          {{ refundError() }}
                        </p>
                      }
                      <div class="flex items-center justify-end gap-3 pt-2">
                        <button
                          type="button"
                          (click)="refundOrderId.set(null)"
                          [disabled]="isSubmittingRefund()"
                          class="px-4 py-2 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                          >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          (click)="submitRefund()"
                          [disabled]="isSubmittingRefund()"
                          class="px-5 py-2 rounded-xl bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-sm font-bold hover:opacity-90 transition-opacity flex items-center gap-2"
                          >
                          @if (isSubmittingRefund()) {
                            <tf-spinner size="sm" color="white" />
                          }
                          <span>{{ isSubmittingRefund() ? 'Enviando...' : 'Enviar Solicitud' }}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </section>
      }
    
      <!-- PAST / REFUNDED TICKETS PANEL -->
      @if (!isLoading() && activeTab() === 'past') {
        <section class="flex flex-col gap-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="font-title text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              Historial Pasado y Reembolsado
            </h2>
            <span class="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ pastOrders().length }} {{ pastOrders().length === 1 ? 'registro' : 'registros' }}
            </span>
          </div>
          @if (pastOrders().length === 0) {
            <div
              class="py-14 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container"
              >
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No tienes boletos pasados ni cancelados en tu historial.
              </p>
            </div>
          }
          @for (ord of pastOrders(); track ord) {
            <article
              class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/50 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
              <div class="flex items-center gap-4 min-w-0">
                @if (ord.eventFlyer) {
                  <img
                    [src]="ord.eventFlyer"
                    [alt]="ord.eventTitle"
                    class="w-20 h-20 rounded-xl object-cover shrink-0 grayscale opacity-80"
                    />
                }
                @if (!ord.eventFlyer) {
                  <div
                    class="w-20 h-20 rounded-xl bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0"
                    >
                    <i class="fa-solid fa-ticket text-2xl opacity-60" aria-hidden="true"></i>
                  </div>
                }
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-mono text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {{ ord.orderNumber }}
                    </span>
                    <span
                      class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-xs font-semibold"
                  [ngClass]="ord.statusVariant === 'error'
                    ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container'
                    : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
                      >
                      {{ ord.statusLabel }}
                    </span>
                  </div>
                  <h3 class="font-title text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                    {{ ord.eventTitle }}
                  </h3>
                  <p class="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ ord.itemsSummary }} · {{ ord.eventDate }} · {{ ord.venueName }}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="font-mono text-sm sm:text-base font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {{ ord.totalAmountFormatted }}
                </span>
                <a
                  [routerLink]="['/my-tickets', ord.id]"
                  class="px-3.5 py-2 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant text-xs font-label font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                  >
                  Ver Detalle
                </a>
              </div>
            </article>
          }
        </section>
      }
    
      <!-- WAITLIST PANEL -->
      @if (!isLoading() && activeTab() === 'waitlist') {
        <section class="flex flex-col gap-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="font-title text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              Mis Listas de Espera
            </h2>
            <span class="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ waitlistEntries().length }} {{ waitlistEntries().length === 1 ? 'registro' : 'registros' }}
            </span>
          </div>
          @if (waitlistEntries().length === 0) {
            <div
              class="py-14 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3"
              >
              <i class="fa-solid fa-bell-slash text-3xl text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No estás registrado en ninguna lista de espera actualmente.
              </p>
            </div>
          }
          @for (entry of waitlistEntries(); track entry) {
            <article
              class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/50 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
              <div class="flex items-center gap-4 min-w-0">
                @if (entry.flyer_url) {
                  <img
                    [src]="entry.flyer_url"
                    [alt]="entry.event_name"
                    class="w-20 h-20 rounded-xl object-cover shrink-0"
                    />
                }
                @if (!entry.flyer_url) {
                  <div
                    class="w-20 h-20 rounded-xl bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0"
                    >
                    <i class="fa-solid fa-bell text-2xl" aria-hidden="true"></i>
                  </div>
                }
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs font-semibold"
                  [ngClass]="entry.status === 'notified'
                    ? 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'
                    : 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'"
                      >
                      <i class="fa-solid fa-bell text-[10px]" aria-hidden="true"></i>
                      <span>{{ entry.status === 'notified' ? 'Boletos liberados · Notificado' : 'En espera' }}</span>
                    </span>
                  </div>
                  <h3 class="font-title text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                    {{ entry.event_name }}
                  </h3>
                  <p class="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ entry.ticket_type_name || 'Cualquier localidad' }}
                    @if (entry.venue_name) {
                      <span> · {{ entry.venue_name }}</span>
                    }
                    @if (entry.event_date) {
                      <span> · {{ formatEventDate(entry.event_date) }}</span>
                    }
                  </p>
                </div>
              </div>
              <a
                [routerLink]="['/events', entry.event_id]"
                class="shrink-0 px-4 py-2 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-xs sm:text-sm font-bold hover:opacity-90 transition-opacity"
                >
                Ver Evento
              </a>
            </article>
          }
        </section>
      }
    
    </main>
    `,
})
export class MyTicketsComponent implements OnInit {
  private readonly myTicketsService = inject(MyTicketsService);
  private readonly waitlistService = inject(WaitlistService);
  private readonly ticketTransferService = inject(TicketTransferService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly auth = inject(AuthService);

  readonly activeTab = signal<'upcoming' | 'past' | 'waitlist'>('upcoming');
  readonly isLoading = signal(true);
  readonly rawOrders = signal<OrderWithRelations[]>([]);
  readonly waitlistEntries = signal<CustomerWaitlistSummary[]>([]);
  readonly pendingTransfers = signal<TicketTransferRecord[]>([]);

  readonly passQrUrl = signal<string | null>(null);
  readonly copyFeedback = signal(false);

  readonly refundOrderId = signal<string | null>(null);
  readonly isSubmittingRefund = signal(false);
  readonly refundError = signal<string | null>(null);
  refundReason = '';

  readonly transferOrderId = signal<string | null>(null);
  readonly isSubmittingTransfer = signal(false);
  readonly isCancellingTransfer = signal(false);
  readonly transferError = signal<string | null>(null);
  readonly transferCopyFeedback = signal(false);
  transferRecipientEmail = '';
  transferRecipientName = '';

  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  readonly selectedOrderId = signal<string | null>(null);

  readonly upcomingOrders = computed<MappedOrder[]>(() => {
    const now = Date.now();
    return this.rawOrders()
      .filter((o) => {
        if (o.status !== 'confirmed') return false;
        if (!o.events?.event_date) return true;
        const durationMs = (o.events.duration_minutes || 120) * 60 * 1000;
        return new Date(o.events.event_date).getTime() + durationMs >= now;
      })
      .map((o) => this.mapOrder(o, false));
  });

  readonly pastOrders = computed<MappedOrder[]>(() => {
    const now = Date.now();
    return this.rawOrders()
      .filter((o) => {
        if (o.status !== 'confirmed') return true;
        if (!o.events?.event_date) return false;
        const durationMs = (o.events.duration_minutes || 120) * 60 * 1000;
        return new Date(o.events.event_date).getTime() + durationMs < now;
      })
      .map((o) => this.mapOrder(o, true));
  });

  readonly selectedOrder = computed<MappedOrder | null>(() => {
    const orders = this.upcomingOrders();
    if (!orders.length) return null;
    const id = this.selectedOrderId();
    return orders.find((o) => o.id === id) || orders[0];
  });

  readonly transferOrder = computed<MappedOrder | null>(() => {
    const id = this.transferOrderId();
    if (!id) return null;
    const found = this.upcomingOrders().find((o) => o.id === id) || null;
    return found && found.canTransfer ? found : null;
  });

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();
    const user = this.auth.user();
    if (user) {
      await this.loadData(user.id);
    } else {
      this.isLoading.set(false);
    }
  }

  async loadData(userId: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const [orders, waitlist, transfers] = await Promise.all([
        this.myTicketsService.getMyOrders(userId),
        this.waitlistService.getMyWaitlist(),
        this.ticketTransferService.getMyPendingTransfers(),
      ]);
      this.rawOrders.set(orders || []);
      this.waitlistEntries.set(waitlist || []);
      this.pendingTransfers.set(transfers || []);

      const firstUpcoming = this.upcomingOrders()[0];
      this.selectedOrderId.set(firstUpcoming ? firstUpcoming.id : null);
    } catch (err) {
      console.error('Error loading my tickets:', err);
      this.feedbackType.set('error');
      this.feedbackMessage.set('No pudimos cargar tus boletos. Intenta recargar la página.');
    } finally {
      this.isLoading.set(false);
      await this.updatePassQr();
    }
  }

  private mapOrder(o: OrderWithRelations, isPastTab: boolean): MappedOrder {
    const items = o.order_items || [];
    const qty = items.reduce((sum, it) => sum + (it.quantity || 1), 0) || 1;
    const itemsSummary =
      items.length > 0
        ? items.map((it) => `${it.quantity} × ${it.ticket_types?.name || 'Localidad'}`).join(', ')
        : `${qty} boleto(s)`;

    const totalNum = Number(o.total ?? 0);
    const totalAmountFormatted =
      totalNum === 0
        ? 'Cortesía ($0.00 MXN)'
        : `$${totalNum.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;

    const rr = Array.isArray(o.refund_requests)
      ? o.refund_requests[0] ?? null
      : o.refund_requests ?? null;

    let statusLabel = 'Confirmada';
    let statusVariant: MappedOrder['statusVariant'] = 'success';
    if (o.status === 'refunded') {
      statusLabel = 'Reembolsada';
      statusVariant = 'error';
    } else if (o.status === 'cancelled') {
      statusLabel = 'Cancelada';
      statusVariant = 'error';
    } else if (isPastTab) {
      statusLabel = 'Evento concluido';
      statusVariant = 'neutral';
    }

    const checkedInAt =
      (o as OrderWithRelations & { checked_in_at?: string | null })
        .checked_in_at ?? null;
    const qrToken =
      (o as OrderWithRelations & { qr_token?: string | null }).qr_token ?? null;
    const pendingTransfer = !isPastTab
      ? this.pendingTransfers().find(
          (t) =>
            t.order_id === o.id &&
            t.status === 'pending' &&
            new Date(t.expires_at).getTime() > Date.now()
        ) ?? null
      : null;

    return {
      id: o.id,
      orderNumber: `#BC-${o.id.substring(0, 8).toUpperCase()}`,
      eventId: o.event_id,
      eventTitle: o.events?.name || 'Evento',
      eventFlyer: o.events?.flyer_url || null,
      eventDate: o.events?.event_date ? this.formatEventDate(o.events.event_date) : 'Fecha por confirmar',
      venueName: o.events?.venues?.name || 'Recinto confirmado',
      attendeeName:
        o.guest_name ||
        (this.auth.user()?.user_metadata?.['full_name'] as string) ||
        this.auth.user()?.email ||
        'Titular',
      itemsSummary,
      ticketCount: qty,
      totalAmountFormatted,
      status: o.status,
      statusLabel,
      statusVariant,
      publicToken: o.access_token || null,
      qrToken,
      checkedInAt,
      canRefund: this.checkCanRefund(o, checkedInAt),
      canTransfer: !isPastTab && this.checkCanTransfer(o, checkedInAt),
      refundRequest: rr,
      pendingTransfer,
    };
  }

  formatEventDate(isoDate: string): string {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return (
      d.toLocaleDateString('es-MX', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' hrs'
    );
  }

  refundStatusLabel(status: string): string {
    switch (status) {
      case 'pending':
        return 'En revisión';
      case 'approved':
        return 'Aprobado';
      case 'rejected':
        return 'Rechazado';
      default:
        return status;
    }
  }

  private checkCanRefund(
    order: OrderWithRelations,
    checkedInAt: string | null
  ): boolean {
    if (order.status !== 'confirmed') return false;
    if (checkedInAt) return false;
    const hasRefund = Array.isArray(order.refund_requests)
      ? order.refund_requests.length > 0
      : Boolean(order.refund_requests);
    if (hasRefund) return false;
    const cutoffIso = order.events?.doors_open || order.events?.event_date;
    if (!cutoffIso) return false;
    return new Date(cutoffIso).getTime() > Date.now();
  }

  private checkCanTransfer(
    order: OrderWithRelations,
    checkedInAt: string | null
  ): boolean {
    if (order.status !== 'confirmed') return false;
    if (checkedInAt) return false;
    const refunds = Array.isArray(order.refund_requests)
      ? order.refund_requests
      : order.refund_requests
        ? [order.refund_requests]
        : [];
    const hasActiveRefund = refunds.some(
      (r) => r.status === 'pending' || r.status === 'approved'
    );
    if (hasActiveRefund) return false;
    if (!order.events?.event_date) return false;
    return new Date(order.events.event_date).getTime() > Date.now();
  }

  async selectOrder(ord: MappedOrder): Promise<void> {
    this.selectedOrderId.set(ord.id);
    this.refundOrderId.set(null);
    this.transferOrderId.set(null);
    await this.updatePassQr();
  }

  async updatePassQr(): Promise<void> {
    const pass = this.selectedOrder();
    if (!pass || !isPlatformBrowser(this.platformId)) {
      this.passQrUrl.set(null);
      return;
    }

    try {
      // Prefer signed qr_token (BC2.*) with fallback to legacy TICKETFLOW-AUTH-<id>
      const payload = pass.qrToken || `TICKETFLOW-AUTH-${pass.id}`;
      const url = await generateQrDataUrl(payload, 320);
      this.passQrUrl.set(url);
    } catch {
      this.passQrUrl.set(null);
    }
  }

  downloadQr(pass: MappedOrder): void {
    const url = this.passQrUrl();
    if (!url || !isPlatformBrowser(this.platformId)) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `boleto-${pass.orderNumber.replace('#', '')}.png`;
    link.click();
  }

  copyPublicLink(pass: MappedOrder): void {
    if (!isPlatformBrowser(this.platformId) || !pass.publicToken) return;
    const origin = window.location.origin;
    const publicUrl = `${origin}/ticket/${pass.id}?token=${encodeURIComponent(pass.publicToken)}`;

    navigator.clipboard
      .writeText(publicUrl)
      .then(() => {
        this.copyFeedback.set(true);
        setTimeout(() => this.copyFeedback.set(false), 2500);
      })
      .catch(() => {
        this.feedbackType.set('error');
        this.feedbackMessage.set('No se pudo copiar el enlace.');
      });
  }

  toggleRefundPanel(orderId: string): void {
    this.transferOrderId.set(null);
    if (this.refundOrderId() === orderId) {
      this.refundOrderId.set(null);
    } else {
      this.refundOrderId.set(orderId);
      this.refundReason = '';
      this.refundError.set(null);
    }
  }

  toggleTransferPanel(orderId: string): void {
    this.refundOrderId.set(null);
    if (this.transferOrderId() === orderId) {
      this.closeTransferPanel();
    } else {
      this.transferOrderId.set(orderId);
      this.transferRecipientEmail = '';
      this.transferRecipientName = '';
      this.transferError.set(null);
      this.transferCopyFeedback.set(false);
    }
  }

  closeTransferPanel(): void {
    this.transferOrderId.set(null);
    this.transferError.set(null);
    this.transferCopyFeedback.set(false);
  }

  getTransferUrl(token: string): string {
    const path = `/transfer/${encodeURIComponent(token)}`;
    if (!isPlatformBrowser(this.platformId)) return path;
    return `${window.location.origin}${path}`;
  }

  copyTransferLink(token: string): void {
    if (!isPlatformBrowser(this.platformId) || !token) return;
    const transferUrl = this.getTransferUrl(token);

    navigator.clipboard
      .writeText(transferUrl)
      .then(() => {
        this.transferCopyFeedback.set(true);
        setTimeout(() => this.transferCopyFeedback.set(false), 2500);
      })
      .catch(() => {
        this.feedbackType.set('error');
        this.feedbackMessage.set('No se pudo copiar el enlace de transferencia.');
      });
  }

  async submitTransfer(): Promise<void> {
    const orderId = this.transferOrderId();
    if (!orderId || this.isSubmittingTransfer()) return;

    const cleanEmail = (this.transferRecipientEmail || '').trim();
    const cleanName = (this.transferRecipientName || '').trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      this.transferError.set('Ingresa un correo electrónico válido para el destinatario.');
      return;
    }

    this.isSubmittingTransfer.set(true);
    this.transferError.set(null);

    try {
      const res = await this.ticketTransferService.createTransfer(
        orderId,
        cleanEmail,
        cleanName || null
      );

      if (res.success && res.transfer) {
        const created = res.transfer;
        this.pendingTransfers.update((list) => [
          created,
          ...list.filter((t) => t.order_id !== created.order_id),
        ]);
        this.transferRecipientEmail = '';
        this.transferRecipientName = '';
        this.feedbackType.set('success');
        this.feedbackMessage.set(
          'Enlace de transferencia generado. Compártelo con el destinatario (válido por 48 horas).'
        );
      } else {
        this.transferError.set(
          res.error || 'No fue posible generar la transferencia.'
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al generar el enlace de transferencia.';
      this.transferError.set(msg);
    } finally {
      this.isSubmittingTransfer.set(false);
    }
  }

  async cancelPendingTransfer(transferId: string): Promise<void> {
    if (!transferId || this.isCancellingTransfer()) return;

    this.isCancellingTransfer.set(true);
    this.transferError.set(null);

    try {
      const res = await this.ticketTransferService.cancelTransfer(transferId);
      if (res.success) {
        this.pendingTransfers.update((list) =>
          list.filter((t) => t.id !== transferId)
        );
        this.feedbackType.set('success');
        this.feedbackMessage.set(
          'La transferencia pendiente fue cancelada. Tu boleto permanece en tu cuenta.'
        );
      } else {
        this.transferError.set(
          res.error || 'No fue posible cancelar la transferencia.'
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al cancelar la transferencia.';
      this.transferError.set(msg);
    } finally {
      this.isCancellingTransfer.set(false);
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
      const res = await this.myTicketsService.requestRefund(orderId, this.refundReason);
      if (res.success) {
        this.refundOrderId.set(null);
        this.feedbackType.set('success');
        this.feedbackMessage.set(
          'Solicitud de reembolso enviada con éxito. El organizador la revisará a la brevedad.'
        );
        const userId = this.auth.user()?.id;
        if (userId) {
          await this.loadData(userId);
        }
      } else {
        this.refundError.set(res.error || 'No se pudo registrar la solicitud.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al enviar la solicitud.';
      this.refundError.set(msg);
    } finally {
      this.isSubmittingRefund.set(false);
    }
  }
}
