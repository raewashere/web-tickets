import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackofficeService } from '../../services/backoffice.service';
import type { RefundRequestWithRelations } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-admin-refunds',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm uppercase tracking-wider">
            Gestión Post-Venta Central
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Solicitudes de Reembolso Globales
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Revisa y procesa las solicitudes de cancelación enviadas por los compradores con devolución automática en PayPal.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadRefunds()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Lista</span>
        </button>
      </div>
    
      <!-- Filters & Search -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <div class="w-full md:max-w-md relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por orden, cliente, evento o motivo"
            placeholder="Buscar por orden, cliente, evento o motivo..."
            class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
        </div>
    
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedFilter.set('all')"
            [ngClass]="selectedFilter() === 'all'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Todas ({{ refunds().length }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('pending')"
            [ngClass]="selectedFilter() === 'pending'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Pendientes ({{ pendingCount() }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('approved')"
            [ngClass]="selectedFilter() === 'approved'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Aprobadas
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando solicitudes de reembolso...</p>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Refunds Table -->
      @if (!isLoading() && filteredRefunds().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-body-sm border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="py-3.5 px-4 sm:px-6">Orden / Cliente</th>
                  <th class="py-3.5 px-4">Evento</th>
                  <th class="py-3.5 px-4 text-right">Monto</th>
                  <th class="py-3.5 px-4">Motivo de Solicitud</th>
                  <th class="py-3.5 px-4 text-center">Estado</th>
                  <th class="py-3.5 px-4 sm:px-6 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (ref of filteredRefunds(); track ref) {
                  <tr
                    class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                    >
                    <td class="py-4 px-4 sm:px-6">
                      <div class="space-y-0.5">
                        <span class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums block">
                          Orden #{{ ref.order_id.substring(0, 8).toUpperCase() }}
                        </span>
                        <span class="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {{ ref.customer_name || ref.customer_email || 'Cliente' }}
                        </span>
                      </div>
                    </td>
                    <td class="py-4 px-4 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      <i class="fa-solid fa-calendar-days text-light-primary dark:text-dark-primary mr-1.5" aria-hidden="true"></i>
                      <span>{{ ref.event_name || 'Evento' }}</span>
                    </td>
                    <td class="py-4 px-4 text-right font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                      \${{ (ref.order_total || ref.amount) | number:'1.2-2' }} MXN
                    </td>
                    <td class="py-4 px-4 max-w-xs">
                      <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface italic">"{{ ref.reason }}"</p>
                      @if (ref.admin_notes) {
                        <p class="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          Nota Admin: {{ ref.admin_notes }}
                        </p>
                      }
                      <span class="font-mono text-[11px] text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80 tabular-nums block mt-0.5">
                        {{ ref.created_at | date:'dd/MM/yyyy HH:mm' }}
                      </span>
                    </td>
                    <td class="py-4 px-4 text-center">
                      @if (ref.status === 'pending') {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm"
                          >
                          <i class="fa-regular fa-clock text-[11px]" aria-hidden="true"></i>
                          <span>Pendiente</span>
                        </span>
                      }
                      @if (ref.status === 'approved') {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm font-semibold"
                          >
                          <i class="fa-solid fa-circle-check text-[11px]" aria-hidden="true"></i>
                          <span>Aprobado</span>
                        </span>
                      }
                      @if (ref.status === 'rejected') {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm"
                          >
                          <i class="fa-solid fa-circle-xmark text-[11px]" aria-hidden="true"></i>
                          <span>Rechazado</span>
                        </span>
                      }
                    </td>
                    <td class="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                      @if (ref.status === 'pending') {
                        <div class="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            (click)="openProcessModal(ref, 'approved')"
                            [disabled]="processingId() === ref.id"
                            class="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                            >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            (click)="openProcessModal(ref, 'rejected')"
                            [disabled]="processingId() === ref.id"
                            class="px-3 py-1.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                            >
                            Rechazar
                          </button>
                        </div>
                      }
                      @if (ref.status !== 'pending') {
                        <span class="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                          Procesado
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredRefunds().length === 0) {
        <div
          class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
          >
          <span class="text-3xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay solicitudes de reembolso</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No hay reembolsos coincidentes con tus criterios.</p>
        </div>
      }
    
      <!-- M3 Confirmation Modal with Admin Notes -->
      @if (activeModalRefund()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          >
          <div class="relative w-full max-w-md bg-light-surface-container-high dark:bg-dark-surface-container-high rounded-xl p-6 sm:p-8 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="closeProcessModal()"
              aria-label="Cerrar modal"
              class="absolute top-4 right-4 w-8 h-8 rounded-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <div class="space-y-1">
              <span
                class="font-label text-label-sm uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block"
              [ngClass]="modalAction() === 'approved'
                ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
                : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
                >
                {{ modalAction() === 'approved' ? 'Aprobación y Reembolso PayPal' : 'Rechazo de Solicitud' }}
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {{ modalAction() === 'approved' ? '¿Confirmar Reembolso?' : '¿Rechazar Solicitud?' }}
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Orden <span class="font-mono font-bold tabular-nums">#{{ activeModalRefund()!.order_id.substring(0, 8).toUpperCase() }}</span> · Importe: <strong class="text-light-on-surface dark:text-dark-on-surface font-mono tabular-nums">\${{ (activeModalRefund()!.order_total || activeModalRefund()!.amount) | number:'1.2-2' }} MXN</strong>
              </p>
            </div>
            <div class="p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface space-y-1">
              <span class="font-label text-label-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Motivo del Cliente:</span>
              <p class="italic">"{{ activeModalRefund()!.reason }}"</p>
            </div>
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                {{ modalAction() === 'approved' ? 'Nota administrativa (opcional):' : 'Motivo del rechazo para el comprador (opcional):' }}
              </span>
              <textarea
                [(ngModel)]="modalAdminNotes"
                rows="2"
                placeholder="Escribe una nota que verá el comprador en su boleto..."
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
              ></textarea>
            </label>
            <div class="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                (click)="closeProcessModal()"
                [disabled]="processingId() !== null"
                class="px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmProcessRefund()"
                [disabled]="processingId() !== null"
                class="px-5 py-2.5 rounded-md font-label text-label-lg font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-2 disabled:opacity-50"
              [ngClass]="modalAction() === 'approved'
                ? 'bg-light-tertiary text-light-on-tertiary'
                : 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error'"
                >
                @if (processingId() !== null) {
                  <tf-spinner size="sm" />
                }
                <span>{{ processingId() !== null ? 'Procesando...' : (modalAction() === 'approved' ? 'Aprobar y Reembolsar' : 'Confirmar Rechazo') }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class AdminRefundsComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly refunds = signal<RefundRequestWithRelations[]>([]);
  readonly processingId = signal<string | null>(null);

  // Modal State
  readonly activeModalRefund = signal<RefundRequestWithRelations | null>(null);
  readonly modalAction = signal<'approved' | 'rejected'>('approved');
  modalAdminNotes = '';

  searchQuery = '';
  readonly selectedFilter = signal<'all' | 'pending' | 'approved'>('all');

  readonly pendingCount = computed(
    () => this.refunds().filter((r) => r.status === 'pending').length
  );

  readonly filteredRefunds = computed(() => {
    let list = this.refunds();
    const filter = this.selectedFilter();

    if (filter === 'pending') {
      list = list.filter((r) => r.status === 'pending');
    } else if (filter === 'approved') {
      list = list.filter((r) => r.status === 'approved');
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          (r.order_id && r.order_id.toLowerCase().includes(q)) ||
          (r.event_name && r.event_name.toLowerCase().includes(q)) ||
          (r.reason && r.reason.toLowerCase().includes(q)) ||
          (r.customer_email && r.customer_email.toLowerCase().includes(q))
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadRefunds();
  }

  async loadRefunds(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getAllRefundRequests();
      this.refunds.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar reembolsos.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  openProcessModal(refund: RefundRequestWithRelations, action: 'approved' | 'rejected'): void {
    this.activeModalRefund.set(refund);
    this.modalAction.set(action);
    this.modalAdminNotes = '';
  }

  closeProcessModal(): void {
    this.activeModalRefund.set(null);
    this.modalAdminNotes = '';
  }

  async confirmProcessRefund(): Promise<void> {
    const refund = this.activeModalRefund();
    if (!refund) return;

    const action = this.modalAction();
    this.processingId.set(refund.id);

    try {
      await this.backofficeService.processRefundRequest(refund.id, action, this.modalAdminNotes);
      this.toast.success(
        action === 'approved' ? 'Reembolso Aprobado' : 'Solicitud Rechazada',
        action === 'approved'
          ? `Se procesó la devolución de la orden #${refund.order_id.substring(0, 8).toUpperCase()} y se restauró el stock.`
          : `La solicitud de la orden #${refund.order_id.substring(0, 8).toUpperCase()} fue marcada como rechazada.`
      );
      this.closeProcessModal();
      await this.loadRefunds();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al procesar reembolso.';
      this.toast.error('Error al Procesar Reembolso', msg);
    } finally {
      this.processingId.set(null);
    }
  }
}
