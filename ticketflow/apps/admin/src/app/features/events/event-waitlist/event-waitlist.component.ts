import { Component, OnInit, inject, signal, computed, input } from '@angular/core';
import { NgClass, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventWaitlistService } from './event-waitlist.service';
import type { WaitlistEntryWithRelations } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-event-waitlist',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-md">
      <!-- Section Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
              <i class="fa-solid fa-bell text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
              <span>Lista de Espera</span>
            </h3>
            <span class="font-label text-label-sm px-2.5 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-semibold">
              {{ pendingCount() }} pendientes
            </span>
          </div>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Usuarios suscritos para recibir alerta por correo (Resend) cuando se liberen localidades agotadas.
          </p>
        </div>
    
        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            (click)="loadWaitlist()"
            class="px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
            title="Refrescar lista"
            >
            <i class="fa-solid fa-rotate-right" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          </button>
    
          @if (pendingCount() > 0) {
            <button
              type="button"
              (click)="openNotifyModal()"
              class="px-4 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
              >
              <i class="fa-solid fa-bullhorn text-xs" aria-hidden="true"></i>
              <span>Notificar Siguientes</span>
            </button>
          }
        </div>
      </div>
    
      <!-- Toast Feedback Banner -->
      @if (feedbackMessage()) {
        <div
          class="p-3.5 rounded-lg flex items-center justify-between gap-2 font-body text-body-sm"
        [ngClass]="feedbackType() === 'success'
          ? 'bg-light-tertiary-container text-light-on-tertiary-container'
          : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
          >
          <span>{{ feedbackMessage() }}</span>
          <button type="button" (click)="feedbackMessage.set(null)" class="text-xs px-1 hover:opacity-75">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-8 flex flex-col items-center gap-2">
          <tf-spinner size="sm" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando lista de espera...</p>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && entries().length === 0) {
        <div
          class="py-8 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant space-y-1 rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant"
          >
          <span class="text-3xl block opacity-40">
            <i class="fa-solid fa-clipboard-list" aria-hidden="true"></i>
          </span>
          <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">No hay usuarios registrados en la lista de espera.</p>
          <p class="font-body text-xs">Cuando las localidades se agoten, los compradores podrán anotarse aquí.</p>
        </div>
      }
    
      <!-- Waitlist Queue Table -->
      @if (!isLoading() && entries().length > 0) {
        <div
          class="overflow-hidden rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface dark:bg-dark-surface-container-low"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-xs">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">
                  <th class="p-2.5 pl-3 w-12 text-center">Fila</th>
                  <th class="p-2.5">Usuario / Correo</th>
                  <th class="p-2.5">Localidad</th>
                  <th class="p-2.5">Teléfono</th>
                  <th class="p-2.5">Fecha</th>
                  <th class="p-2.5 text-center">Estado</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 text-light-on-surface dark:text-dark-on-surface">
                @for (entry of entries(); track entry; let i = $index) {
                  <tr class="hover:bg-light-surface-variant/30 dark:hover:bg-dark-surface-variant/30 transition-colors">
                    <td class="p-2.5 pl-3 text-center font-mono font-bold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">#{{ i + 1 }}</td>
                    <td class="p-2.5">
                      <p class="font-label text-label-sm font-bold text-light-on-surface dark:text-dark-on-surface">{{ entry.user_display_name || 'Usuario' }}</p>
                      <p class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ entry.email }}</p>
                    </td>
                    <td class="p-2.5">
                      <span class="font-label text-[11px] px-2 py-0.5 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface">
                        {{ entry.ticket_type_name || 'Cualquier localidad' }}
                      </span>
                    </td>
                    <td class="p-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-[11px] tabular-nums">
                      {{ entry.phone_number || '-' }}
                    </td>
                    <td class="p-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-[11px] tabular-nums">
                      {{ entry.created_at | date:'short' }}
                    </td>
                    <td class="p-2.5 text-center">
                      @if (entry.status === 'pending') {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[10px] font-semibold bg-light-tertiary-container text-light-on-tertiary-container"
                          >
                          <i class="fa-regular fa-clock text-[9px]" aria-hidden="true"></i> Pendiente
                        </span>
                      }
                      @if (entry.status === 'notified') {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[10px] font-semibold bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container"
                          [title]="'Notificado: ' + (entry.notified_at | date:'medium')"
                          >
                          <i class="fa-solid fa-envelope-circle-check text-[9px]" aria-hidden="true"></i> Correo Enviado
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
    
      <!-- Batch Notification Modal -->
      @if (showNotifyModal()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          >
          <div class="relative w-full max-w-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface rounded-xl p-6 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="showNotifyModal.set(false)"
              class="absolute top-4 right-4 w-8 h-8 rounded-md hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Header -->
            <div class="space-y-1">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-on-tertiary-container bg-light-tertiary-container px-2.5 py-0.5 rounded-full inline-block">
                Liberación de Lugares · Resend
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Notificar Lista de Espera
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Selecciona cuántos usuarios en la fila recibirán el correo prioritario con enlace directo para comprar boletos.
              </p>
            </div>
            <!-- Quantity selector -->
            <div class="space-y-3">
              <div class="space-y-1.5">
                <label for="waitlistNotifyBatchInput" class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface block">Cantidad de usuarios a notificar por correo:</label>
                <div class="flex flex-wrap items-center gap-2">
                  @for (n of [5, 10, 20, 50]; track n) {
                    <button
                      type="button"
                      (click)="notifyBatchSize = n"
                  [ngClass]="notifyBatchSize === n
                    ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary border-transparent'
                    : 'bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'"
                      class="px-3.5 py-1.5 rounded-md font-mono text-mono-md font-bold tabular-nums transition-colors"
                      >
                      {{ n }}
                    </button>
                  }
                  <input
                    id="waitlistNotifyBatchInput"
                    type="number"
                    [(ngModel)]="notifyBatchSize"
                    min="1"
                    max="100"
                    class="w-20 px-2.5 py-1.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums text-center font-bold"
                    />
                </div>
              </div>
              <div class="p-3.5 rounded-lg bg-light-tertiary-container/60 text-light-on-tertiary-container font-body text-xs leading-relaxed flex items-start gap-2">
                <i class="fa-solid fa-lightbulb mt-0.5 shrink-0" aria-hidden="true"></i>
                <span><strong>Regla FIFO + Resend:</strong> Se enviará un correo automático en estricto orden cronológico a los primeros {{ notifyBatchSize }} usuarios pendientes con el enlace directo al evento.</span>
              </div>
            </div>
            <!-- Actions -->
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="showNotifyModal.set(false)"
                [disabled]="isNotifying()"
                class="px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmNotifyWaitlist()"
                [disabled]="isNotifying()"
                class="px-5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-2 disabled:opacity-50"
                >
                @if (isNotifying()) {
                  <tf-spinner size="sm" />
                }
                <span>{{ isNotifying() ? 'Enviando correos...' : 'Confirmar y Enviar Correos' }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class EventWaitlistComponent implements OnInit {
  readonly eventId = input.required<string>();

  private readonly waitlistService = inject(EventWaitlistService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly entries = signal<WaitlistEntryWithRelations[]>([]);

  readonly showNotifyModal = signal(false);
  notifyBatchSize = 5;
  readonly isNotifying = signal(false);

  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  readonly pendingCount = computed(() => this.entries().filter((e) => e.status === 'pending').length);
  readonly notifiedCount = computed(() => this.entries().filter((e) => e.status === 'notified').length);

  async ngOnInit(): Promise<void> {
    if (this.eventId()) {
      await this.loadWaitlist();
    }
  }

  async loadWaitlist(): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.waitlistService.getEventWaitlist(this.eventId());
      this.entries.set(data);
    } catch (err: unknown) {
      console.error('Error loading waitlist:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  openNotifyModal(): void {
    this.notifyBatchSize = Math.min(5, this.pendingCount() || 5);
    this.showNotifyModal.set(true);
  }

  async confirmNotifyWaitlist(): Promise<void> {
    this.isNotifying.set(true);
    try {
      const result = await this.waitlistService.notifyWaitlist(
        this.eventId(),
        null,
        this.notifyBatchSize
      );

      this.showNotifyModal.set(false);
      const count = result.notified.length;
      const msg =
        result.emailStatus === 'sent'
          ? `Se enviaron ${result.emailsSent} correos de disponibilidad vía Resend.`
          : `Se notificaron ${count} usuarios en la lista de espera.`;

      this.feedbackType.set('success');
      this.feedbackMessage.set(msg);
      this.toast.success('Lista de Espera Notificada', msg);
      await this.loadWaitlist();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Error al notificar a la lista de espera.';
      this.feedbackType.set('error');
      this.feedbackMessage.set(errMsg);
      this.toast.error('Error al notificar', errMsg);
    } finally {
      this.isNotifying.set(false);
    }
  }
}
