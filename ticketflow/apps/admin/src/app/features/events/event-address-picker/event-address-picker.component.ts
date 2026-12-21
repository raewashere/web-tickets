import {
  Component,
  OnInit,
  effect,
  untracked,
  signal,
  input,
  output
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { MapPickerComponent, MapCoordinates } from '../../venues/map-picker/map-picker.component';
import type { VenueWithConfigurations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

export interface EventCoordinates {
  lat: number;
  lng: number;
}

interface CityPreset {
  name: string;
  lat: number;
  lng: number;
}

@Component({
  selector: 'app-event-address-picker',
  standalone: true,
  imports: [
    FormsModule,
    MapPickerComponent,
    SpinnerComponent
],
  template: `
    <div class="flex flex-col gap-gutter-md">
      <!-- Venue suggestion banner if venue is selected -->
      @if (selectedVenue(); as venue) {
        @if (venue.address || venue.latitude) {
          <div
            class="p-4 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
            <div class="flex items-center gap-2.5">
              <i class="fa-solid fa-landmark text-light-primary dark:text-dark-primary text-base" aria-hidden="true"></i>
              <div>
                <span class="font-label text-label-sm font-bold text-light-on-primary-container dark:text-dark-on-primary-container">Sede seleccionada: {{ venue.name }}</span>
                @if (venue.address) {
                  <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {{ venue.address }}
                  </p>
                }
              </div>
            </div>
            <button
              type="button"
              (click)="useVenueLocation()"
              class="px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-auto inline-flex items-center gap-1.5"
              >
              <i class="fa-solid fa-copy text-xs" aria-hidden="true"></i>
              <span>Usar datos de la sede</span>
            </button>
          </div>
        }
      }
    
      <!-- Address Input -->
      <div>
        <label for="eventAddressInput" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface mb-1.5">
          Dirección del Evento / Recinto
        </label>
    
        <div class="relative flex items-center">
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-light-primary dark:text-dark-primary text-sm" aria-hidden="true">
            <i class="fa-solid fa-map-pin"></i>
          </span>
    
          <input
            id="eventAddressInput"
            type="text"
            [(ngModel)]="address"
            (ngModelChange)="onAddressManualChange()"
            placeholder="Ej. Dakota s/n, Nápoles, Benito Juárez, 03810 Ciudad de México, CDMX"
            class="w-full pl-10 pr-12 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
    
          @if (address) {
            <button
              type="button"
              (click)="clearAddress()"
              title="Borrar texto"
              class="absolute right-2 p-1.5 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors text-xs"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          }
        </div>
    
        <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
          La dirección física se almacena para que los asistentes puedan buscar el show por ubicación y llegar al recinto.
        </p>
      </div>
    
      <!-- Quick City Presets for Map -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Ubicar rápidamente por ciudad:</span>
    
          <button
            type="button"
            (click)="acquireCurrentLocation()"
            [disabled]="isLocating()"
            class="font-label text-label-sm text-light-primary dark:text-dark-primary font-bold hover:underline inline-flex items-center gap-1 disabled:opacity-50"
            >
            @if (!isLocating()) {
              <i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i>
            }
            @if (isLocating()) {
              <tf-spinner size="sm" />
            }
            <span>Mi ubicación GPS</span>
          </button>
        </div>
    
        <div class="flex flex-wrap gap-2">
          @for (city of cityPresets; track city) {
            <button
              type="button"
              (click)="applyPreset(city)"
              class="px-3 py-1 rounded-md font-label text-label-sm bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-primary-container/60 dark:hover:bg-dark-primary-container/50 transition-colors"
              >
              <i class="fa-solid fa-location-dot text-light-primary dark:text-dark-primary mr-1 text-[10px]" aria-hidden="true"></i> {{ city.name }}
            </button>
          }
        </div>
      </div>
    
      <!-- Interactive Map Picker (Leaflet + OpenStreetMap) -->
      <div>
        <admin-map-picker [lat]="currentLat()"
          [lng]="currentLng()"
          (coordinatesChanged)="onMapCoordinatesChanged($event)"
         />
      </div>
    </div>
    `,
})
export class EventAddressPickerComponent implements OnInit {
  readonly initialAddress = input<string | null>();
  readonly initialLat = input<number | null>();
  readonly initialLng = input<number | null>();
  readonly selectedVenue = input<VenueWithConfigurations | null>();

  readonly addressChange = output<string>();
  readonly coordinatesChange = output<EventCoordinates | null>();

  address = '';
  readonly currentLat = signal<number | null>(null);
  readonly currentLng = signal<number | null>(null);
  readonly isLocating = signal(false);

  readonly cityPresets: CityPreset[] = [
    { name: 'CDMX', lat: 19.4326, lng: -99.1332 },
    { name: 'Guadalajara', lat: 20.6597, lng: -103.3496 },
    { name: 'Monterrey', lat: 25.6866, lng: -100.3161 },
    { name: 'Puebla', lat: 19.0414, lng: -98.2063 },
    { name: 'Querétaro', lat: 20.5888, lng: -100.3899 },
    { name: 'Tijuana', lat: 32.5149, lng: -117.0382 },
    { name: 'Cancún', lat: 21.1619, lng: -86.8515 },
  ];

  constructor() {
    effect(() => {
      const initialAddress = this.initialAddress();
      if (initialAddress && initialAddress !== this.address) {
        this.address = initialAddress;
      }
    });

    effect(() => {
      const lat = this.initialLat();
      const lng = this.initialLng();
      if (lat != null && lng != null) {
        this.currentLat.set(Number(lat));
        this.currentLng.set(Number(lng));
      }
    });

    effect(() => {
      const venue = this.selectedVenue();
      if (!venue) return;
      untracked(() => {
        if (!this.address && venue.address) {
          this.address = venue.address;
          this.addressChange.emit(this.address);
        }
        if (this.currentLat() === null && venue.latitude && venue.longitude) {
          this.currentLat.set(venue.latitude);
          this.currentLng.set(venue.longitude);
          this.coordinatesChange.emit({
            lat: venue.latitude,
            lng: venue.longitude,
          });
        }
      });
    });
  }

  ngOnInit(): void {
    const initialAddress = this.initialAddress();
    if (initialAddress) {
      this.address = initialAddress;
    }
    const lat = this.initialLat();
    const lng = this.initialLng();
    if (lat != null && lng != null) {
      this.currentLat.set(Number(lat));
      this.currentLng.set(Number(lng));
    }
  }

  onAddressManualChange(): void {
    this.addressChange.emit(this.address);
  }

  clearAddress(): void {
    this.address = '';
    this.addressChange.emit('');
  }

  useVenueLocation(): void {
    const venue = this.selectedVenue();
    if (!venue) return;

    if (venue.address) {
      this.address = venue.address;
      this.addressChange.emit(this.address);
    } else if (venue.name) {
      this.address = venue.name;
      this.addressChange.emit(this.address);
    }

    if (venue.latitude && venue.longitude) {
      this.currentLat.set(venue.latitude);
      this.currentLng.set(venue.longitude);
      this.coordinatesChange.emit({
        lat: venue.latitude,
        lng: venue.longitude,
      });
    }
  }

  applyPreset(city: CityPreset): void {
    this.currentLat.set(city.lat);
    this.currentLng.set(city.lng);
    this.coordinatesChange.emit({ lat: city.lat, lng: city.lng });
  }

  onMapCoordinatesChanged(coords: MapCoordinates): void {
    this.currentLat.set(coords.lat);
    this.currentLng.set(coords.lng);
    this.coordinatesChange.emit({ lat: coords.lat, lng: coords.lng });
  }

  acquireCurrentLocation(): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      alert('La geolocalización no está disponible en este dispositivo.');
      return;
    }

    this.isLocating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.currentLat.set(pos.coords.latitude);
        this.currentLng.set(pos.coords.longitude);
        this.coordinatesChange.emit({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        this.isLocating.set(false);
      },
      (err) => {
        this.isLocating.set(false);
        console.warn('Geolocation error:', err);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }
}
