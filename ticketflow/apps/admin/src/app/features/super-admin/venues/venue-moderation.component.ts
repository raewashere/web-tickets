import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SuperAdminService } from '../super-admin.service';
import type { AdminVenueModerationItem } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-venue-moderation',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DecimalPipe],
  template: `
    <div class="flex flex-col gap-gutter-lg">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-flex items-center px-3 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm font-bold uppercase tracking-wider mb-2">
            Moderación Central
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Verificación de Recintos y Sedes
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Audita los recintos registrados por los artistas y activa el sello oficial de verificación.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadVenues()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-bold hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-state-change self-start sm:self-auto"
          >
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
          <span>Actualizar Recintos</span>
        </button>
      </div>
    
      <!-- Filters & Search Bar -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <!-- Search Input -->
        <div class="w-full md:max-w-md relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por nombre de recinto o correo del creador"
            placeholder="Buscar por nombre de recinto o correo del creador..."
            class="w-full pl-10 pr-4 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
          <span class="absolute left-3.5 top-2.5 text-light-outline dark:text-dark-outline text-sm">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </span>
        </div>
    
        <!-- Filter tabs -->
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedFilter.set('all')"
            [class]="selectedFilter() === 'all'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Todos ({{ venues().length }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('pending')"
            [class]="selectedFilter() === 'pending'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-tertiary text-light-on-tertiary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-tertiary-container/70 dark:bg-dark-tertiary-container/70 text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 hover:opacity-90 transition-colors duration-state-change'"
            >
            Por Verificar ({{ pendingCount() }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('verified')"
            [class]="selectedFilter() === 'verified'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-secondary/40 dark:border-dark-secondary/40 hover:opacity-90 transition-colors duration-state-change'"
            >
            Verificados ({{ verifiedCount() }})
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando recintos y estadísticas...
          </span>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Venues Table Card -->
      @if (!isLoading() && filteredVenues().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm font-bold uppercase tracking-wider">
                <tr>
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
                    class="hover:bg-light-surface-variant/40 dark:hover:bg-dark-surface-variant/40 transition-colors duration-state-change"
                    >
                    <!-- Name & Verification Badge -->
                    <td class="py-4 px-4 sm:px-6">
                      <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center text-sm shrink-0">
                          <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                        </div>
                        <div>
                          <div class="font-body text-body-sm font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                            <span>{{ venue.name }}</span>
                            @if (venue.verified) {
                              <i
                                class="fa-solid fa-check text-light-primary dark:text-dark-primary text-xs"
                                title="Recinto Verificado"
                                aria-hidden="true"
                              ></i>
                            }
                          </div>
                          <span class="font-mono text-label-sm text-light-outline dark:text-dark-outline tabular-nums">
                            ID: {{ venue.id.substring(0, 8) }}
                          </span>
                        </div>
                      </div>
                    </td>
                    <!-- Capacity & Configs -->
                    <td class="py-4 px-4">
                      <div class="space-y-0.5">
                        <p class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {{ venue.total_capacity > 0 ? (venue.total_capacity | number) + ' pers.' : 'Sin aforo' }}
                        </p>
                        <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {{ venue.configurations_count }} {{ venue.configurations_count === 1 ? 'configuración' : 'configuraciones' }}
                        </p>
                      </div>
                    </td>
                    <!-- Events Count -->
                    <td class="py-4 px-4">
                      <span class="inline-block px-2.5 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-mono text-label-sm font-bold tabular-nums">
                        {{ venue.events_count }} {{ venue.events_count === 1 ? 'show' : 'shows' }}
                      </span>
                    </td>
                    <!-- Coordinates & Maps -->
                    <td class="py-4 px-4">
                      @if (venue.latitude && venue.longitude) {
                        <div>
                          <a
                            [href]="'https://www.google.com/maps/dir/?api=1&destination=' + venue.latitude + ',' + venue.longitude"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-light-primary dark:text-dark-primary hover:underline font-label text-label-sm font-bold inline-flex items-center gap-1.5"
                            >
                            <i class="fa-solid fa-map-location-dot" aria-hidden="true"></i>
                            <span>Google Maps <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i></span>
                          </a>
                        </div>
                      }
                      @if (!venue.latitude && !venue.longitude) {
                        <span class="font-body text-body-sm text-light-outline dark:text-dark-outline">
                          Sin coordenadas
                        </span>
                      }
                    </td>
                    <!-- Creator Email -->
                    <td class="py-4 px-4">
                      <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ venue.creator_email || '—' }}
                      </span>
                    </td>
                    <!-- Verification Status -->
                    <td class="py-4 px-4 text-center">
                      @if (venue.verified) {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-light-primary/30 dark:border-dark-primary/30 font-label text-label-sm font-bold"
                          >
                          <i class="fa-solid fa-circle-check" aria-hidden="true"></i> Verificado
                        </span>
                      }
                      @if (!venue.verified) {
                        <span
                          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 font-label text-label-sm font-bold"
                          >
                          <i class="fa-solid fa-clock" aria-hidden="true"></i> Pendiente
                        </span>
                      }
                    </td>
                    <!-- Action Toggle -->
                    <td class="py-4 px-4 sm:px-6 text-right">
                      <button
                        type="button"
                        (click)="toggleVerification(venue)"
                        [disabled]="updatingVenueId() === venue.id"
                    [class]="venue.verified
                      ? 'px-3.5 py-1.5 rounded-md bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-label-sm font-bold hover:opacity-90 transition-opacity duration-state-change disabled:opacity-50'
                      : 'px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90 transition-opacity duration-state-change disabled:opacity-50'"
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
          <i class="fa-solid fa-location-dot text-3xl text-light-outline dark:text-dark-outline block mb-2" aria-hidden="true"></i>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            No se encontraron recintos
          </h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Prueba cambiando los términos del buscador o el filtro de estado.
          </p>
        </div>
      }
    </div>
    `,
})
export class VenueModerationComponent implements OnInit {
  private readonly superAdminService = inject(SuperAdminService);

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
      const data = await this.superAdminService.getVenuesForModeration();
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
      await this.superAdminService.toggleVenueVerification(venue.id, newStatus);
      // Optimistic update
      this.venues.update((items) =>
        items.map((item) =>
          item.id === venue.id ? { ...item, verified: newStatus } : item
        )
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar verificación.';
      alert(msg);
    } finally {
      this.updatingVenueId.set(null);
    }
  }
}
