import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RefundsService } from './refunds.service';
import { AuthService } from '@ticketflow/data-access';
import type { RefundRequestWithRelations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

type RefundFilter = 'all' | 'pending' | 'approved' | 'rejected';

@Component({
  selector: 'app-refund-list',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container dark:text-dark-on-primary-container bg-light-primary-container dark:bg-dark-primary-container px-3 py-0.5 rounded-full inline-block mb-2">
            Gestión de Post-Venta
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Solicitudes de Reembolso
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Revisa el estado de las solicitudes de devolución de boletos con reintegro automático de stock y cancelación de accesos.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadRefundRequests()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto"
          >
          <i class="fa-solid fa-rotate-right" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Lista</span>
        </button>
      </div>
    
      <!-- Feedback Banner -->
      @if (feedbackMessage()) {
        <div
          class="p-4 rounded-xl flex items-center justify-between gap-3"
        [ngClass]="feedbackType() === 'success'
          ? 'bg-light-tertiary-container text-light-on-tertiary-container'
          : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
          >
          <div class="flex items-center gap-2.5 font-body text-body-sm">
            <i [class]="feedbackType() === 'success' ? 'fa-solid fa-circle-check' : 'fa-solid fa-triangle-exclamation'" aria-hidden="true"></i>
            <span>{{ feedbackMessage() }}</span>
          </div>
          <button
            type="button"
            (click)="feedbackMessage.set(null)"
            class="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/10 transition-colors"
            >
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Stats Cards Row -->
      <section aria-label="Resumen de reembolsos" class="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        <!-- Total -->
        <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">Total Solicitudes</span>
          <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ requests().length }}</p>
          <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Histórico recibido</span>
        </article>
    
        <!-- Pending -->
        <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Pendientes</span>
            <i class="fa-regular fa-clock text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">{{ countPending() }}</p>
          <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Requieren resolución</span>
        </article>
    
        <!-- Approved -->
        <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Aprobadas</span>
            <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">{{ countApproved() }}</p>
          <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Stock restablecido</span>
        </article>
    
        <!-- Rejected -->
        <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Rechazadas</span>
            <i class="fa-solid fa-circle-xmark text-light-error dark:text-dark-error" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-error dark:text-dark-error tabular-nums">{{ countRejected() }}</p>
          <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos vigentes</span>
        </article>
    
        <!-- Total Refunded Amount -->
        <article class="col-span-2 lg:col-span-1 p-5 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface flex flex-col gap-1.5">
          <span class="font-label text-label-sm text-light-inverse-on-surface/75 block">Monto Reembolsado</span>
          <p class="font-mono text-headline-md font-bold text-light-tertiary tabular-nums">\${{ totalRefundedAmount() | number:'1.2-2' }}</p>
          <span class="font-label text-xs text-light-inverse-on-surface/75">MXN devueltos</span>
        </article>
      </section>
    
      <!-- Filters & Search Bar -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <!-- Search Input -->
        <div class="w-full md:max-w-md relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            placeholder="Buscar por cliente, correo, orden o evento..."
            class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
        </div>
    
        <!-- Filter tabs -->
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedFilter.set('all')"
            [ngClass]="selectedFilter() === 'all'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Todas ({{ requests().length }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('pending')"
            [ngClass]="selectedFilter() === 'pending'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors inline-flex items-center gap-1.5"
            >
            <span>Pendientes</span>
            <span>({{ countPending() }})</span>
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('approved')"
            [ngClass]="selectedFilter() === 'approved'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Aprobadas ({{ countApproved() }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('rejected')"
            [ngClass]="selectedFilter() === 'rejected'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Rechazadas ({{ countRejected() }})
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando solicitudes de reembolso...</p>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredRequests().length === 0) {
        <div
          class="py-16 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-8 space-y-3"
          >
          <span class="text-4xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-money-bill-transfer" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay solicitudes para mostrar</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm mx-auto">
            No se encontraron solicitudes de reembolso con los filtros de búsqueda actuales.
          </p>
        </div>
      }
    
      <!-- Table of Refund Requests -->
      @if (!isLoading() && filteredRequests().length > 0) {
        <div
          class="overflow-hidden rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-xs border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="p-3.5 pl-5">Orden / Solicitud</th>
                  <th class="p-3.5">Cliente</th>
                  <th class="p-3.5">Evento</th>
                  <th class="p-3.5">Monto</th>
                  <th class="p-3.5">Motivo</th>
                  <th class="p-3.5">Estado</th>
                  <th class="p-3.5">Fecha</th>
                  <th class="p-3.5 pr-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (req of filteredRequests(); track req) {
                  <tr
                    class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                    >
                    <!-- Order ID -->
                    <td class="p-3.5 pl-5 font-mono tabular-nums">
                      <span class="font-bold text-light-on-surface dark:text-dark-on-surface">#{{ req.order_id.substring(0, 8).toUpperCase() }}</span>
                      <span class="block text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ req.id.substring(0, 8) }}</span>
                    </td>
                    <!-- Customer -->
                    <td class="p-3.5">
                      <div class="font-label text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface">{{ req.customer_name || 'Cliente' }}</div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ req.customer_email || 'Sin correo' }}</div>
                    </td>
                    <!-- Event -->
                    <td class="p-3.5">
                      <div class="font-label text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">{{ req.event_name || 'Evento' }}</div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ req.artist_name }} · <span class="font-mono tabular-nums">{{ req.event_date | date:'shortDate' }}</span></div>
                    </td>
                    <!-- Amount -->
                    <td class="p-3.5 font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                      \${{ req.amount | number:'1.2-2' }} MXN
                    </td>
                    <!-- Reason -->
                    <td class="p-3.5 max-w-xs">
                      <p class="truncate text-light-on-surface-variant dark:text-dark-on-surface-variant" [title]="req.reason">
                        {{ req.reason }}
                      </p>
                    </td>
                    <!-- Status Badge -->
                    <td class="p-3.5">
                      @if (req.status === 'pending') {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"
                          >
                          <i class="fa-regular fa-clock text-[10px]" aria-hidden="true"></i> Pendiente
                        </span>
                      }
                      @if (req.status === 'approved') {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs bg-light-tertiary-container text-light-on-tertiary-container"
                          >
                          <i class="fa-solid fa-check text-[10px]" aria-hidden="true"></i> Aprobada
                        </span>
                      }
                      @if (req.status === 'rejected') {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                          >
                          <i class="fa-solid fa-xmark text-[10px]" aria-hidden="true"></i> Rechazada
                        </span>
                      }
                    </td>
                    <!-- Date -->
                    <td class="p-3.5 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {{ req.created_at | date:'short' }}
                    </td>
                    <!-- Actions -->
                    <td class="p-3.5 pr-5 text-right whitespace-nowrap">
                      @if (req.status === 'pending' && auth.isAdmin()) {
                        <div class="inline-flex items-center gap-1.5 mr-1.5">
                          <button
                            type="button"
                            (click)="openProcessModal(req, true)"
                            class="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                            title="Aprobar Reembolso"
                            >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            (click)="openProcessModal(req, false)"
                            class="px-3 py-1.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
                            title="Rechazar Reembolso"
                            >
                            Rechazar
                          </button>
                        </div>
                      }
                      @if (req.status !== 'pending' || !auth.isAdmin()) {
                        <button
                          type="button"
                          (click)="openDetailModal(req)"
                          class="px-3 py-1.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors"
                          >
                          Ver Detalles
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Action Modal (Approve / Reject) -->
      @if (activeModalRequest()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          >
          <div class="relative w-full max-w-md bg-light-surface-container dark:bg-dark-surface-container rounded-xl p-6 sm:p-8 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="closeModal()"
              class="absolute top-4 right-4 w-8 h-8 rounded-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Modal Title -->
            <div class="space-y-1">
              <span
                class="font-label text-label-sm uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block"
              [ngClass]="modalIsApproval()
                ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
                >
                {{ modalIsApproval() ? 'Aprobación de Reembolso' : 'Rechazo de Reembolso' }}
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {{ modalIsApproval() ? '¿Confirmar Aprobación?' : '¿Confirmar Rechazo?' }}
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Orden <span class="font-mono font-bold">#{{ activeModalRequest()!.order_id.substring(0, 8).toUpperCase() }}</span> · Cliente: <strong class="text-light-on-surface dark:text-dark-on-surface">{{ activeModalRequest()!.customer_name }}</strong>
              </p>
            </div>
            <!-- Alert summary -->
            <div
              class="p-4 rounded-lg text-xs space-y-1"
            [ngClass]="modalIsApproval()
              ? 'bg-light-tertiary-container/70 text-light-on-tertiary-container'
              : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
              >
              <p class="font-label text-label-sm font-bold flex items-center gap-1.5">
                <i [class]="modalIsApproval() ? 'fa-solid fa-bolt' : 'fa-solid fa-triangle-exclamation'" aria-hidden="true"></i>
                <span>{{ modalIsApproval() ? 'Al aprobar esta solicitud:' : 'Al rechazar esta solicitud:' }}</span>
              </p>
              <ul class="list-disc list-inside space-y-0.5 font-body text-xs">
                @if (modalIsApproval()) {
                  <li>Se reembolsará el pago en PayPal y la orden pasará a <strong>reembolsada</strong>.</li>
                }
                @if (modalIsApproval()) {
                  <li>El stock de boletos se reintegrará automáticamente.</li>
                }
                @if (modalIsApproval()) {
                  <li>Los códigos QR de acceso quedarán invalidados permanentemente.</li>
                }
                @if (!modalIsApproval()) {
                  <li>La orden se mantendrá confirmada y los boletos válidos.</li>
                }
                @if (!modalIsApproval()) {
                  <li>El cliente verá la razón del rechazo en su boleto.</li>
                }
              </ul>
            </div>
            <!-- Customer Reason -->
            <div class="p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface space-y-0.5">
              <span class="font-label text-label-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Motivo del Cliente:</span>
              <p class="italic">"{{ activeModalRequest()!.reason }}"</p>
            </div>
            <!-- Admin Notes -->
            <div class="space-y-1.5">
              <label for="refundAdminNotesTextarea" class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">
                {{ modalIsApproval() ? 'Nota administrativa (opcional):' : 'Motivo del rechazo para el cliente (opcional):' }}
              </label>
              <textarea
                id="refundAdminNotesTextarea"
                [(ngModel)]="modalAdminNotes"
                rows="2"
                placeholder="Escribe notas adicionales o justificación..."
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
              ></textarea>
            </div>
            <!-- Error Feedback -->
            @if (modalError()) {
              <p class="font-body text-xs text-light-error dark:text-dark-error font-bold">
                {{ modalError() }}
              </p>
            }
            <!-- Actions -->
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="closeModal()"
                [disabled]="isProcessing()"
                class="px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmProcessRefund()"
                [disabled]="isProcessing()"
                class="px-5 py-2 rounded-md font-label text-label-lg font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-2 disabled:opacity-50"
              [ngClass]="modalIsApproval()
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
                >
                @if (isProcessing()) {
                  <tf-spinner size="sm" color="white" />
                }
                <span>{{ isProcessing() ? 'Procesando...' : (modalIsApproval() ? 'Aprobar y Devolver' : 'Rechazar Solicitud') }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    
      <!-- Detail Modal (Read Only) -->
      @if (detailModalRequest()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          >
          <div class="relative w-full max-w-lg bg-light-surface-container dark:bg-dark-surface-container rounded-xl p-6 sm:p-8 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="detailModalRequest.set(null)"
              class="absolute top-4 right-4 w-8 h-8 rounded-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Header -->
            <div class="space-y-1">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container dark:text-dark-on-primary-container bg-light-primary-container dark:bg-dark-primary-container px-2.5 py-0.5 rounded-full inline-block">
                Detalle de Solicitud
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Orden #{{ detailModalRequest()!.order_id.substring(0, 8).toUpperCase() }}
              </h3>
              <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Solicitud ID: <span class="font-mono">{{ detailModalRequest()!.id }}</span>
              </p>
            </div>
            <!-- Info Grid -->
            <div class="grid grid-cols-2 gap-3 text-xs bg-light-surface dark:bg-dark-surface-container-low p-4 rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
              <div>
                <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Cliente</span>
                <p class="font-label text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface">{{ detailModalRequest()!.customer_name }}</p>
                <p class="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ detailModalRequest()!.customer_email }}</p>
              </div>
              <div>
                <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Evento</span>
                <p class="font-label text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface">{{ detailModalRequest()!.event_name }}</p>
                <p class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">{{ detailModalRequest()!.event_date | date:'mediumDate' }}</p>
              </div>
              <div>
                <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Importe</span>
                <p class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">\${{ detailModalRequest()!.amount | number:'1.2-2' }} MXN</p>
              </div>
              <div>
                <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Estado Actual</span>
                <span
                  class="inline-flex items-center gap-1 font-label text-label-sm font-bold"
                [ngClass]="detailModalRequest()!.status === 'approved'
                  ? 'text-light-primary dark:text-dark-primary'
                  : (detailModalRequest()!.status === 'pending'
                    ? 'text-light-on-secondary-container dark:text-dark-on-secondary-container'
                    : 'text-light-error dark:text-dark-error')"
                  >
                  <i [class]="detailModalRequest()!.status === 'approved' ? 'fa-solid fa-check text-[10px]' : (detailModalRequest()!.status === 'pending' ? 'fa-regular fa-clock text-[10px]' : 'fa-solid fa-xmark text-[10px]')" aria-hidden="true"></i>
                  <span>{{ detailModalRequest()!.status === 'approved' ? 'Aprobada' : (detailModalRequest()!.status === 'pending' ? 'Pendiente' : 'Rechazada') }}</span>
                </span>
              </div>
            </div>
            <!-- Reason & Notes -->
            <div class="space-y-3 text-xs">
              <div class="p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Motivo enviado por el cliente:</span>
                <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-1">{{ detailModalRequest()!.reason }}</p>
                <span class="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums block mt-2">Enviado: {{ detailModalRequest()!.created_at | date:'medium' }}</span>
              </div>
              @if (detailModalRequest()!.admin_notes) {
                <div class="p-3.5 rounded-lg bg-light-secondary-container/70 dark:bg-dark-secondary-container/50 border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                  <span class="font-label text-[10px] uppercase text-light-on-secondary-container dark:text-dark-on-secondary-container block">Respuesta / Notas del Administrador:</span>
                  <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-1">{{ detailModalRequest()!.admin_notes }}</p>
                  @if (detailModalRequest()!.reviewed_at) {
                    <span class="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums block mt-2">
                      Revisado: {{ detailModalRequest()!.reviewed_at | date:'medium' }}
                    </span>
                  }
                </div>
              }
            </div>
            <!-- Close -->
            <div class="text-right pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="detailModalRequest.set(null)"
                class="px-5 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class RefundListComponent implements OnInit {
  private readonly refundsService = inject(RefundsService);
  readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly requests = signal<RefundRequestWithRelations[]>([]);
  readonly selectedFilter = signal<RefundFilter>('all');
  searchQuery = '';

  // Processing Modal
  readonly activeModalRequest = signal<RefundRequestWithRelations | null>(null);
  readonly modalIsApproval = signal(true);
  modalAdminNotes = '';
  readonly isProcessing = signal(false);
  readonly modalError = signal<string | null>(null);

  // Detail Modal
  readonly detailModalRequest = signal<RefundRequestWithRelations | null>(null);

  // Toast
  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  // Stats computed
  readonly countPending = computed(() => this.requests().filter((r) => r.status === 'pending').length);
  readonly countApproved = computed(() => this.requests().filter((r) => r.status === 'approved').length);
  readonly countRejected = computed(() => this.requests().filter((r) => r.status === 'rejected').length);
  readonly totalRefundedAmount = computed(() =>
    this.requests()
      .filter((r) => r.status === 'approved')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
  );

  readonly filteredRequests = computed(() => {
    let list = this.requests();
    const filter = this.selectedFilter();

    if (filter !== 'all') {
      list = list.filter((r) => r.status === filter);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.order_id.toLowerCase().includes(q) ||
          r.customer_email?.toLowerCase().includes(q) ||
          r.customer_name?.toLowerCase().includes(q) ||
          r.event_name?.toLowerCase().includes(q) ||
          r.artist_name?.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q)
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadRefundRequests();
  }

  async loadRefundRequests(): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.refundsService.getRefundRequests();
      this.requests.set(data);
    } catch (err: any) {
      console.error('Error loading refunds:', err);
      this.feedbackType.set('error');
      this.feedbackMessage.set(err.message || 'Error al cargar las solicitudes de reembolso.');
    } finally {
      this.isLoading.set(false);
    }
  }

  openProcessModal(req: RefundRequestWithRelations, isApproval: boolean): void {
    this.activeModalRequest.set(req);
    this.modalIsApproval.set(isApproval);
    this.modalAdminNotes = '';
    this.modalError.set(null);
  }

  closeModal(): void {
    this.activeModalRequest.set(null);
    this.modalError.set(null);
  }

  openDetailModal(req: RefundRequestWithRelations): void {
    this.detailModalRequest.set(req);
  }

  async confirmProcessRefund(): Promise<void> {
    const req = this.activeModalRequest();
    if (!req) return;

    this.isProcessing.set(true);
    this.modalError.set(null);

    try {
      const res = await this.refundsService.processRefund(
        req.id,
        this.modalIsApproval(),
        this.modalAdminNotes
      );

      if (res.success) {
        this.closeModal();
        this.feedbackType.set('success');
        this.feedbackMessage.set(
          this.modalIsApproval()
            ? `Reembolso para orden #${req.order_id.substring(0, 8).toUpperCase()} aprobado exitosamente. Stock devuelto.`
            : `Solicitud de reembolso para orden #${req.order_id.substring(0, 8).toUpperCase()} rechazada.`
        );
        await this.loadRefundRequests();
      } else {
        this.modalError.set(res.error || 'Error al procesar la solicitud.');
      }
    } catch (err: any) {
      this.modalError.set(err.message || 'Error inesperado.');
    } finally {
      this.isProcessing.set(false);
    }
  }
}
