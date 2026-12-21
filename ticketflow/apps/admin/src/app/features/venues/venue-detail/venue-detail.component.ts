import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { VenuesService } from '../venues.service';
import { VenueConfigFormComponent } from '../venue-config-form/venue-config-form.component';
import type { VenueWithConfigurations, VenueConfiguration } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-venue-detail',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    VenueConfigFormComponent,
    DatePipe,
    DecimalPipe
],
  template: `
    <div class="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
      <!-- Breadcrumbs & Actions -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <nav class="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
            <a routerLink="/venues" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors flex items-center gap-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Sedes
            </a>
            <span>/</span>
            <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">{{ venue()?.name || 'Cargando...' }}</span>
          </nav>
    
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {{ venue()?.name }}
            </h1>
            @if (venue()?.verified) {
              <span
                class="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-label text-label-sm"
                >
                <i class="fa-solid fa-check text-[10px]" aria-hidden="true"></i> Verificada
              </span>
            }
          </div>
        </div>
    
        <!-- Action Buttons -->
        @if (venue()) {
          <div class="flex flex-wrap items-center gap-2.5">
            <a
              [routerLink]="['/venues', venue()!.id, 'edit']"
              class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
              >
              <i class="fa-solid fa-pen text-xs" aria-hidden="true"></i>
              <span>Editar Sede</span>
            </a>
            <button
              type="button"
              (click)="onDeleteVenue()"
              [disabled]="isDeletingVenue()"
              class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              <i class="fa-solid fa-trash text-xs" aria-hidden="true"></i>
              <span>Eliminar</span>
            </button>
          </div>
        }
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando información del recinto...</p>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-3"
          >
          <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Main Content -->
      @if (!isLoading() && venue()) {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          <!-- Left Column: Venue Info & Floor Plan -->
          <div class="flex flex-col gap-gutter-lg lg:col-span-1">
            <!-- Location Details Card -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Ubicación y Datos
              </h2>
              <div class="space-y-4">
                @if (venue()!.address) {
                  <div class="space-y-1">
                    <span class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant block">Dirección:</span>
                    <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface flex items-start gap-1.5">
                      <i class="fa-solid fa-map-pin text-light-primary dark:text-dark-primary mt-0.5" aria-hidden="true"></i>
                      <span>{{ venue()!.address }}</span>
                    </p>
                  </div>
                }
                @if (venue()!.latitude && venue()!.longitude) {
                  <div class="space-y-2.5">
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Coordenadas GPS:</span>
                      <span class="font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ venue()!.latitude }}, {{ venue()!.longitude }}</span>
                    </div>
                    <a
                      [href]="'https://www.google.com/maps?q=' + venue()!.latitude + ',' + venue()!.longitude"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
                      >
                      <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                      <span>Ver en Google Maps</span>
                      <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                    </a>
                  </div>
                }
                @if (!venue()!.latitude || !venue()!.longitude) {
                  <div class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                    Sin coordenadas registradas.
                  </div>
                }
                <div class="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums space-y-1">
                  <div>Registrado: {{ venue()!.created_at | date:'mediumDate' }}</div>
                  @if (venue()!.updated_at) {
                    <div>Actualizado: {{ venue()!.updated_at | date:'mediumDate' }}</div>
                  }
                </div>
              </div>
            </section>
            <!-- Floor Plan / Map Card -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Plano / Croquis
              </h2>
              @if (venue()!.map_url) {
                <div class="space-y-3">
                  <div class="rounded-lg overflow-hidden border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface dark:bg-dark-surface-container-low aspect-video relative">
                    <img
                      [src]="venue()!.map_url"
                      [alt]="'Plano de ' + venue()!.name"
                      class="w-full h-full object-contain p-2"
                      />
                  </div>
                  <a
                    [href]="venue()!.map_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline font-semibold flex items-center gap-1.5 justify-center"
                    >
                    <span>Ver plano en tamaño completo</span>
                    <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                  </a>
                </div>
              }
              @if (!venue()!.map_url) {
                <div class="py-8 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-sm">
                  <div class="text-3xl mb-1.5 text-light-outline dark:text-dark-outline">
                    <i class="fa-regular fa-map" aria-hidden="true"></i>
                  </div>
                  <span>No se ha subido un plano o croquis para esta sede.</span>
                </div>
              }
            </section>
          </div>
          <!-- Right Column: Venue Configurations (Aforos) -->
          <section class="lg:col-span-2 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div>
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Configuraciones de Aforo</h2>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Variantes de capacidad para diferentes tipos de montaje o espectáculos.
                </p>
              </div>
              <button
                type="button"
                (click)="openConfigModal()"
                class="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity self-start sm:self-auto"
                >
                <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                <span>Agregar Aforo</span>
              </button>
            </div>
            <!-- Configurations List -->
            @if (configurations().length > 0) {
              <div class="flex flex-col gap-gutter-sm">
                @for (cfg of configurations(); track cfg) {
                  <div
                    class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <h4 class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ cfg.name }}</h4>
                        @if (cfg.is_default) {
                          <span
                            class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                            >
                            Predeterminado
                          </span>
                        }
                      </div>
                      @if (cfg.description) {
                        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {{ cfg.description }}
                        </p>
                      }
                    </div>
                    <div class="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <!-- Capacity Counter -->
                      <div class="text-left sm:text-right">
                        <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Capacidad</span>
                        <span class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                          {{ (cfg.capacity || 0) | number }} personas
                        </span>
                      </div>
                      <!-- Actions -->
                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          (click)="editConfig(cfg)"
                          title="Editar configuración"
                          class="p-2 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:opacity-90 transition-opacity text-xs"
                          >
                          <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                        </button>
                        <button
                          type="button"
                          (click)="deleteConfig(cfg)"
                          title="Eliminar configuración"
                          class="p-2 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 transition-opacity text-xs"
                          >
                          <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
            <!-- Empty State for Configurations -->
            @if (configurations().length === 0) {
              <div
                class="py-12 px-4 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center gap-2"
                >
                <div class="text-4xl text-light-outline dark:text-dark-outline">
                  <i class="fa-solid fa-shapes" aria-hidden="true"></i>
                </div>
                <h4 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay configuraciones de aforo</h4>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                  Define al menos una capacidad (ej. "Aforo Completo") para poder asignar esta sede a tus eventos.
                </p>
                <button
                  type="button"
                  (click)="openConfigModal()"
                  class="mt-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
                  >
                  <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                  <span>Crear Primera Configuración</span>
                </button>
              </div>
            }
          </section>
        </div>
      }
    
      <!-- Config Form Modal -->
      @if (showConfigModal()) {
        <app-venue-config-form [venueId]="venue()!.id"
          [config]="selectedConfig()"
          (saved)="onConfigSaved($event)"
          (cancelled)="closeConfigModal()"
         />
      }
    </div>
    `,
})
export class VenueDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly venuesService = inject(VenuesService);

  readonly isLoading = signal(true);
  readonly isDeletingVenue = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly venue = signal<VenueWithConfigurations | null>(null);
  readonly configurations = signal<VenueConfiguration[]>([]);

  readonly showConfigModal = signal(false);
  readonly selectedConfig = signal<VenueConfiguration | null>(null);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      await this.loadVenue(id);
    }
  }

  async loadVenue(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.venuesService.getVenue(id);
      if (!data) {
        this.errorMessage.set('No se encontró el recinto solicitado.');
        return;
      }
      this.venue.set(data);
      this.configurations.set(data.venue_configurations || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar los datos de la sede';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  openConfigModal(): void {
    this.selectedConfig.set(null);
    this.showConfigModal.set(true);
  }

  editConfig(config: VenueConfiguration): void {
    this.selectedConfig.set(config);
    this.showConfigModal.set(true);
  }

  closeConfigModal(): void {
    this.showConfigModal.set(false);
    this.selectedConfig.set(null);
  }

  async onConfigSaved(config: VenueConfiguration): Promise<void> {
    this.closeConfigModal();
    if (this.venue()) {
      await this.loadVenue(this.venue()!.id);
    }
  }

  async deleteConfig(config: VenueConfiguration): Promise<void> {
    if (!confirm(`¿Estás seguro de eliminar la configuración "${config.name}"?`)) {
      return;
    }

    try {
      await this.venuesService.deleteConfiguration(config.id);
      if (this.venue()) {
        await this.loadVenue(this.venue()!.id);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al eliminar configuración');
    }
  }

  async onDeleteVenue(): Promise<void> {
    const v = this.venue();
    if (!v) return;

    if (!confirm(`¿Estás seguro de eliminar la sede "${v.name}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    this.isDeletingVenue.set(true);
    try {
      await this.venuesService.deleteVenue(v.id);
      this.router.navigate(['/venues']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al eliminar la sede';
      alert(msg);
    } finally {
      this.isDeletingVenue.set(false);
    }
  }
}
