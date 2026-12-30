import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SupabaseService, AuthService } from '@ticketflow/data-access';
import { generateQrDataUrl } from '../../shared/utils/qr.utils';
import { ButtonComponent, BadgeComponent, SpinnerComponent, BrandLogoComponent } from '@ticketflow/shared-ui';

export interface PublicOrderData {
  id: string;
  qr_token?: string | null;
  status: string;
  checked_in_at?: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  subtotal: number;
  discount_amount: number;
  total: number;
  created_at: string;
  event: {
    id: string;
    name?: string;
    title?: string;
    event_date: string | null;
    doors_open?: string | null;
    flyer_url?: string | null;
    cover_image?: string | null;
    venue?: {
      name: string;
    } | null;
  } | null;
  artist?: {
    id: string;
    name: string;
  } | null;
  items: Array<{
    id: string;
    quantity: number;
    unit_price: number;
    total: number;
    ticket_type: {
      id: string;
      name: string;
    } | null;
  }>;
  refund_request?: {
    id: string;
    status: 'pending' | 'approved' | 'rejected';
    reason: string;
    admin_notes?: string | null;
    created_at: string;
    reviewed_at?: string | null;
  } | null;
}

@Component({
  selector: 'store-public-ticket',
  standalone: true,
  imports: [
    FormsModule,
    RouterModule,
    ButtonComponent,
    BadgeComponent,
    SpinnerComponent,
    BrandLogoComponent,
    DatePipe,
    DecimalPipe,
    NgClass
],
  template: `
    <div class="max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-gutter-lg print:py-0 print:px-0 print:max-w-full">
      <!-- Nav & Print Action Header (hidden when printing) -->
      <div class="flex flex-wrap items-center justify-between gap-gutter-sm print:hidden">
        <a
          routerLink="/"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline transition-colors"
          >
          <i class="fa-solid fa-house text-sm" aria-hidden="true"></i> Inicio BoletoCoqueto
        </a>
    
        @if (order()?.status === 'confirmed') {
          <div class="flex items-center gap-2">
            @if (qrDataUrl()) {
              <button
                type="button"
                (click)="downloadQrCode()"
                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-sm transition-colors"
                >
                <i class="fa-solid fa-download" aria-hidden="true"></i>
                <span>Descargar QR (.png)</span>
              </button>
            }
            <button
              type="button"
              (click)="printPass()"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm transition-colors"
              >
              <i class="fa-solid fa-print" aria-hidden="true"></i>
              <span>Imprimir / PDF</span>
            </button>
          </div>
        }
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3 print:hidden">
          <tf-spinner size="lg" color="primary" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando pase de acceso y código QR...</p>
        </div>
      }
    
      <!-- Error / Invalid Token State -->
      @if (!isLoading() && errorMessage()) {
        <div
          class="py-16 px-6 text-center rounded-xl border border-dashed border-light-error/40 dark:border-dark-error/40 bg-light-surface-container dark:bg-dark-surface-container shadow-sm flex flex-col items-center gap-4 print:hidden"
          >
          <div class="w-16 h-16 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center text-2xl">
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
          </div>
          <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Acceso no válido o boleto expirado</h2>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md mx-auto">
            {{ errorMessage() }}
          </p>
          <a routerLink="/search">
            <tf-button variant="primary" size="sm">Explorar Eventos</tf-button>
          </a>
        </div>
      }
    
      <!-- Main Public Ticket View -->
      @if (!isLoading() && order()) {
        <div class="flex flex-col gap-gutter-lg animate-fade-in">
          <!-- Event Header -->
          <div class="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <p class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Pase Digital · Orden #{{ order()!.id.substring(0, 8).toUpperCase() }}
              </p>
              <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface leading-tight">
                {{ order()!.event?.name || order()!.event?.title || 'Espectáculo en Vivo' }}
              </h1>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                <i class="fa-solid fa-location-dot text-light-primary dark:text-dark-primary mr-1" aria-hidden="true"></i> {{ order()!.event?.venue?.name || 'Recinto Confirmado' }}
                &nbsp;·&nbsp;
                <i class="fa-regular fa-calendar text-light-primary dark:text-dark-primary mr-1" aria-hidden="true"></i> {{ order()!.event?.event_date | date:'mediumDate' }}
              </p>
            </div>
            <div>
              @if (order()!.status === 'confirmed' && !order()!.checked_in_at) {
                <tf-badge variant="success">
                  Pase Válido
                </tf-badge>
              }
              @if (order()!.status === 'confirmed' && order()!.checked_in_at) {
                <span
                  class="inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-label-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i> Boleto Utilizado
                </span>
              }
              @if (order()!.status === 'refunded') {
                <span
                  class="inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30"
                  >
                  Cancelado / Reembolsado
                </span>
              }
            </div>
          </div>
          <!-- Refund Request Status Banner (if exists) -->
          @if (order()!.refund_request) {
            <div
              class="p-4 rounded-xl border font-body text-body-sm space-y-1 print:hidden"
          [class.bg-light-secondary-container]="order()!.refund_request!.status === 'pending'" [class.dark:bg-dark-secondary-container]="order()!.refund_request!.status === 'pending'" [class.border-light-outline-variant]="order()!.refund_request!.status === 'pending'" [class.dark:border-dark-outline-variant]="order()!.refund_request!.status === 'pending'" [class.text-light-on-secondary-container]="order()!.refund_request!.status === 'pending'" [class.dark:text-dark-on-secondary-container]="order()!.refund_request!.status === 'pending'" [class.bg-light-tertiary-container]="order()!.refund_request!.status === 'approved'" [class.dark:bg-dark-tertiary-container]="order()!.refund_request!.status === 'approved'" [class.border-light-tertiary/40]="order()!.refund_request!.status === 'approved'" [class.dark:border-dark-tertiary/40]="order()!.refund_request!.status === 'approved'" [class.text-light-on-tertiary-container]="order()!.refund_request!.status === 'approved'" [class.dark:text-dark-on-tertiary-container]="order()!.refund_request!.status === 'approved'" [class.bg-light-error-container]="order()!.refund_request!.status === 'rejected'" [class.dark:bg-dark-error-container]="order()!.refund_request!.status === 'rejected'" [class.border-light-error/30]="order()!.refund_request!.status === 'rejected'" [class.dark:border-dark-error/30]="order()!.refund_request!.status === 'rejected'" [class.text-light-on-error-container]="order()!.refund_request!.status === 'rejected'" [class.dark:text-dark-on-error-container]="order()!.refund_request!.status === 'rejected'"
              >
              <p class="font-label text-label-lg flex items-center gap-1.5">
                <i
                  class="fa-solid"
                  aria-hidden="true"
              [class]="{
                'fa-clock': order()!.refund_request!.status === 'pending',
                'fa-circle-check': order()!.refund_request!.status === 'approved',
                'fa-circle-xmark': order()!.refund_request!.status === 'rejected'
              }"
                ></i>
                @if (order()!.refund_request!.status === 'pending') {
                  <span>Solicitud de reembolso en revisión por el equipo de BoletoCoqueto</span>
                }
                @if (order()!.refund_request!.status === 'approved') {
                  <span>Reembolso aprobado y procesado</span>
                }
                @if (order()!.refund_request!.status === 'rejected') {
                  <span>Solicitud de reembolso rechazada</span>
                }
              </p>
              <p class="opacity-90">Motivo registrado: "{{ order()!.refund_request!.reason }}"</p>
              @if (order()!.refund_request!.admin_notes) {
                <p class="font-semibold pt-1">
                  Respuesta de administración: {{ order()!.refund_request!.admin_notes }}
                </p>
              }
            </div>
          }
          <!-- Boarding Pass QR Card -->
          <div
            class="rounded-xl border bg-light-surface-container dark:bg-dark-surface-container shadow-sm overflow-hidden print:bg-white print:shadow-none print:border-2"
            [ngClass]="order()!.status === 'refunded' ? 'border-light-error/40 dark:border-dark-error/40' : 'border-light-outline-variant dark:border-dark-outline-variant print:border-black'"
            >
            <!-- Header Banner -->
            <div
              class="px-6 py-4 flex items-center justify-between gap-4"
              [ngClass]="order()!.status === 'refunded' ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error' : 'bg-light-inverse-surface text-light-inverse-on-surface print:bg-black'"
              >
              <div>
                <span class="font-label text-label-sm uppercase tracking-wider text-light-tertiary block">
                  {{ order()!.status === 'refunded' ? 'Boleto Invalidado' : 'Pase Oficial de Entrada' }}
                </span>
                <span class="font-title text-title-lg leading-tight">
                  {{ order()!.event?.name || order()!.event?.title }}
                </span>
              </div>
              @if (order()!.status === 'refunded') {
                <span class="text-2xl"><i class="fa-solid fa-ban" aria-hidden="true"></i></span>
              }
              @if (order()!.status !== 'refunded') {
                <tf-brand-logo size="xs"
                  theme="dark"
                  [verified]="true"
                  [interactive]="false"
                 />
              }
            </div>
            <!-- QR & Access Details -->
            <div class="p-6 sm:p-8 flex flex-col items-center gap-6">
              <!-- Refunded Warning Banner -->
              @if (order()!.status === 'refunded') {
                <div
                  class="w-full p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container text-center space-y-1"
                  >
                  <p class="font-label text-label-lg uppercase tracking-wider flex items-center justify-center gap-1.5">
                    <i class="fa-solid fa-ban" aria-hidden="true"></i> Pase Cancelado
                  </p>
                  <p class="font-body text-body-sm opacity-85">Esta orden fue reembolsada y el código QR se encuentra inhabilitado.</p>
                </div>
              }
              <!-- QR Code (kept bg-qr-surface for physical QR scanner contrast) -->
              @if (order()!.status === 'confirmed') {
                <div
                  class="p-4 bg-qr-surface rounded-lg border-2 border-light-outline-variant dark:border-dark-outline-variant shadow-inner print:border-black"
                  >
                  @if (qrDataUrl()) {
                    <img
                      [src]="qrDataUrl()"
                      [alt]="'Código QR de acceso oficial BoletoCoqueto orden ' + order()!.id.substring(0, 8)"
                      class="w-56 h-56 sm:w-64 sm:h-64 rounded-md object-contain"
                      />
                  }
                  @if (!qrDataUrl()) {
                    <div class="w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
                      <tf-spinner size="md" color="primary" />
                    </div>
                  }
                </div>
              }
              <!-- Auth String -->
              <div class="text-center space-y-1">
                <p class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant tracking-widest font-semibold">
                  AUTH: {{ order()!.id.substring(0, 16).toUpperCase() }}
                </p>
                @if (order()!.status === 'confirmed') {
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant print:text-black">
                    Muestra este código QR desde tu pantalla o impreso en el control de acceso del recinto.
                  </p>
                }
              </div>
              <!-- Items Breakdown -->
              <div class="w-full divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-4">
                @for (item of order()!.items; track item) {
                  <div
                    class="py-2.5 flex items-center justify-between text-light-on-surface dark:text-dark-on-surface"
                    >
                    <div class="flex items-center gap-2">
                      <span class="w-6 h-6 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-label-sm tabular-nums font-bold flex items-center justify-center print:bg-slate-200 print:text-black">
                        {{ item.quantity }}
                      </span>
                      <span class="font-body text-body-sm font-semibold">{{ item.ticket_type?.name || 'Localidad' }}</span>
                    </div>
                    <span class="font-mono text-mono-md tabular-nums font-semibold">\${{ item.unit_price | number:'1.2-2' }} c/u</span>
                  </div>
                }
              </div>
              <!-- Financial Summary -->
              <div class="w-full space-y-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-3">
                <div class="flex justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Subtotal</span>
                  <span class="font-mono text-mono-md tabular-nums">\${{ order()!.subtotal | number:'1.2-2' }}</span>
                </div>
                @if (order()!.discount_amount > 0) {
                  <div class="flex justify-between font-body text-body-sm text-light-primary dark:text-dark-primary font-semibold">
                    <span>Descuento</span>
                    <span class="font-mono text-mono-md tabular-nums">-\${{ order()!.discount_amount | number:'1.2-2' }}</span>
                  </div>
                }
                <div class="flex justify-between font-title text-title-lg text-light-on-surface dark:text-dark-on-surface pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <span>Total Pagado</span>
                  <span class="font-mono text-mono-md font-bold tabular-nums text-light-primary dark:text-dark-primary print:text-black">\${{ order()!.total | number:'1.2-2' }} MXN</span>
                </div>
              </div>
            </div>
            <!-- Holder Footer Strip -->
            <div class="px-6 py-4 bg-light-surface dark:bg-dark-surface-container-low border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant print:bg-slate-100">
              <div>
                <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">Titular / Comprador</span>
                <span>{{ order()!.guest_name || order()!.guest_email || 'Invitado' }}</span>
              </div>
              <div class="text-right">
                <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">Fecha de Compra</span>
                <span class="font-mono text-label-sm tabular-nums">{{ order()!.created_at | date:'short' }}</span>
              </div>
            </div>
          </div>
          <!-- Post-Purchase Calendar & Invite Actions -->
          @if (order()!.status === 'confirmed' && order()!.event?.id) {
            <section
              class="p-5 sm:p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-gutter-md print:hidden"
              >
              <div class="flex flex-col gap-1">
                <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
                  Prepara tu asistencia
                </span>
                <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Guarda la fecha e invita a tus amigos
                </h3>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Agrega el show a tu calendario o comparte el enlace oficial del evento (tu código QR permanece privado).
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
                @if (order()!.event?.event_date) {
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
          <!-- Account Conversion Banner for Guest -->
          @if (!auth.user()) {
            <div class="p-6 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface border border-light-outline-variant/30 shadow-sm space-y-4 print:hidden">
              <div class="flex items-center gap-3.5">
                <div class="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center text-lg shrink-0 text-light-tertiary">
                  <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
                </div>
                <div>
                  <h3 class="font-title text-title-lg text-light-inverse-on-surface">¿Quieres guardar todos tus boletos en un solo lugar?</h3>
                  <p class="font-body text-body-sm text-light-inverse-on-surface/80">Crea tu cuenta en BoletoCoqueto para acceder a tus compras cuando quieras.</p>
                </div>
              </div>
              <div class="flex justify-end">
                <a
                  routerLink="/register"
                  [queryParams]="order()!.guest_email ? { email: order()!.guest_email } : null"
                  >
                  <button
                    type="button"
                    class="px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm inline-flex items-center gap-2"
                    >
                    <span>Crear Cuenta Gratis</span>
                    <i class="fa-solid fa-arrow-right text-sm" aria-hidden="true"></i>
                  </button>
                </a>
              </div>
            </div>
          }
          <!-- Action Buttons -->
          <div class="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm print:hidden pt-1">
            @if (order()!.status === 'confirmed' && qrDataUrl()) {
              <button
                type="button"
                (click)="downloadQrCode()"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shadow-sm"
                >
                <i class="fa-solid fa-download" aria-hidden="true"></i>
                <span>Descargar Imagen QR (.png)</span>
              </button>
            }
            @if (order()!.status === 'confirmed') {
              <button
                type="button"
                (click)="printPass()"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg transition-colors"
                >
                <i class="fa-solid fa-print" aria-hidden="true"></i>
                <span>Imprimir / Descargar en PDF</span>
              </button>
            }
            @if (canRequestRefund()) {
              <button
                type="button"
                (click)="openRefundModal()"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 border border-light-error/30 dark:border-dark-error/30 font-label text-label-lg transition-opacity"
                >
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>Solicitar Reembolso</span>
              </button>
            }
          </div>
        </div>
      }
    
      <!-- Refund Request Modal for Guest -->
      @if (showRefundModal()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in print:hidden"
          >
          <div class="relative w-full max-w-md bg-light-surface-container dark:bg-dark-surface-container rounded-xl p-6 sm:p-8 flex flex-col gap-gutter-md shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="closeRefundModal()"
              aria-label="Cerrar modal de reembolso"
              class="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <div class="space-y-1.5">
              <span class="font-label text-label-sm uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30">
                Solicitud Post-Venta
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Solicitar Reembolso</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Orden <span class="font-mono tabular-nums">#{{ order()!.id.substring(0, 8).toUpperCase() }}</span> · Importe: <strong class="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">\${{ order()!.total | number:'1.2-2' }} MXN</strong>
              </p>
            </div>
            <div class="space-y-1.5">
              <label for="publicRefundReasonTextarea" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Describe el motivo de tu solicitud:</label>
              <textarea
                id="publicRefundReasonTextarea"
                [(ngModel)]="refundReason"
                rows="3"
                placeholder="Ej. Cambio de fecha, imprevisto médico, error en la compra..."
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
              ></textarea>
            </div>
            @if (refundError()) {
              <p class="font-body text-body-sm text-light-error dark:text-dark-error font-semibold">
                {{ refundError() }}
              </p>
            }
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="closeRefundModal()"
                [disabled]="isSubmittingRefund()"
                class="px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="submitRefundRequest()"
                [disabled]="isSubmittingRefund()"
                class="px-5 py-2 rounded-md bg-light-error dark:bg-dark-error hover:opacity-90 text-light-on-error dark:text-dark-on-error font-label text-label-lg shadow-sm transition-opacity flex items-center gap-2"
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
    `,
})
export class PublicTicketComponent implements OnInit {
  private readonly route       = inject(ActivatedRoute);
  private readonly supabase    = inject(SupabaseService).client;
  readonly auth                = inject(AuthService);
  private readonly platformId  = inject(PLATFORM_ID);

  readonly isLoading    = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly order        = signal<PublicOrderData | null>(null);
  readonly qrDataUrl    = signal<string | null>(null);

  // Guest Refund Modal state
  private accessToken = '';
  readonly showRefundModal    = signal(false);
  readonly isSubmittingRefund = signal(false);
  readonly refundError        = signal<string | null>(null);
  refundReason = '';

  readonly canRequestRefund = computed(() => {
    const o = this.order();
    if (!o || o.status !== 'confirmed' || o.refund_request || o.checked_in_at) return false;
    const cutoffIso = o.event?.doors_open || o.event?.event_date;
    const cutoff = cutoffIso ? new Date(cutoffIso) : null;
    return !cutoff || cutoff.getTime() > Date.now();
  });

  readonly googleCalendarUrl = computed<string | null>(() => {
    const ev = this.order()?.event;
    if (!ev?.id || !ev.event_date) return null;
    const start = new Date(ev.event_date);
    if (isNaN(start.getTime())) return null;
    const end = new Date(start.getTime() + 120 * 60 * 1000);
    const title = ev.name || ev.title || 'Evento BoletoCoqueto';
    const location = ev.venue?.name || 'Recinto confirmado';
    const eventUrl = `https://boletocoqueto.com/events/${ev.id}`;
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      dates: `${this.formatCalendarDateUtc(start)}/${this.formatCalendarDateUtc(end)}`,
      details: `Boletos oficiales en BoletoCoqueto. Más información del evento: ${eventUrl}`,
      location,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  });

  readonly whatsappInviteUrl = computed<string | null>(() => {
    const ev = this.order()?.event;
    if (!ev?.id) return null;
    const title = ev.name || ev.title || 'este evento';
    const shareUrl = `https://boletocoqueto.com/events/${ev.id}?utm_source=post_purchase&utm_medium=whatsapp`;
    const message = `¡Ya tengo mis boletos para ${title} en BoletoCoqueto! Consigue los tuyos aquí: ${shareUrl}`;
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  });

  async ngOnInit(): Promise<void> {
    const orderId = this.route.snapshot.paramMap.get('orderId');
    const token   = this.route.snapshot.queryParamMap.get('token');

    if (!orderId || !token) {
      this.errorMessage.set('El enlace de acceso al boleto es incompleto o no contiene el token de seguridad.');
      this.isLoading.set(false);
      return;
    }

    this.accessToken = token;
    await this.loadPublicOrder(orderId, token);
  }

  private async loadPublicOrder(orderId: string, token: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const { data, error } = await this.supabase.rpc('get_order_by_access_token', {
        p_order_id: orderId,
        p_token:    token,
      });

      if (error || !data) {
        console.error('get_order_by_access_token error:', error);
        this.errorMessage.set('No fue posible validar el token de acceso o el boleto ya no existe.');
      } else {
        const orderData = data as PublicOrderData;
        this.order.set(orderData);

        if (orderData.status === 'confirmed' && isPlatformBrowser(this.platformId)) {
          const payload = orderData.qr_token || `TICKETFLOW-AUTH-${orderData.id}`;
          const url = await generateQrDataUrl(payload, 400);
          this.qrDataUrl.set(url);
        }
      }
    } catch (err: unknown) {
      console.error('loadPublicOrder error:', err);
      this.errorMessage.set('Ocurrió un error inesperado al consultar la información del boleto.');
    } finally {
      this.isLoading.set(false);
    }
  }

  openRefundModal(): void {
    this.refundReason = '';
    this.refundError.set(null);
    this.showRefundModal.set(true);
  }

  closeRefundModal(): void {
    this.showRefundModal.set(false);
    this.refundError.set(null);
  }

  async submitRefundRequest(): Promise<void> {
    const o = this.order();
    if (!o) return;

    const reason = this.refundReason.trim();
    if (reason.length < 5) {
      this.refundError.set('Por favor describe el motivo con al menos 5 caracteres.');
      return;
    }

    this.isSubmittingRefund.set(true);
    this.refundError.set(null);

    try {
      const { data, error } = await this.supabase.rpc('request_order_refund', {
        p_order_id:     o.id,
        p_reason:       reason,
        p_access_token: this.accessToken,
      });

      if (error) {
        this.refundError.set(error.message || 'Error al enviar la solicitud de reembolso.');
        return;
      }

      const res = data as { success: boolean; error?: string };
      if (!res?.success) {
        this.refundError.set(res?.error || 'No fue posible registrar la solicitud.');
        return;
      }

      this.closeRefundModal();
      await this.loadPublicOrder(o.id, this.accessToken);
    } catch (err: unknown) {
      this.refundError.set(err instanceof Error ? err.message : 'Error inesperado al solicitar reembolso.');
    } finally {
      this.isSubmittingRefund.set(false);
    }
  }

  downloadIcs(): void {
    const ev = this.order()?.event;
    if (!ev?.id || !ev.event_date || !isPlatformBrowser(this.platformId)) return;

    const start = new Date(ev.event_date);
    if (isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + 120 * 60 * 1000);
    const title = ev.name || ev.title || 'Evento BoletoCoqueto';
    const location = ev.venue?.name || 'Recinto confirmado';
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

  downloadQrCode(): void {
    const dataUrl = this.qrDataUrl();
    const o = this.order();
    if (!dataUrl || !o || !isPlatformBrowser(this.platformId)) return;

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `boleto-qr-${o.id.substring(0, 8).toUpperCase()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  printPass(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.print();
    }
  }
}

