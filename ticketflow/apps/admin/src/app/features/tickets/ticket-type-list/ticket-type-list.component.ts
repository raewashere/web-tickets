import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TicketsService } from '../tickets.service';
import { EventsService } from '../../events/events.service';
import { TicketTypeFormComponent } from '../ticket-type-form/ticket-type-form.component';
import type {
  TicketTypeWithAvailability,
  TicketType,
  EventWithRelations,
} from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-ticket-type-list',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    TicketTypeFormComponent,
    DecimalPipe,
    NgClass
],
  template: `
    <div class="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
      <!-- Breadcrumbs & Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <nav class="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
            <a routerLink="/events" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors flex items-center gap-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Eventos
            </a>
            <span>/</span>
            @if (event()) {
              <a [routerLink]="['/events', event()!.id]" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors">
                {{ event()!.name }}
              </a>
            }
            <span>/</span>
            <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">Boletos</span>
          </nav>
    
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Tipos de Boletos
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Gestiona las localidades, precios, comisiones y disponibilidad para este espectáculo.
          </p>
        </div>
    
        <div class="flex flex-wrap items-center gap-2.5">
          @if (eventId) {
            <a
              [routerLink]="['/events', eventId, 'coupons']"
              class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
              >
              <i class="fa-solid fa-tags text-sm" aria-hidden="true"></i>
              <span>Ver Cupones</span>
            </a>
          }
    
          <button
            type="button"
            (click)="openCreateModal()"
            class="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
            >
            <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
            <span>Nuevo Tipo de Boleto</span>
          </button>
        </div>
      </div>
    
      <!-- Stats Summary -->
      <section aria-label="Resumen de boletaje" class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Tipos de Boleto</span>
            <i class="fa-solid fa-ticket text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ tickets().length }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Stock Total</span>
            <i class="fa-solid fa-box-archive text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ totalStock() }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Vendidos</span>
            <i class="fa-solid fa-circle-dollar-to-slot text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ totalSold() }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Disponibles</span>
            <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ totalAvailable() }}
          </p>
        </article>
      </section>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando tipos de boleto...</p>
        </div>
      }
    
      <!-- Error alert -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-3"
          >
          <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Ticket Types List -->
      @if (!isLoading() && tickets().length > 0) {
        <div class="flex flex-col gap-gutter-md">
          @for (t of tickets(); track t) {
            <div
              class="p-5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
              <!-- Left: Info -->
              <div class="space-y-1.5 flex-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ t.name }}</h3>
                  <span class="font-mono text-xs px-2.5 py-0.5 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-bold">
                    {{ t.sku }}
                  </span>
                  <span
                    class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm"
                [ngClass]="t.is_active
                  ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                  : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
                    >
                    {{ t.is_active ? 'Activo' : 'Pausado' }}
                  </span>
                </div>
                @if (t.description) {
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl">
                    {{ t.description }}
                  </p>
                }
              </div>
              <!-- Middle: Stock Counters -->
              <div class="grid grid-cols-3 gap-3 p-3 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 text-center min-w-[240px]">
                <div>
                  <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Stock</span>
                  <span class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ t.stock }}</span>
                </div>
                <div>
                  <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Vendidos</span>
                  <span class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">{{ t.sold }}</span>
                </div>
                <div>
                  <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Disponibles</span>
                  <span class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ t.available }}</span>
                </div>
              </div>
              <!-- Right: Pricing & Actions -->
              <div class="flex items-center justify-between md:justify-end gap-5">
                <div class="text-right">
                  <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">Precio / Neto:</span>
                  <span class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums block">
                    \${{ t.price | number:'1.2-2' }}
                  </span>
                  <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums block">
                    Neto: \${{ (t.price * 0.88) | number:'1.2-2' }} (88%)
                  </span>
                </div>
                <!-- Actions -->
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="editTicket(t)"
                    class="p-2.5 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:opacity-90 transition-opacity text-xs"
                    title="Editar Boleto"
                    >
                    <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    (click)="deleteTicket(t)"
                    class="p-2.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 transition-opacity text-xs"
                    title="Eliminar Boleto"
                    >
                    <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && tickets().length === 0) {
        <section
          class="py-12 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3"
          >
          <div class="text-4xl text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-ticket" aria-hidden="true"></i>
          </div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay tipos de boletos creados</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Crea los diferentes niveles de acceso para este evento (ej. General, Preferente, VIP) indicando precio y cupo.
          </p>
          <button
            type="button"
            (click)="openCreateModal()"
            class="mt-1 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
            >
            <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
            <span>Crear Primer Boleto</span>
          </button>
        </section>
      }
    
      <!-- Ticket Form Modal -->
      @if (showModal()) {
        <app-ticket-type-form [eventId]="eventId!"
          [ticket]="selectedTicket()"
          [venueCapacity]="event()?.venue_configurations?.capacity ?? null"
          [usedStock]="usedStockForCurrentTicket()"
          (saved)="onTicketSaved($event)"
          (cancelled)="closeModal()"
         />
      }
    </div>
    `,
})
export class TicketTypeListComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly ticketsService = inject(TicketsService);
  private readonly eventsService = inject(EventsService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly tickets = signal<TicketTypeWithAvailability[]>([]);
  readonly event = signal<EventWithRelations | null>(null);

  readonly showModal = signal(false);
  readonly selectedTicket = signal<TicketType | null>(null);

  eventId: string | null = null;

  readonly totalStock = computed(() =>
    this.tickets().reduce((acc, t) => acc + (t.stock || 0), 0)
  );

  readonly usedStockForCurrentTicket = computed(() => {
    const selected = this.selectedTicket();
    const allStock = this.totalStock();
    return selected ? Math.max(0, allStock - (selected.stock || 0)) : allStock;
  });

  readonly totalSold = computed(() =>
    this.tickets().reduce((acc, t) => acc + (t.sold || 0), 0)
  );
  readonly totalAvailable = computed(() =>
    this.tickets().reduce((acc, t) => acc + (t.available || 0), 0)
  );

  async ngOnInit(): Promise<void> {
    this.eventId = this.route.snapshot.paramMap.get('id');
    if (this.eventId) {
      await this.loadData(this.eventId);
    }
  }

  async loadData(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const [eventData, ticketData] = await Promise.all([
        this.eventsService.getEvent(id),
        this.ticketsService.getTicketTypes(id),
      ]);

      this.event.set(eventData);
      this.tickets.set(ticketData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar los boletos';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  openCreateModal(): void {
    this.selectedTicket.set(null);
    this.showModal.set(true);
  }

  editTicket(ticket: TicketType): void {
    this.selectedTicket.set(ticket);
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.selectedTicket.set(null);
  }

  async onTicketSaved(ticket: TicketType): Promise<void> {
    this.closeModal();
    if (this.eventId) {
      await this.loadData(this.eventId);
    }
  }

  async deleteTicket(ticket: TicketType): Promise<void> {
    if (ticket.sold > 0) {
      alert('No se puede eliminar un tipo de boleto que ya tiene ventas registradas. Puedes pausarlo desactivándolo en la edición.');
      return;
    }

    if (!confirm(`¿Estás seguro de eliminar el boleto "${ticket.name}"?`)) {
      return;
    }

    try {
      await this.ticketsService.deleteTicketType(ticket.id);
      if (this.eventId) {
        await this.loadData(this.eventId);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al eliminar tipo de boleto');
    }
  }
}
