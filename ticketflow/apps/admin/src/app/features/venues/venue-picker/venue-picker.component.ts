import {
  Component,
  OnInit,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  inject,
  signal,
  input,
  output
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { VenuesService } from '../venues.service';
import type {
  VenueWithConfigurations,
  VenueConfiguration,
} from '@ticketflow/models';
import {
  ButtonComponent,
  BadgeComponent,
  SpinnerComponent,
} from '@ticketflow/shared-ui';

@Component({
  selector: 'app-venue-picker',
  standalone: true,
  imports: [
    FormsModule,
    RouterModule,
    ButtonComponent,
    BadgeComponent,
    SpinnerComponent,
    DecimalPipe
],
  template: `
    <div class="space-y-4">
      <!-- If NO venue selected: Search & Selection List -->
      @if (!selectedVenue()) {
        <div class="space-y-3">
          <div class="flex items-center gap-2">
            <!-- Search input -->
            <div class="relative flex-1">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-dark/40 text-sm">
                <i class="fa-solid fa-magnifying-glass"></i>
              </span>
              <input
                type="text"
                [(ngModel)]="searchQuery"
                (ngModelChange)="onSearchChange()"
                placeholder="Buscar recinto por nombre..."
                class="w-full pl-9 pr-4 py-2.5 rounded-xl border border-dark/20 bg-surface text-dark placeholder-dark/40 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm transition-all"
                />
            </div>
            @if (searchQuery) {
              <tf-button
                type="button"
                variant="ghost"
                size="md"
                (click)="searchQuery = ''; onSearchChange()"
                >
                Limpiar
              </tf-button>
            }
          </div>
          <!-- Loading indicator -->
          @if (isLoading()) {
            <div class="py-6 flex items-center justify-center gap-2 text-xs text-dark/60">
              <tf-spinner size="sm" color="primary" />
              <span>Buscando sedes...</span>
            </div>
          }
          <!-- Venue Results List -->
          @if (!isLoading() && venues().length > 0) {
            <div class="max-h-60 overflow-y-auto space-y-2 border border-dark/10 rounded-xl p-2 bg-dark/5">
              @for (venue of venues(); track venue) {
                <div
                  role="button"
                  tabindex="0"
                  (click)="selectVenue(venue)"
                  (keydown.enter)="selectVenue(venue)"
                  (keydown.space)="$event.preventDefault(); selectVenue(venue)"
                  class="p-3 rounded-lg bg-surface border border-dark/10 hover:border-primary hover:shadow-sm transition-all cursor-pointer flex items-center justify-between gap-3"
                  >
                  <div class="space-y-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-sm text-dark">{{ venue.name }}</span>
                      @if (venue.verified) {
                        <tf-badge variant="primary">
                          <i class="fa-solid fa-check mr-1 text-[10px]"></i> Verificada
                        </tf-badge>
                      }
                    </div>
                    @if (venue.address) {
                      <p class="text-xs text-dark/70 flex items-center gap-1 truncate">
                        <i class="fa-solid fa-map-pin text-primary text-[10px]"></i>
                        <span>{{ venue.address }}</span>
                      </p>
                    }
                    <p class="text-xs text-dark/50 flex items-center gap-1.5 flex-wrap">
                      <span>{{ venue.venue_configurations.length }} configuraciones de aforo disponibles</span>
                      @if (venue.latitude && venue.longitude) {
                        <span class="flex items-center gap-1">
                          · <i class="fa-solid fa-location-dot text-primary text-[10px]"></i> GPS disponible
                        </span>
                      }
                    </p>
                  </div>
                  <tf-button type="button" variant="primary" size="sm">
                    Seleccionar
                  </tf-button>
                </div>
              }
            </div>
          }
          <!-- No results -->
          @if (!isLoading() && venues().length === 0) {
            <div class="p-6 text-center text-dark/50 text-xs border border-dashed border-dark/20 rounded-xl space-y-2">
              <span>No se encontraron sedes coincidentes.</span>
              <div>
                <a routerLink="/venues/new" target="_blank" class="text-primary font-bold hover:underline inline-flex items-center gap-1">
                  <i class="fa-solid fa-plus text-[10px]"></i> Registrar nueva sede con dirección
                </a>
              </div>
            </div>
          }
          @if (!isLoading() && venues().length > 0) {
            <div class="flex items-center justify-between text-xs px-1 text-dark/60">
              <span>¿No encuentras el recinto?</span>
              <a routerLink="/venues/new" target="_blank" class="text-primary font-bold hover:underline flex items-center gap-1">
                <i class="fa-solid fa-plus text-[10px]"></i> Registrar nueva sede
              </a>
            </div>
          }
        </div>
      }
    
      <!-- If Venue Selected: Summary & Configuration Picker -->
      @if (selectedVenue()) {
        <div class="space-y-3 p-4 rounded-xl border border-primary/40 bg-primary/5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold uppercase tracking-wider text-primary">Sede Seleccionada</span>
                @if (selectedVenue()!.verified) {
                  <tf-badge variant="primary">
                    <i class="fa-solid fa-check mr-1 text-[10px]"></i> Verificada
                  </tf-badge>
                }
              </div>
              <h4 class="text-base font-extrabold text-dark mt-0.5">{{ selectedVenue()!.name }}</h4>
              @if (selectedVenue()!.address) {
                <p class="text-xs text-dark/70 flex items-center gap-1 mt-0.5">
                  <i class="fa-solid fa-map-pin text-primary text-[11px]"></i>
                  <span>{{ selectedVenue()!.address }}</span>
                </p>
              }
              @if (selectedVenue()!.latitude && selectedVenue()!.longitude) {
                <p class="text-xs text-dark/60 flex items-center gap-1 mt-0.5">
                  <i class="fa-solid fa-location-dot text-primary text-[11px]"></i>
                  <span>{{ selectedVenue()!.latitude }}, {{ selectedVenue()!.longitude }}</span>
                </p>
              }
            </div>
            <tf-button
              type="button"
              variant="secondary"
              size="sm"
              (click)="clearVenue()"
              >
              Cambiar Sede
            </tf-button>
          </div>
          <!-- Venue Configuration Selector -->
          <div class="pt-3 border-t border-dark/10 space-y-2">
            <label for="venueConfigPickerSelect" class="block text-xs font-bold uppercase tracking-wider text-dark">
              Configuración de Aforo *
            </label>
            <select
              id="venueConfigPickerSelect"
              [(ngModel)]="currentConfigId"
              (ngModelChange)="onConfigChange($event)"
              class="w-full px-4 py-2.5 rounded-xl border border-dark/20 bg-surface text-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm transition-all"
              >
              <option [ngValue]="null" disabled>Selecciona un aforo para el evento...</option>
              @for (cfg of selectedVenue()!.venue_configurations; track cfg) {
                <option
                  [value]="cfg.id"
                  >
                  {{ cfg.name }} (Capacidad: {{ (cfg.capacity || 0) | number }} personas) {{ cfg.is_default ? '(Predeterminado)' : '' }}
                </option>
              }
            </select>
            @if (selectedVenue()!.venue_configurations.length === 0) {
              <div class="text-xs text-contrast flex items-center justify-between">
                <span>Esta sede no tiene configuraciones de aforo registradas.</span>
                <a [routerLink]="['/venues', selectedVenue()!.id]" target="_blank" class="underline font-semibold">
                  Agregar aforo en otra pestaña
                </a>
              </div>
            }
          </div>
        </div>
      }
    </div>
    `,
})
export class VenuePickerComponent implements OnInit, OnChanges, OnDestroy {
  readonly selectedVenueId = input<string | null>();
  readonly selectedConfigId = input<string | null>();

  readonly venueSelected = output<VenueWithConfigurations>();
  readonly configSelected = output<VenueConfiguration>();
  readonly venueCleared = output<void>();

  private readonly venuesService = inject(VenuesService);

  readonly isLoading = signal(false);
  readonly venues = signal<VenueWithConfigurations[]>([]);
  readonly selectedVenue = signal<VenueWithConfigurations | null>(null);

  searchQuery = '';
  currentConfigId: string | null = null;
  private searchTimeout: ReturnType<typeof setTimeout> | null = null;

  async ngOnInit(): Promise<void> {
    await this.fetchVenues();
    const selectedVenueId = this.selectedVenueId();
    if (selectedVenueId) {
      await this.resolveSelectedVenue(selectedVenueId);
    }
  }

  ngOnDestroy(): void {
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
      this.searchTimeout = null;
    }
  }

  async ngOnChanges(changes: SimpleChanges): Promise<void> {
    if (changes['selectedVenueId'] && !changes['selectedVenueId'].firstChange) {
      const selectedVenueId = this.selectedVenueId();
      if (selectedVenueId) {
        await this.resolveSelectedVenue(selectedVenueId);
      } else {
        this.selectedVenue.set(null);
      }
    }

    if (changes['selectedConfigId']) {
      this.currentConfigId = this.selectedConfigId() || null;
    }
  }

  async fetchVenues(query?: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.venuesService.getVenues(query);
      this.venues.set(data);
    } catch (err) {
      console.error('Error fetching venues in picker:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  onSearchChange(): void {
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
    this.searchTimeout = setTimeout(() => {
      this.fetchVenues(this.searchQuery);
    }, 300);
  }

  private async resolveSelectedVenue(id: string): Promise<void> {
    try {
      const v = await this.venuesService.getVenue(id);
      if (v) {
        this.selectedVenue.set(v);
        const selectedConfigId = this.selectedConfigId();
        if (selectedConfigId) {
          this.currentConfigId = selectedConfigId;
        } else if (v.venue_configurations && v.venue_configurations.length > 0) {
          const defaultCfg = v.venue_configurations.find((c) => c.is_default) || v.venue_configurations[0];
          this.currentConfigId = defaultCfg.id;
          this.configSelected.emit(defaultCfg);
        }
      }
    } catch (err) {
      console.error('Error resolving venue by ID:', err);
    }
  }

  selectVenue(venue: VenueWithConfigurations): void {
    this.selectedVenue.set(venue);
    this.venueSelected.emit(venue);

    if (venue.venue_configurations && venue.venue_configurations.length > 0) {
      const defaultCfg = venue.venue_configurations.find((c) => c.is_default) || venue.venue_configurations[0];
      this.currentConfigId = defaultCfg.id;
      this.configSelected.emit(defaultCfg);
    } else {
      this.currentConfigId = null;
    }
  }

  onConfigChange(configId: string): void {
    const venue = this.selectedVenue();
    if (!venue || !venue.venue_configurations) return;

    const cfg = venue.venue_configurations.find((c) => c.id === configId);
    if (cfg) {
      this.configSelected.emit(cfg);
    }
  }

  clearVenue(): void {
    this.selectedVenue.set(null);
    this.currentConfigId = null;
    this.venueCleared.emit();
    this.fetchVenues();
  }
}
