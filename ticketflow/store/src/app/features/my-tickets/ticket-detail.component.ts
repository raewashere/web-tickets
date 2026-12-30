import {
  Component,
  OnInit,
  inject,
  signal,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MyTicketsService } from './my-tickets.service';
import { AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations, RefundRequest } from '@ticketflow/models';
import { generateQrDataUrl } from '../../shared/utils/qr.utils';
import { ButtonComponent, BadgeComponent, SpinnerComponent, BrandLogoComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-ticket-detail',
  standalone: true,
  imports: [FormsModule, RouterModule, ButtonComponent, BadgeComponent, SpinnerComponent, BrandLogoComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <div class="max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-gutter-lg print:py-0 print:px-0 print:max-w-full">
    
      <!-- Back nav & Print Button (hidden when printing) -->
      <div class="flex flex-wrap items-center justify-between gap-gutter-sm print:hidden">
        <a
          routerLink="/my-tickets"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline transition-colors"
          >
          <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i> Volver a Mis Boletos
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
    
      <!-- Toast Feedback Message -->
      @if (feedbackMessage()) {
        <div
          class="p-4 rounded-xl flex items-center justify-between transition-all print:hidden"
          [ngClass]="feedbackType() === 'success' ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 text-light-on-tertiary-container dark:text-dark-on-tertiary-container' : 'bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container'"
          >
          <div class="flex items-center gap-3 font-body text-body-sm font-semibold">
            <i class="fa-solid" [ngClass]="feedbackType() === 'success' ? 'fa-circle-check' : 'fa-triangle-exclamation text-light-error dark:text-dark-error'" aria-hidden="true"></i>
            <span>{{ feedbackMessage() }}</span>
          </div>
          <button
            type="button"
            (click)="feedbackMessage.set(null)"
            aria-label="Cerrar notificación"
            class="font-label text-label-sm px-2 py-1 rounded-md hover:bg-black/5"
            >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Loading -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center gap-3 print:hidden">
          <tf-spinner size="lg" color="primary" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando boleto...</p>
        </div>
      }
    
      <!-- Not found -->
      @if (!isLoading() && !order()) {
        <div class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3 print:hidden">
          <i class="fa-solid fa-ticket text-4xl text-light-on-surface-variant/40 dark:text-dark-on-surface-variant/40 block" aria-hidden="true"></i>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No se encontró la orden solicitada.</p>
          <a routerLink="/my-tickets">
            <tf-button variant="primary" size="sm">Ver Mis Boletos</tf-button>
          </a>
        </div>
      }
    
      <!-- Content -->
      @if (!isLoading() && order()) {
        <div class="flex flex-col gap-gutter-lg">
          <!-- Order header -->
          <div class="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <p class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Orden #{{ order()!.id.substring(0, 8).toUpperCase() }}
              </p>
              <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{{ order()!.events?.name }}</h1>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                <i class="fa-solid fa-location-dot mr-1 text-light-primary dark:text-dark-primary" aria-hidden="true"></i> {{ order()!.events?.venues?.name }}
                &nbsp;·&nbsp;
                <i class="fa-regular fa-calendar mr-1 text-light-primary dark:text-dark-primary" aria-hidden="true"></i> {{ order()!.events?.event_date | date:'mediumDate' }}
              </p>
            </div>
            <!-- Status Badge -->
            <div>
              @if (order()!.status === 'refunded') {
                <span
                  class="inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30"
                  >
                  <i class="fa-solid fa-money-bill-transfer mr-1" aria-hidden="true"></i> Reembolsado
                </span>
              }
              @if (order()!.status === 'confirmed' && currentRefund?.status === 'pending') {
                <span
                  class="inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                  <i class="fa-solid fa-clock mr-1" aria-hidden="true"></i> En Revisión de Reembolso
                </span>
              }
              @if (order()!.status === 'confirmed' && currentRefund?.status === 'rejected') {
                <span
                  class="inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                  <i class="fa-solid fa-circle-xmark mr-1" aria-hidden="true"></i> Reembolso Rechazado
                </span>
              }
              @if (order()!.status === 'confirmed' && !currentRefund && checkedInAt) {
                <span
                  class="inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-label-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i> Boleto Utilizado
                </span>
              }
              @if (order()!.status === 'confirmed' && !currentRefund && !checkedInAt) {
                <tf-badge variant="success">
                  Confirmada
                </tf-badge>
              }
            </div>
          </div>
          <!-- Refund Status Notice Banner -->
          @if (currentRefund) {
            <div
              class="p-4 rounded-xl font-body text-body-sm space-y-1.5 print:hidden"
          [ngClass]="{
            'bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-secondary-container dark:text-dark-on-secondary-container': currentRefund.status === 'pending',
            'bg-light-tertiary-container dark:bg-dark-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 text-light-on-tertiary-container dark:text-dark-on-tertiary-container': currentRefund.status === 'approved' || order()!.status === 'refunded',
            'bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container': currentRefund.status === 'rejected'
          }"
              >
              <div class="flex flex-wrap items-center justify-between gap-2 font-label text-label-lg">
                <span>
                  @if (currentRefund.status === 'pending') {
                    <i class="fa-solid fa-clock mr-1" aria-hidden="true"></i> Tu solicitud de reembolso está en revisión
                  }
                  @if (currentRefund.status === 'approved' || order()!.status === 'refunded') {
                    <i class="fa-solid fa-circle-check mr-1" aria-hidden="true"></i> Reembolso completado con éxito
                  }
                  @if (currentRefund.status === 'rejected') {
                    <i class="fa-solid fa-circle-xmark mr-1" aria-hidden="true"></i> Solicitud de reembolso rechazada
                  }
                </span>
                <span class="font-mono text-label-sm tabular-nums opacity-80">{{ currentRefund.created_at | date:'medium' }}</span>
              </div>
              <p class="opacity-90">
                <strong>Motivo registrado:</strong> {{ currentRefund.reason }}
              </p>
              @if (currentRefund.admin_notes) {
                <p class="italic opacity-90">
                  <strong>Respuesta de administración:</strong> "{{ currentRefund.admin_notes }}"
                </p>
              }
            </div>
          }
          <!-- QR Pass Card (Boarding Pass Layout) -->
          <div
            class="rounded-xl border bg-light-surface-container dark:bg-dark-surface-container shadow-sm overflow-hidden print:bg-white print:shadow-none print:border-2"
            [ngClass]="order()!.status === 'refunded' ? 'border-light-error/40 dark:border-dark-error/40 opacity-90' : 'border-light-outline-variant dark:border-dark-outline-variant print:border-black'"
            >
            <!-- Dark header strip -->
            <div
              class="px-6 py-4 flex items-center justify-between gap-4"
              [ngClass]="order()!.status === 'refunded' ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error' : 'bg-light-inverse-surface text-light-inverse-on-surface print:bg-black'"
              >
              <div>
                <span class="font-label text-label-sm uppercase tracking-wider text-light-tertiary block">
                  {{ order()!.status === 'refunded' ? 'Boleto Inválido / Cancelado' : 'Pase de Acceso Oficial' }}
                </span>
                <span class="font-title text-title-lg leading-tight">
                  {{ order()!.events?.name }}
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
            <!-- QR area -->
            <div class="p-6 sm:p-8 flex flex-col items-center gap-5 relative">
              <!-- If Refunded Banner Overlay -->
              @if (order()!.status === 'refunded') {
                <div
                  class="w-full p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container text-center space-y-1"
                  >
                  <p class="font-label text-label-lg uppercase tracking-wider flex items-center justify-center gap-1.5"><i class="fa-solid fa-ban" aria-hidden="true"></i> Este pase ha sido reembolsado y cancelado</p>
                  <p class="font-body text-body-sm opacity-85">No es válido para el acceso al recinto.</p>
                </div>
              }
              <!-- QR canvas image (kept bg-qr-surface for physical QR scanner contrast) -->
              @if (order()!.status === 'confirmed') {
                <div
                  class="p-4 bg-qr-surface rounded-lg border-2 border-light-outline-variant dark:border-dark-outline-variant shadow-inner print:border-black"
                  >
                  @if (qrDataUrl()) {
                    <img
                      [src]="qrDataUrl()"
                      [alt]="'Código QR de validación y acceso oficial para orden ' + (order()?.id?.substring(0, 8) || '')"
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
              <!-- Auth code -->
              <div class="text-center space-y-1">
                <p class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant tracking-widest font-semibold">
                  AUTH: {{ order()!.id.substring(0, 16).toUpperCase() }}
                </p>
                @if (order()!.status === 'confirmed') {
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant print:text-black">
                    Presenta este QR en la entrada del recinto desde tu celular o impreso para validar tu acceso.
                  </p>
                }
              </div>
              <!-- Ticket breakdown -->
              <div class="w-full divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-4">
                @for (item of order()!.order_items; track item) {
                  <div
                    class="py-2.5 flex items-center justify-between text-light-on-surface dark:text-dark-on-surface"
                    >
                    <div class="flex items-center gap-2">
                      <span class="w-6 h-6 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-label-sm tabular-nums font-bold flex items-center justify-center print:bg-gray-200 print:text-black">
                        {{ item.quantity }}
                      </span>
                      <span class="font-body text-body-sm font-semibold">{{ item.ticket_types?.name }}</span>
                      <span class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ item.ticket_types?.sku }}</span>
                    </div>
                    <span class="font-mono text-mono-md tabular-nums font-semibold">\${{ item.unit_price | number:'1.2-2' }} c/u</span>
                  </div>
                }
              </div>
              <!-- Totals -->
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
                  <span>Total {{ order()!.status === 'refunded' ? 'reembolsado' : 'pagado' }}</span>
                  <span class="font-mono text-mono-md font-bold tabular-nums text-light-primary dark:text-dark-primary print:text-black">\${{ order()!.total | number:'1.2-2' }} MXN</span>
                </div>
              </div>
            </div>
            <!-- Holder strip -->
            <div class="px-6 py-4 bg-light-surface dark:bg-dark-surface-container-low border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant print:bg-gray-100">
              <div>
                <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">Titular del boleto</span>
                <span>{{ auth.user()?.user_metadata?.['full_name'] || auth.user()?.email }}</span>
              </div>
              <div class="text-right">
                <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">Método de pago</span>
                <span class="capitalize">{{ order()!.payment_provider }}</span>
              </div>
            </div>
          </div>
          <!-- Action Bar & Buttons -->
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
                <span>Imprimir / Guardar en PDF</span>
              </button>
            }
            @if (canRequestRefund()) {
              <button
                type="button"
                (click)="showRefundModal.set(true)"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-error-container dark:bg-dark-error-container hover:opacity-90 text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-label text-label-lg transition-opacity"
                >
                <i class="fa-solid fa-money-bill-transfer" aria-hidden="true"></i>
                <span>Solicitar Reembolso</span>
              </button>
            }
          </div>
          @if (order()!.status === 'confirmed') {
            <p class="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant print:hidden">
              <i class="fa-regular fa-lightbulb text-light-primary dark:text-dark-primary mr-1" aria-hidden="true"></i> Puedes descargar el código QR o tomar captura de pantalla para acceder sin internet.
            </p>
          }
        </div>
      }
    
      <!-- Refund Request Modal -->
      @if (showRefundModal()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in print:hidden"
          >
          <div class="relative w-full max-w-lg bg-light-surface-container dark:bg-dark-surface-container rounded-xl p-6 sm:p-8 flex flex-col gap-gutter-md shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <!-- Close Button -->
            <button
              type="button"
              (click)="closeRefundModal()"
              aria-label="Cerrar modal de reembolso"
              class="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Header -->
            <div class="space-y-1">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-error dark:text-dark-error block">
                Garantía y Devolución
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Solicitar Reembolso
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Orden <span class="font-mono tabular-nums">#{{ order()!.id.substring(0, 8).toUpperCase() }}</span> · Total: <strong class="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">\${{ order()!.total | number:'1.2-2' }} MXN</strong>
              </p>
            </div>
            <!-- Notice Alert -->
            <div class="p-4 rounded-lg bg-light-secondary-container/70 dark:bg-dark-secondary-container/60 border border-light-outline-variant dark:border-dark-outline-variant space-y-1">
              <p class="font-label text-label-lg flex items-center gap-1.5 text-light-on-secondary-container dark:text-dark-on-secondary-container">
                <i class="fa-solid fa-triangle-exclamation text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Políticas de Devolución:
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tu solicitud será evaluada por la administración. Una vez aprobado, el importe se reintegrará y los boletos quedarán inválidos de forma permanente.
              </p>
            </div>
            <!-- Form -->
            <div class="space-y-4">
              <div class="space-y-1.5">
                <label for="refundCategorySelect" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Categoría del Motivo:</label>
                <select
                  id="refundCategorySelect"
                  [(ngModel)]="refundCategory"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  >
                  <option value="Cancelación de planes personales">Cancelación de planes personales</option>
                  <option value="Error en la compra o cantidad de boletos">Error en la compra o duplicidad</option>
                  <option value="Imprevisto médico o de fuerza mayor">Imprevisto médico o de fuerza mayor</option>
                  <option value="Inconformidad o cambio en el evento">Inconformidad o cambio en el evento</option>
                  <option value="Otro motivo">Otro motivo</option>
                </select>
              </div>
              <div class="space-y-1.5">
                <label for="refundDetailsTextarea" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Explica brevemente tu caso (mínimo 5 caracteres):</label>
                <textarea
                  id="refundDetailsTextarea"
                  [(ngModel)]="refundDetails"
                  rows="3"
                  placeholder="Por favor describe detalladamente la razón de tu solicitud de reembolso..."
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
                ></textarea>
              </div>
              <!-- Error in modal -->
              @if (refundError()) {
                <p class="font-body text-body-sm text-light-error dark:text-dark-error font-semibold">
                  {{ refundError() }}
                </p>
              }
            </div>
            <!-- Actions -->
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="closeRefundModal()"
                [disabled]="isSubmittingRefund()"
                class="px-4 py-2.5 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="submitRefundRequest()"
                [disabled]="isSubmittingRefund()"
                class="px-5 py-2.5 rounded-md bg-light-error dark:bg-dark-error hover:opacity-90 text-light-on-error dark:text-dark-on-error font-label text-label-lg shadow-sm transition-opacity flex items-center gap-2"
                >
                @if (isSubmittingRefund()) {
                  <tf-spinner size="sm" color="white" />
                }
                <span>{{ isSubmittingRefund() ? 'Enviando...' : 'Confirmar Solicitud' }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class TicketDetailComponent implements OnInit {
  private readonly route           = inject(ActivatedRoute);
  private readonly myTicketsService = inject(MyTicketsService);
  readonly auth                    = inject(AuthService);
  private readonly platformId      = inject(PLATFORM_ID);

  readonly isLoading  = signal(true);
  readonly order      = signal<OrderWithRelations | null>(null);
  readonly qrDataUrl  = signal<string | null>(null);

  // Refund State
  readonly showRefundModal = signal(false);
  readonly isSubmittingRefund = signal(false);
  readonly refundError = signal<string | null>(null);
  refundCategory = 'Cancelación de planes personales';
  refundDetails = '';

  // Toast feedback
  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  get currentRefund(): RefundRequest | null {
    const o = this.order();
    if (!o?.refund_requests) return null;
    if (Array.isArray(o.refund_requests)) {
      return o.refund_requests[0] || null;
    }
    return o.refund_requests as RefundRequest;
  }

  get checkedInAt(): string | null {
    const o = this.order();
    if (!o) return null;
    return (o as OrderWithRelations & { checked_in_at?: string | null }).checked_in_at ?? null;
  }

  canRequestRefund(): boolean {
    const o = this.order();
    if (!o || o.status !== 'confirmed') return false;
    if (this.checkedInAt) return false;
    if (this.currentRefund) return false;
    const cutoffIso = o.events?.doors_open || o.events?.event_date;
    if (!cutoffIso) return false;
    return new Date(cutoffIso).getTime() > Date.now();
  }

  async ngOnInit(): Promise<void> {
    await this.loadOrderDetail();
  }

  private async loadOrderDetail(): Promise<void> {
    const orderId = this.route.snapshot.paramMap.get('orderId');
    if (!orderId) { this.isLoading.set(false); return; }

    try {
      const userId = this.auth.user()?.id;
      if (!userId) { this.isLoading.set(false); return; }

      const orders = await this.myTicketsService.getMyOrders(userId);
      const found  = orders.find((o) => o.id === orderId) ?? null;
      this.order.set(found);

      // Generate QR locally if in browser and order is confirmed
      if (found && found.status === 'confirmed' && isPlatformBrowser(this.platformId)) {
        const qrToken = (found as OrderWithRelations & { qr_token?: string | null }).qr_token;
        const payload = qrToken || `TICKETFLOW-AUTH-${found.id}`;
        const url = await generateQrDataUrl(payload, 400);
        this.qrDataUrl.set(url);
      }
    } catch (err) {
      console.error('TicketDetail error:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  printPass(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.print();
    }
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

  closeRefundModal(): void {
    this.showRefundModal.set(false);
    this.refundError.set(null);
  }

  async submitRefundRequest(): Promise<void> {
    const o = this.order();
    if (!o) return;

    const reason = this.refundDetails.trim()
      ? `[${this.refundCategory}] ${this.refundDetails.trim()}`
      : `[${this.refundCategory}] Solicitud de reembolso por parte del usuario.`;

    if (reason.length < 5) {
      this.refundError.set('Por favor describe tu motivo con al menos 5 caracteres.');
      return;
    }

    this.isSubmittingRefund.set(true);
    this.refundError.set(null);

    try {
      const res = await this.myTicketsService.requestRefund(o.id, reason);
      if (res.success) {
        this.closeRefundModal();
        this.feedbackType.set('success');
        this.feedbackMessage.set('Solicitud de reembolso enviada con éxito.');
        await this.loadOrderDetail();
      } else {
        this.refundError.set(res.error || 'No se pudo procesar la solicitud.');
      }
    } catch (err: any) {
      this.refundError.set(err.message || 'Ocurrió un error inesperado.');
    } finally {
      this.isSubmittingRefund.set(false);
    }
  }
}

