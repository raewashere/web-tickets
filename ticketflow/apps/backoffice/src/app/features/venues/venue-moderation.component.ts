import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackofficeService } from '../../services/backoffice.service';
import type { AdminVenueModerationItem } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-venue-moderation',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm uppercase tracking-wider">
            Moderación Central
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Verificación de Recintos y Sedes
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Audita las sedes registradas por los organizadores y activa el sello oficial de verificación.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadVenues()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Recintos</span>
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
            aria-label="Buscar por recinto o correo de creador"
            placeholder="Buscar por recinto o correo de creador..."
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
            Todos ({{ venues().length }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('pending')"
            [ngClass]="selectedFilter() === 'pending'
              ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Pendientes ({{ pendingCount() }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('verified')"
            [ngClass]="selectedFilter() === 'verified'
              ? 'bg-light-tertiary text-light-on-tertiary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
            >
            Verificados ({{ verifiedCount() }})
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando catálogo de recintos...</p>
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
    
      <!-- Venues Table -->
      @if (!isLoading() && filteredVenues().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-body-sm border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="py-3.5 px-4 sm:px-6">Recinto / Sede</th>
                  <th class="py-3.5 px-4">Capacidad / Zonas</th>
                  <th class="py-3.5 px-4">Eventos</th>
                  <th class="py-3.5 px-4">Ubicación</th>
                  <th class="py-3.5 px-4">Registrado por</th>
                  <th class="py-3.5 px-4 text-center">Estado Verificación</th>
                  <th class="py-3.5 px-4 sm:px-6 text-right">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (venue of filteredVenues(); track venue) {
                  <tr
                    class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                    >
                    <td class="py-4 px-4 sm:px-6">
                      <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center text-sm shrink-0">
                          <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                        </div>
                        <div>
                          <div class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                            <span>{{ venue.name }}</span>
                            @if (venue.verified) {
                              <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary text-xs" title="Recinto Verificado" aria-hidden="true"></i>
                            }
                          </div>
                          <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">ID: {{ venue.id.substring(0, 8) }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-4">
                      <div class="space-y-0.5">
                        <p class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {{ venue.total_capacity > 0 ? (venue.total_capacity | number) + ' pers.' : 'Sin aforo' }}
                        </p>
                        <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {{ venue.configurations_count }} configuraciones
                        </p>
                      </div>
                    </td>
                    <td class="py-4 px-4 whitespace-nowrap">
                      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-label-sm font-bold tabular-nums">
                        {{ venue.events_count }} shows
                      </span>
                    </td>
                    <td class="py-4 px-4 whitespace-nowrap">
                      @if (venue.latitude && venue.longitude) {
                        <div>
                          <a
                            [href]="'https://www.google.com/maps/dir/?api=1&destination=' + venue.latitude + ',' + venue.longitude"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-light-primary dark:text-dark-primary hover:underline font-label text-label-sm inline-flex items-center gap-1.5"
                            >
                            <i class="fa-solid fa-map-location-dot" aria-hidden="true"></i>
                            <span>Google Maps ↗</span>
                          </a>
                        </div>
                      }
                      @if (!venue.latitude && !venue.longitude) {
                        <span class="font-body text-label-sm text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70">
                          Sin coordenadas
                        </span>
                      }
                    </td>
                    <td class="py-4 px-4">
                      <span class="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ venue.creator_email || '—' }}
                      </span>
                    </td>
                    <td class="py-4 px-4 text-center whitespace-nowrap">
                      @if (venue.verified) {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm font-semibold"
                          >
                          <i class="fa-solid fa-circle-check text-[11px]" aria-hidden="true"></i>
                          <span>Verificado</span>
                        </span>
                      }
                      @if (!venue.verified) {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm"
                          >
                          <i class="fa-regular fa-clock text-[11px]" aria-hidden="true"></i>
                          <span>Pendiente</span>
                        </span>
                      }
                    </td>
                    <td class="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        (click)="toggleVerification(venue)"
                        [disabled]="updatingVenueId() === venue.id"
                    [ngClass]="!venue.verified
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30'"
                        class="px-3.5 py-1.5 rounded-md font-label text-label-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                        >
                        @if (updatingVenueId() === venue.id) {
                          <span>Guardando...</span>
                        }
                        @if (updatingVenueId() !== venue.id) {
                          <span>
                            {{ venue.verified ? 'Desverificar' : 'Verificar Recinto' }}
                          </span>
                        }
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredVenues().length === 0) {
        <div
          class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
          >
          <span class="text-3xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No se encontraron recintos</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Prueba cambiando los términos del buscador o el filtro.</p>
        </div>
      }
    </div>
    `,
})
export class VenueModerationComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly venues = signal<AdminVenueModerationItem[]>([]);
  readonly updatingVenueId = signal<string | null>(null);

  searchQuery = '';
  readonly selectedFilter = signal<'all' | 'pending' | 'verified'>('all');

  readonly pendingCount = computed(
    () => this.venues().filter((v) => !v.verified).length
  );

  readonly verifiedCount = computed(
    () => this.venues().filter((v) => v.verified).length
  );

  readonly filteredVenues = computed(() => {
    let list = this.venues();
    const filter = this.selectedFilter();

    if (filter === 'pending') {
      list = list.filter((v) => !v.verified);
    } else if (filter === 'verified') {
      list = list.filter((v) => v.verified);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          (v.creator_email && v.creator_email.toLowerCase().includes(q))
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadVenues();
  }

  async loadVenues(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getVenuesForModeration();
      this.venues.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar recintos.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  async toggleVerification(venue: AdminVenueModerationItem): Promise<void> {
    const newStatus = !venue.verified;
    this.updatingVenueId.set(venue.id);

    try {
      await this.backofficeService.toggleVenueVerification(venue.id, newStatus);
      this.venues.update((items) =>
        items.map((item) =>
          item.id === venue.id ? { ...item, verified: newStatus } : item
        )
      );
      this.toast.success(
        newStatus ? 'Recinto Verificado' : 'Verificación Revocada',
        `El recinto "${venue.name}" ha sido actualizado.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar verificación.';
      this.toast.error('Error de Moderación', msg);
    } finally {
      this.updatingVenueId.set(null);
    }
  }
}
