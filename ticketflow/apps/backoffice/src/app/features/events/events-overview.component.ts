import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackofficeService, BackofficeEventItem } from '../../services/backoffice.service';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-events-overview',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
            Control de Catálogo Global
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Eventos Globales de la Plataforma
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Supervisa todos los shows creados por cualquier artista o recinto en BoletoCoqueto.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadEvents()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Lista</span>
        </button>
      </div>
    
      <!-- Search & Filters -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <div class="w-full md:max-w-md relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar evento, artista o recinto"
            placeholder="Buscar evento, artista o recinto..."
            class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
        </div>
    
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="statusFilter.set('all')"
            [ngClass]="statusFilter() === 'all'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Todos ({{ events().length }})
          </button>
          <button
            type="button"
            (click)="statusFilter.set('published')"
            [ngClass]="statusFilter() === 'published'
              ? 'bg-light-tertiary text-light-on-tertiary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Publicados
          </button>
          <button
            type="button"
            (click)="statusFilter.set('draft')"
            [ngClass]="statusFilter() === 'draft'
              ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Borradores
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando eventos globales...</p>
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
    
      <!-- Events Table -->
      @if (!isLoading() && filteredEvents().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-body-sm border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="py-3.5 px-4 sm:px-6">Evento</th>
                  <th class="py-3.5 px-4">Artista</th>
                  <th class="py-3.5 px-4">Recinto / Sede</th>
                  <th class="py-3.5 px-4">Fecha</th>
                  <th class="py-3.5 px-4 text-center">Boletos Vendidos</th>
                  <th class="py-3.5 px-4 text-right">Recaudación Bruta</th>
                  <th class="py-3.5 px-4 text-center">Estado</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (ev of filteredEvents(); track ev) {
                  <tr
                    class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                    >
                    <td class="py-4 px-4 sm:px-6">
                      <div class="flex items-center gap-3">
                        @if (ev.flyer_url) {
                          <img
                            [src]="ev.flyer_url"
                            [alt]="ev.name"
                            class="w-10 h-10 rounded-md object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                            />
                        }
                        @if (!ev.flyer_url) {
                          <div
                            class="w-10 h-10 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label font-bold flex items-center justify-center text-xs shrink-0"
                            >
                            <i class="fa-solid fa-calendar-days" aria-hidden="true"></i>
                          </div>
                        }
                        <div>
                          <span class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ ev.name }}</span>
                          <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">ID: {{ ev.id.substring(0,8) }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-4 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      <i class="fa-solid fa-microphone-lines text-light-primary dark:text-dark-primary mr-1.5" aria-hidden="true"></i>
                      <span>{{ ev.artist_name }}</span>
                    </td>
                    <td class="py-4 px-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <i class="fa-solid fa-location-dot text-light-primary dark:text-dark-primary mr-1.5" aria-hidden="true"></i>
                      <span>{{ ev.venue_name }}</span>
                    </td>
                    <td class="py-4 px-4 font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {{ ev.event_date | date:'dd/MM/yyyy HH:mm' }}
                    </td>
                    <td class="py-4 px-4 text-center font-mono text-mono-md font-bold tabular-nums">
                      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                        {{ ev.tickets_sold | number }}
                      </span>
                    </td>
                    <td class="py-4 px-4 text-right font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                      \${{ ev.total_gross | number:'1.2-2' }} MXN
                    </td>
                    <td class="py-4 px-4 text-center">
                      @if (ev.status === 'published') {
                        <span
                          class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm font-semibold"
                          >
                          Publicado
                        </span>
                      }
                      @if (ev.status !== 'published') {
                        <span
                          class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm"
                          >
                          Borrador / {{ ev.status }}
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
      @if (!isLoading() && filteredEvents().length === 0) {
        <div
          class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
          >
          <span class="text-3xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-calendar-days" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No se encontraron eventos</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Intenta con otros filtros de búsqueda.</p>
        </div>
      }
    </div>
    `,
})
export class EventsOverviewComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly events = signal<BackofficeEventItem[]>([]);

  searchQuery = '';
  readonly statusFilter = signal<'all' | 'published' | 'draft'>('all');

  readonly filteredEvents = computed(() => {
    let list = this.events();
    const filter = this.statusFilter();

    if (filter === 'published') {
      list = list.filter((e) => e.status === 'published');
    } else if (filter === 'draft') {
      list = list.filter((e) => e.status !== 'published');
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.artist_name.toLowerCase().includes(q) ||
          e.venue_name.toLowerCase().includes(q)
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadEvents();
  }

  async loadEvents(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getAllEvents();
      this.events.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar eventos globales.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}
