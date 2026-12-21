import {
  Component,
  OnInit,
  OnChanges,
  SimpleChanges,
  inject,
  signal,
  input,
  output
} from '@angular/core';

import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { VenuesService } from '../venues.service';
import { AuthService } from '@ticketflow/data-access';
import type { VenueConfiguration } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-venue-config-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SpinnerComponent
],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div>
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {{ config() ? 'Editar Configuración de Aforo' : 'Nueva Configuración de Aforo' }}
            </h3>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Define la capacidad y distribución de los asistentes para este recinto.
            </p>
          </div>
          <button
            type="button"
            (click)="onCancel()"
            class="w-8 h-8 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant flex items-center justify-center transition-colors"
            >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
    
        <!-- Body -->
        <form [formGroup]="configForm" (ngSubmit)="onSubmit()" class="p-6 flex flex-col gap-4">
          <!-- Error alert -->
          @if (errorMessage()) {
            <div
              class="p-3.5 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2"
              >
              <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
              <span>{{ errorMessage() }}</span>
            </div>
          }
    
          <!-- Name -->
          <div>
            <label for="venueConfigNameInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Nombre de la configuración *
            </label>
            <input
              id="venueConfigNameInput"
              type="text"
              formControlName="name"
              placeholder="Ej. General de Pie, Aforo Completo, Modo Teatro"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              />
            @if (configForm.get('name')?.touched && configForm.get('name')?.invalid) {
              <p
                class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                >
                El nombre es obligatorio.
              </p>
            }
          </div>
    
          <!-- Capacity -->
          <div>
            <label for="venueConfigCapacityInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Capacidad máxima (personas) *
            </label>
            <input
              id="venueConfigCapacityInput"
              type="number"
              min="1"
              step="1"
              formControlName="capacity"
              placeholder="Ej. 1500"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
              />
            @if (configForm.get('capacity')?.touched && configForm.get('capacity')?.invalid) {
              <p
                class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                >
                Ingresa una capacidad válida (mínimo 1 persona).
              </p>
            }
          </div>
    
          <!-- Description -->
          <div>
            <label for="venueConfigDescTextarea" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Descripción o Detalles (opcional)
            </label>
            <textarea
              id="venueConfigDescTextarea"
              formControlName="description"
              rows="3"
              placeholder="Ej. Todo el aforo en planta baja de pie, sin gradas laterales..."
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
            ></textarea>
          </div>
    
          <!-- Default Checkbox -->
          <div class="flex items-center gap-3 p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
            <input
              type="checkbox"
              id="is_default"
              formControlName="is_default"
              class="w-4 h-4 rounded text-light-primary focus:ring-light-primary border-light-outline-variant cursor-pointer"
              />
            <label for="is_default" class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer select-none">
              Marcar como configuración predeterminada de esta sede
            </label>
          </div>
    
          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <button
              type="button"
              (click)="onCancel()"
              [disabled]="isSubmitting()"
              class="px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-50"
              >
              Cancelar
            </button>
    
            <button
              type="submit"
              [disabled]="configForm.invalid || isSubmitting()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              @if (!isSubmitting()) {
                <span>{{ config() ? 'Guardar Cambios' : 'Crear Configuración' }}</span>
              }
              @if (isSubmitting()) {
                <span class="inline-flex items-center gap-2">
                  <tf-spinner size="sm" color="white" />
                  <span>Guardando...</span>
                </span>
              }
            </button>
          </div>
        </form>
      </div>
    </div>
    `,
})
export class VenueConfigFormComponent implements OnInit, OnChanges {
  readonly venueId = input.required<string>();
  readonly config = input<VenueConfiguration | null>(null);

  readonly saved = output<VenueConfiguration>();
  readonly cancelled = output<void>();

  private readonly fb = inject(FormBuilder);
  private readonly venuesService = inject(VenuesService);
  private readonly authService = inject(AuthService);

  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  configForm: FormGroup = this.initForm();

  ngOnInit(): void {
    this.populateForm();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.populateForm();
    }
  }

  private initForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      capacity: [null, [Validators.required, Validators.min(1)]],
      description: [''],
      is_default: [false],
    });
  }

  private populateForm(): void {
    const config = this.config();
    if (config) {
      this.configForm.patchValue({
        name: config.name,
        capacity: config.capacity,
        description: config.description || '',
        is_default: config.is_default || false,
      });
    } else {
      this.configForm.reset({
        name: '',
        capacity: null,
        description: '',
        is_default: false,
      });
    }
  }

  onCancel(): void {
    this.cancelled.emit();
  }

  async onSubmit(): Promise<void> {
    if (this.configForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const val = this.configForm.value;
    const userId = this.authService.user()?.id;

    try {
      const config = this.config();
      if (config) {
        const updated = await this.venuesService.updateConfiguration(
          config.id,
          {
            venue_id: this.venueId(),
            name: val.name,
            capacity: Number(val.capacity),
            description: val.description || null,
            is_default: Boolean(val.is_default),
          },
          userId
        );
        this.saved.emit(updated);
      } else {
        const created = await this.venuesService.createConfiguration(
          {
            venue_id: this.venueId(),
            name: val.name,
            capacity: Number(val.capacity),
            description: val.description || null,
            is_default: Boolean(val.is_default),
          },
          userId
        );
        this.saved.emit(created);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar la configuración';
      this.errorMessage.set(msg);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
