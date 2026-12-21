import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { VenuesService, UpsertVenueDto } from '../venues.service';
import { AuthService } from '@ticketflow/data-access';
import { MapPickerComponent, MapCoordinates } from '../map-picker/map-picker.component';
import {
  FileUploadComponent,
  SpinnerComponent,
} from '@ticketflow/shared-ui';

interface CityPreset {
  name: string;
  lat: number;
  lng: number;
}

@Component({
  selector: 'app-venue-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterModule,
    MapPickerComponent,
    FileUploadComponent,
    SpinnerComponent
],
  template: `
    <div class="max-w-4xl mx-auto flex flex-col gap-gutter-xl">
      <!-- Breadcrumb & Header -->
      <div>
        <nav class="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
          <a routerLink="/venues" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors flex items-center gap-1">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
            Sedes
          </a>
          <span>/</span>
          <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">
            {{ isEditMode() ? 'Editar Sede' : 'Nueva Sede' }}
          </span>
        </nav>
    
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {{ isEditMode() ? 'Editar Sede' : 'Registrar Nueva Sede' }}
            </h1>
            <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              {{ isEditMode()
              ? 'Actualiza los datos del recinto y mapa de distribución.'
              : 'Registra un recinto para programar tus eventos y aforos.' }}
            </p>
          </div>
    
          @if (isEditMode() && venueId) {
            <a
              [routerLink]="['/venues', venueId]"
              class="inline-flex items-center justify-center px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 transition-colors self-start sm:self-auto"
              >
              Ver Detalle
            </a>
          }
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando datos de la sede...</p>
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
    
      <!-- Form -->
      @if (!isLoading()) {
        <form [formGroup]="venueForm" (ngSubmit)="onSubmit()" class="flex flex-col gap-gutter-xl">
          <!-- Basic Info Card -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Información Principal
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Nombre y datos de identificación del recinto
              </p>
            </div>
            <div class="flex flex-col gap-gutter-md">
              <!-- Name -->
              <div>
                <label for="venueNameInput" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface mb-1.5">
                  Nombre de la Sede o Recinto *
                </label>
                <input
                  id="venueNameInput"
                  type="text"
                  formControlName="name"
                  placeholder="Ej. Pepsi Center WTC, Foro Sol, Auditorio Telmex..."
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
                @if (venueForm.get('name')?.touched && venueForm.get('name')?.invalid) {
                  <p
                    class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                    >
                    El nombre de la sede es obligatorio.
                  </p>
                }
              </div>
              <!-- Address -->
              <div>
                <label for="venueAddressInput" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface mb-1.5">
                  Dirección de la Sede o Recinto
                </label>
                <input
                  id="venueAddressInput"
                  type="text"
                  formControlName="address"
                  placeholder="Ej. Dakota s/n, Nápoles, Benito Juárez, 03810 Ciudad de México, CDMX"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
                <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  Dirección física para ubicar el recinto y que los asistentes puedan encontrarlo fácilmente.
                </p>
              </div>
              <!-- Verified Toggle (Only shown for privileged users or when editing) -->
              @if (canManageVerification()) {
                <div class="flex items-center gap-3 p-3.5 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                  <input
                    type="checkbox"
                    id="verified"
                    formControlName="verified"
                    class="w-4 h-4 rounded text-light-primary focus:ring-light-primary border-light-outline-variant cursor-pointer"
                    />
                  <label for="verified" class="font-label text-label-sm font-semibold text-light-on-primary-container dark:text-dark-on-primary-container cursor-pointer select-none">
                    Sede Verificada (Oficial)
                  </label>
                </div>
              }
            </div>
          </section>
          <!-- Location Card -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Ubicación Geográfica
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Haz clic en el mapa para seleccionar la ubicación del recinto
              </p>
            </div>
            <div class="flex flex-col gap-gutter-md">
              <!-- Quick City Presets -->
              <div>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">Accesos directos por ciudad:</p>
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
              <admin-map-picker [lat]="venueForm.get('latitude')?.value"
                [lng]="venueForm.get('longitude')?.value"
                (coordinatesChanged)="onMapCoordinatesChanged($event)"
               />
            </div>
          </section>
          <!-- Floor Plan / Map Upload Card -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Croquis / Plano del Recinto
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Sube una imagen con la distribución de zonas o asientos
              </p>
            </div>
            <div class="flex flex-col gap-3">
              <tf-file-upload label="Subir croquis de la sede"
                hint="Formatos recomendados: PNG, JPG, WEBP o PDF (Máx. 10MB)"
                accept="image/*,application/pdf"
                [maxSizeMb]="10"
                [previewUrl]="previewMapUrl()"
                (fileSelected)="onMapFileSelected($event)"
               />
              @if (previewMapUrl()) {
                <div class="flex items-center justify-between font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
                  <span>Croquis listo para guardar</span>
                  <button
                    type="button"
                    (click)="removeMap()"
                    class="font-label text-label-sm text-light-error dark:text-dark-error hover:underline font-semibold"
                    >
                    Eliminar croquis
                  </button>
                </div>
              }
            </div>
          </section>
          <!-- Action Buttons -->
          <div class="flex items-center justify-between pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <a
              routerLink="/venues"
              class="inline-flex items-center justify-center px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
              >
              Cancelar
            </a>
            <button
              type="submit"
              [disabled]="venueForm.invalid || isSubmitting()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              @if (!isSubmitting()) {
                <span>{{ isEditMode() ? 'Guardar Cambios' : 'Registrar Sede' }}</span>
              }
              @if (isSubmitting()) {
                <span class="inline-flex items-center gap-2">
                  <tf-spinner size="sm" />
                  <span>Guardando...</span>
                </span>
              }
            </button>
          </div>
        </form>
      }
    </div>
    `,
})
export class VenueFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly venuesService = inject(VenuesService);
  private readonly authService = inject(AuthService);

  readonly isLoading = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isEditMode = signal(false);
  readonly previewMapUrl = signal<string | null>(null);

  venueId: string | null = null;
  selectedMapFile: File | null = null;

  readonly cityPresets: CityPreset[] = [
    { name: 'CDMX (Centro)', lat: 19.4326, lng: -99.1332 },
    { name: 'Guadalajara', lat: 20.6597, lng: -103.3496 },
    { name: 'Monterrey', lat: 25.6866, lng: -100.3161 },
    { name: 'Puebla', lat: 19.0414, lng: -98.2063 },
    { name: 'Querétaro', lat: 20.5888, lng: -100.3899 },
    { name: 'Tijuana', lat: 32.5149, lng: -117.0382 },
    { name: 'Cancún', lat: 21.1619, lng: -86.8515 },
  ];

  venueForm: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    address: ['', [Validators.maxLength(300)]],
    latitude: [null],
    longitude: [null],
    verified: [false],
  });

  get googleMapsUrl(): string {
    const lat = this.venueForm.get('latitude')?.value;
    const lng = this.venueForm.get('longitude')?.value;
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }

  hasCoordinates(): boolean {
    const lat = this.venueForm.get('latitude')?.value;
    const lng = this.venueForm.get('longitude')?.value;
    return lat !== null && lng !== null && lat !== '' && lng !== '';
  }

  canManageVerification(): boolean {
    return this.authService.isAdmin();
  }

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'new') {
      this.venueId = id;
      this.isEditMode.set(true);
      await this.loadVenue(id);
    }
  }

  private async loadVenue(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const venue = await this.venuesService.getVenue(id);
      if (!venue) {
        this.errorMessage.set('La sede solicitada no fue encontrada.');
        return;
      }

      this.venueForm.patchValue({
        name: venue.name,
        address: venue.address || '',
        latitude: venue.latitude,
        longitude: venue.longitude,
        verified: venue.verified,
      });

      if (venue.map_url) {
        this.previewMapUrl.set(venue.map_url);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar la sede';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  applyPreset(preset: CityPreset): void {
    this.venueForm.patchValue({
      latitude: preset.lat,
      longitude: preset.lng,
    });
    this.venueForm.markAsDirty();
  }

  /** Receives coordinates from the MapPickerComponent and patches the form. */
  onMapCoordinatesChanged(coords: MapCoordinates): void {
    this.venueForm.patchValue({
      latitude:  coords.lat,
      longitude: coords.lng,
    });
    this.venueForm.markAsDirty();
  }

  onMapFileSelected(file: File): void {
    this.selectedMapFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.previewMapUrl.set(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  removeMap(): void {
    this.selectedMapFile = null;
    this.previewMapUrl.set(null);
  }

  async onSubmit(): Promise<void> {
    if (this.venueForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const val = this.venueForm.value;
    const userId = this.authService.user()?.id;

    const dto: UpsertVenueDto = {
      name: val.name,
      address: val.address?.trim() || null,
      latitude: val.latitude !== null && val.latitude !== '' ? Number(val.latitude) : null,
      longitude: val.longitude !== null && val.longitude !== '' ? Number(val.longitude) : null,
      map_url: this.previewMapUrl(),
      verified: Boolean(val.verified),
    };

    try {
      if (this.isEditMode() && this.venueId) {
        const updated = await this.venuesService.updateVenue(
          this.venueId,
          dto,
          this.selectedMapFile || undefined,
          userId
        );
        this.router.navigate(['/venues', updated.id]);
      } else {
        const created = await this.venuesService.createVenue(
          dto,
          this.selectedMapFile || undefined,
          userId
        );
        this.router.navigate(['/venues', created.id]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar la sede';
      this.errorMessage.set(msg);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
