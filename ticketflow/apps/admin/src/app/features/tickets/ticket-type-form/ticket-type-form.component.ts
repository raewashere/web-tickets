import {
  Component,
  OnInit,
  effect,
  inject,
  signal,
  linkedSignal,
  input,
  output
} from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { TicketsService } from '../tickets.service';
import { AuthService } from '@ticketflow/data-access';
import type { TicketType } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-ticket-type-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SpinnerComponent,
    RouterModule,
    DecimalPipe,
    NgClass
],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div>
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {{ activeTicket() ? 'Editar Tipo de Boleto' : 'Nuevo Tipo de Boleto' }}
            </h3>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Define la tarifa, SKU, aforo y descripción para esta localidad.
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
    
        <!-- Body Form -->
        <form [formGroup]="ticketForm" (ngSubmit)="onSubmit()" class="p-6 flex flex-col gap-4">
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
            <label for="ticketTypeNameInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Nombre de la Localidad *
            </label>
            <input
              id="ticketTypeNameInput"
              type="text"
              formControlName="name"
              (input)="onNameChange()"
              placeholder="Ej. VIP Front Row, Preferente A, General"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              />
            @if (ticketForm.get('name')?.touched && ticketForm.get('name')?.invalid) {
              <p
                class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                >
                El nombre del boleto es obligatorio.
              </p>
            }
          </div>
    
          <!-- SKU -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label for="ticketTypeSkuInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Código SKU único *
              </label>
              <button
                type="button"
                (click)="autoSuggestSku()"
                class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline font-semibold inline-flex items-center gap-1"
                >
                <i class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true"></i> Sugerir SKU
              </button>
            </div>
            <input
              id="ticketTypeSkuInput"
              type="text"
              formControlName="sku"
              placeholder="Ej. VIP-01, GEN-100"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md uppercase"
              />
            @if (ticketForm.get('sku')?.touched && ticketForm.get('sku')?.invalid) {
              <p
                class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                >
                El SKU es obligatorio y debe ser único para este show.
              </p>
            }
          </div>
    
          <!-- Price and Stock Row -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <!-- Price -->
            <div>
              <label for="ticketTypePriceInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Precio de Venta ($ MXN) *
              </label>
              <input
                id="ticketTypePriceInput"
                type="number"
                min="0"
                step="0.01"
                formControlName="price"
                placeholder="500.00"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                />
            </div>
    
            <!-- Stock -->
            <div>
              <label for="ticketTypeStockInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Boletos Disponibles (Stock) *
              </label>
              <input
                id="ticketTypeStockInput"
                type="number"
                min="1"
                [max]="remainingCapacity !== null ? remainingCapacity : null"
                step="1"
                formControlName="stock"
                placeholder="100"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                />
              <!-- Venue capacity helper -->
              @if (venueCapacity() !== null) {
                <div class="mt-2 p-2.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 font-body text-[11px] space-y-0.5">
                  <div class="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>Aforo total del recinto:</span>
                    <span class="font-mono font-bold tabular-nums">{{ venueCapacity() }}</span>
                  </div>
                  <div class="flex justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>Asignados en otras localidades:</span>
                    <span class="font-mono font-bold tabular-nums">{{ usedStock() }}</span>
                  </div>
                  <div
                    class="flex justify-between font-bold pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                  [ngClass]="(remainingCapacity ?? 0) > 0
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-error dark:text-dark-error'"
                    >
                    <span>Disponibles para esta localidad:</span>
                    <span class="font-mono tabular-nums">{{ remainingCapacity }}</span>
                  </div>
                </div>
              }
              @if (ticketForm.get('stock')?.errors?.['max']) {
                <p
                  class="font-body text-xs text-light-error dark:text-dark-error mt-1 font-semibold"
                  >
                  El stock supera la capacidad disponible del recinto (máx. {{ remainingCapacity }} boletos).
                </p>
              }
            </div>
          </div>
    
          <!-- Live Commission Calculation Box -->
          <div class="p-4 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-light-outline-variant/70 dark:border-dark-outline-variant/70 space-y-1.5 text-xs">
            <div class="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span class="font-body">Precio base al comprador:</span>
              <span class="font-mono font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">\${{ getCommission().basePrice | number:'1.2-2' }}</span>
            </div>
            <div class="flex items-center justify-between text-light-error dark:text-dark-error">
              <span class="font-body">Comisión de plataforma (20%):</span>
              <span class="font-mono font-bold tabular-nums">-\${{ getCommission().commissionAmount | number:'1.2-2' }}</span>
            </div>
            <div class="pt-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between font-bold text-sm">
              <span class="font-label text-light-on-primary-container dark:text-dark-on-primary-container">Neto recibido por el artista:</span>
              <span class="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums">\${{ getCommission().netToArtist | number:'1.2-2' }}</span>
            </div>
          </div>
    
          <!-- Description -->
          <div>
            <label for="ticketTypeDescInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Beneficios / Qué incluye (opcional)
            </label>
            <textarea
              id="ticketTypeDescInput"
              formControlName="description"
              rows="2"
              placeholder="Ej. Acceso preferencial, foto con el artista, póster de regalo..."
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm resize-none"
            ></textarea>
          </div>
    
          <!-- Active checkbox -->
          <div class="flex items-center gap-3 p-3 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
            <input
              type="checkbox"
              id="is_active"
              formControlName="is_active"
              class="w-4 h-4 rounded text-light-primary focus:ring-light-primary border-light-outline-variant cursor-pointer"
              />
            <label for="is_active" class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer select-none">
              Habilitado para la venta en taquilla pública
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
              [disabled]="ticketForm.invalid || isSubmitting()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              @if (!isSubmitting()) {
                <span>{{ activeTicket() ? 'Guardar Cambios' : 'Crear Boleto' }}</span>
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
export class TicketTypeFormComponent implements OnInit {
  readonly eventId = input<string>('');
  readonly ticket = input<TicketType | null>(null);
  readonly venueCapacity = input<number | null>(null);
  readonly usedStock = input(0);

  readonly resolvedEventId = linkedSignal(() => this.eventId());
  readonly activeTicket = linkedSignal(() => this.ticket());

  readonly saved = output<TicketType>();
  readonly cancelled = output<void>();

  private readonly fb = inject(FormBuilder);
  private readonly ticketsService = inject(TicketsService);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** true when rendered as a routed page (not as a modal input component) */
  readonly isPageMode = signal(false);

  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isLoadingTicket = signal(false);

  ticketForm: FormGroup = this.initForm();

  constructor() {
    effect(() => {
      this.activeTicket();
      this.populateForm();
    });

    effect(() => {
      this.venueCapacity();
      this.usedStock();
      this.activeTicket();
      this.updateStockValidator();
    });
  }

  get remainingCapacity(): number | null {
    const cap = this.venueCapacity();
    if (cap === null) return null;
    const current = this.activeTicket();
    const myCurrentStock = current ? Number(current.stock || 0) : 0;
    return Math.max(0, cap - this.usedStock() + myCurrentStock);
  }

  ngOnInit(): void {
    // Page-mode: read eventId and optional tid from route params
    const routeEventId = this.route.snapshot.paramMap.get('id');
    const routeTid = this.route.snapshot.paramMap.get('tid');

    if (routeEventId && !this.resolvedEventId()) {
      this.resolvedEventId.set(routeEventId);
      this.isPageMode.set(true);

      if (routeTid) {
        // Edit mode: load existing ticket type
        this.isLoadingTicket.set(true);
        this.ticketsService.getTicketTypeById(routeTid).then((tt) => {
          this.activeTicket.set(tt);
          this.populateForm();
          this.isLoadingTicket.set(false);
        }).catch(() => {
          this.errorMessage.set('No se pudo cargar el tipo de boleto.');
          this.isLoadingTicket.set(false);
        });
      } else {
        this.populateForm();
      }
    } else {
      this.populateForm();
    }
  }

  private updateStockValidator(): void {
    const maxStock = this.remainingCapacity;
    const stockControl = this.ticketForm?.get('stock');
    if (!stockControl) return;

    const validators = [Validators.required, Validators.min(1)];
    if (maxStock !== null && maxStock >= 0) {
      validators.push(Validators.max(maxStock));
    }
    stockControl.setValidators(validators);
    stockControl.updateValueAndValidity();
  }


  private initForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      sku: ['', [Validators.required, Validators.maxLength(50)]],
      price: [null, [Validators.required, Validators.min(0)]],
      stock: [null, [Validators.required, Validators.min(1)]],
      description: [''],
      is_active: [true],
    });
  }

  private populateForm(): void {
    const current = this.activeTicket();
    if (current) {
      this.ticketForm.patchValue({
        name: current.name,
        sku: current.sku,
        price: current.price,
        stock: current.stock,
        description: current.description || '',
        is_active: current.is_active,
      });
    } else {
      this.ticketForm.reset({
        name: '',
        sku: '',
        price: null,
        stock: null,
        description: '',
        is_active: true,
      });
    }
  }

  onNameChange(): void {
    if (!this.activeTicket() && !this.ticketForm.get('sku')?.dirty) {
      const name = this.ticketForm.get('name')?.value || '';
      if (name.length >= 3) {
        this.ticketForm.patchValue({
          sku: this.ticketsService.suggestSku(name),
        });
      }
    }
  }

  autoSuggestSku(): void {
    const name = this.ticketForm.get('name')?.value || 'TCK';
    this.ticketForm.patchValue({
      sku: this.ticketsService.suggestSku(name),
    });
    this.ticketForm.get('sku')?.markAsDirty();
  }

  getCommission() {
    const price = Number(this.ticketForm.get('price')?.value) || 0;
    return this.ticketsService.calculateCommission(price);
  }

  onCancel(): void {
    if (this.isPageMode()) {
      this.router.navigate(['/events', this.resolvedEventId(), 'tickets']);
    } else {
      this.cancelled.emit();
    }
  }

  async onSubmit(): Promise<void> {
    if (this.ticketForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const val = this.ticketForm.value;
    const userId = this.authService.user()?.id;
    const currentTicket = this.activeTicket();
    const targetEventId = this.resolvedEventId();

    try {
      if (currentTicket) {
        const updated = await this.ticketsService.updateTicketType(
          currentTicket.id,
          {
            event_id: targetEventId,
            name: val.name,
            sku: val.sku,
            price: Number(val.price),
            stock: Number(val.stock),
            description: val.description || null,
            is_active: Boolean(val.is_active),
          },
          userId
        );
        if (this.isPageMode()) {
          this.router.navigate(['/events', targetEventId, 'tickets']);
        } else {
          this.saved.emit(updated);
        }
      } else {
        const created = await this.ticketsService.createTicketType(
          {
            event_id: targetEventId,
            name: val.name,
            sku: val.sku,
            price: Number(val.price),
            stock: Number(val.stock),
            description: val.description || null,
            is_active: Boolean(val.is_active),
          },
          userId
        );
        if (this.isPageMode()) {
          this.router.navigate(['/events', targetEventId, 'tickets']);
        } else {
          this.saved.emit(created);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el tipo de boleto';
      this.errorMessage.set(msg);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
