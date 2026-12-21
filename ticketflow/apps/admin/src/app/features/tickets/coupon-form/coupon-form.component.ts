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
import { DecimalPipe } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { TicketsService } from '../tickets.service';
import { AuthService } from '@ticketflow/data-access';
import type { Coupon, CouponType, TicketType } from '@ticketflow/models';
import { DateTimeInputComponent, SpinnerComponent } from '@ticketflow/shared-ui';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-coupon-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SpinnerComponent,
    DateTimeInputComponent,
    RouterModule,
    DecimalPipe
],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div>
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {{ activeCoupon() ? 'Editar Cupón de Descuento' : 'Nuevo Cupón o Cortesía' }}
            </h3>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Crea códigos promocionales porcentuales, fijos o pases 100% cortesía.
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
    
        <!-- Form Body -->
        <form [formGroup]="couponForm" (ngSubmit)="onSubmit()" class="p-6 flex flex-col gap-4">
          <!-- Error alert -->
          @if (errorMessage()) {
            <div
              class="p-3.5 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2"
              >
              <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
              <span>{{ errorMessage() }}</span>
            </div>
          }
    
          <!-- Code -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label for="couponCodeInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Código Promocional *
              </label>
              <button
                type="button"
                (click)="autoGenerateCode()"
                class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline font-semibold inline-flex items-center gap-1"
                >
                <i class="fa-solid fa-dice text-xs" aria-hidden="true"></i> Generar Código
              </button>
            </div>
            <input
              id="couponCodeInput"
              type="text"
              formControlName="code"
              placeholder="Ej. PRENSA-2026, VIP10, AMIGOS50"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md uppercase"
              />
            @if (couponForm.get('code')?.touched && couponForm.get('code')?.invalid) {
              <p
                class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                >
                El código es obligatorio (mínimo 3 caracteres).
              </p>
            }
          </div>
    
          <!-- Type & Value Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <!-- Coupon Type -->
            <div>
              <label for="couponTypeSelect" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Tipo de Descuento *
              </label>
              <select
                id="couponTypeSelect"
                formControlName="type"
                (change)="onTypeChange()"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                >
                <option value="percentage">Porcentaje (%)</option>
                <option value="fixed">Monto Fijo ($ MXN)</option>
                <option value="courtesy">Cortesía Total (100%)</option>
                <option value="bogo">Oferta 2x1</option>
              </select>
            </div>
    
            <!-- 2x1 explanation -->
            @if (couponForm.get('type')?.value === 'bogo') {
              <div
                class="p-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-body text-xs flex items-start gap-2"
                >
                <i class="fa-solid fa-gift mt-0.5 shrink-0" aria-hidden="true"></i>
                <span>Por cada 2 boletos del mismo tipo, 1 es gratis (ej. 4 boletos → paga 2).</span>
              </div>
            }
    
            <!-- Value (conditional) -->
            @if (couponForm.get('type')?.value !== 'courtesy' && couponForm.get('type')?.value !== 'bogo') {
              <div>
                <label for="couponValueInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                  {{ couponForm.get('type')?.value === 'percentage' ? 'Porcentaje (%) *' : 'Monto Fijo ($ MXN) *' }}
                </label>
                <input
                  id="couponValueInput"
                  type="number"
                  min="1"
                  [max]="couponForm.get('type')?.value === 'percentage' ? 100 : 999999"
                  step="any"
                  formControlName="value"
                  [placeholder]="couponForm.get('type')?.value === 'percentage' ? 'Ej. 25' : 'Ej. 150'"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                  />
              </div>
            }
          </div>
    
          <!-- Ticket Type / SKU association -->
          <div>
            <label for="couponTicketSkuSelect" class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5 flex items-center gap-1.5">
              <i class="fa-solid fa-ticket text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Aplicar a Tipo de Boleto (por SKU)
            </label>
            <select
              id="couponTicketSkuSelect"
              formControlName="ticket_sku"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              >
              <option value="">Todos los tipos de boleto (Sin restricción de SKU)</option>
              @for (tt of ticketTypes(); track tt) {
                <option [value]="tt.sku">
                  {{ tt.name }} (SKU: {{ tt.sku }}) — \${{ tt.price | number:'1.2-2' }} MXN
                </option>
              }
            </select>
            <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Si seleccionas un tipo de boleto específico, el descuento o cortesía se aplicará únicamente a los boletos con ese SKU.
            </p>
          </div>
    
          <!-- Max Uses -->
          <div>
            <label for="couponMaxUsesInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
              Límite Máximo de Usos (dejar vacío para ilimitado)
            </label>
            <input
              id="couponMaxUsesInput"
              type="number"
              min="1"
              step="1"
              formControlName="max_uses"
              placeholder="Ilimitado"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
              />
          </div>
    
          <!-- Validity Dates -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <!-- Valid From -->
            <div>
              <label for="couponValidFrom" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Válido Desde * <span class="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(dd/MM/aaaa)</span>
              </label>
              <tf-date-time-input inputId="couponValidFrom"
                formControlName="valid_from"
                [includeTime]="true"
                [required]="true"
                ariaLabel="Fecha de inicio del cupón en formato dd/MM/aaaa"
               />
            </div>
    
            <!-- Valid Until -->
            <div>
              <label for="couponValidUntil" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Válido Hasta (opcional)
              </label>
              <tf-date-time-input inputId="couponValidUntil"
                formControlName="valid_until"
                [includeTime]="true"
                ariaLabel="Fecha de expiración del cupón en formato dd/MM/aaaa"
               />
            </div>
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
              Cupón activo y disponible para canjear en taquilla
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
              [disabled]="couponForm.invalid || isSubmitting()"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              @if (!isSubmitting()) {
                <span>{{ activeCoupon() ? 'Guardar Cambios' : 'Crear Cupón' }}</span>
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
export class CouponFormComponent implements OnInit {
  readonly eventId = input<string>('');
  readonly coupon = input<Coupon | null>(null);

  readonly resolvedEventId = linkedSignal(() => this.eventId());
  readonly activeCoupon = linkedSignal(() => this.coupon());

  readonly saved = output<Coupon>();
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
  readonly isLoadingCoupon = signal(false);
  readonly ticketTypes = signal<TicketType[]>([]);

  couponForm: FormGroup = this.initForm();

  constructor() {
    effect(() => {
      this.activeCoupon();
      this.populateForm();
    });

    effect(() => {
      const targetId = this.resolvedEventId();
      if (targetId) {
        void this.loadTicketTypes();
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const routeEventId = this.route.snapshot.paramMap.get('id');
    const routeCid = this.route.snapshot.paramMap.get('cid');

    if (routeEventId && !this.resolvedEventId()) {
      this.resolvedEventId.set(routeEventId);
      this.isPageMode.set(true);
    }

    if (this.resolvedEventId()) {
      await this.loadTicketTypes();
    }

    if (this.isPageMode() && routeCid) {
      this.isLoadingCoupon.set(true);
      try {
        const c = await this.ticketsService.getCouponById(routeCid);
        this.activeCoupon.set(c);
        this.populateForm();
      } catch {
        this.errorMessage.set('No se pudo cargar el cupón.');
      } finally {
        this.isLoadingCoupon.set(false);
      }
    } else {
      this.populateForm();
    }
  }

  async loadTicketTypes(): Promise<void> {
    const targetId = this.resolvedEventId();
    if (!targetId) return;
    try {
      const tickets = await this.ticketsService.getTicketTypes(targetId);
      this.ticketTypes.set(tickets);
    } catch (err) {
      console.error('Error loading ticket types for coupon form:', err);
    }
  }

  private initForm(): FormGroup {
    return this.fb.group({
      code: ['', [Validators.required, Validators.minLength(3)]],
      type: ['percentage', [Validators.required]],
      ticket_sku: [''],
      value: [10, [Validators.min(1)]],
      max_uses: [null],
      valid_from: [this.formatDatetime(new Date()), [Validators.required]],
      valid_until: [null],
      is_active: [true],
    });
  }

  private populateForm(): void {
    const current = this.activeCoupon();
    if (current) {
      this.couponForm.patchValue({
        code: current.code,
        type: current.type,
        ticket_sku: current.ticket_sku || '',
        value: current.value,
        max_uses: current.max_uses,
        valid_from: current.valid_from ? this.formatDatetime(new Date(current.valid_from)) : '',
        valid_until: current.valid_until ? this.formatDatetime(new Date(current.valid_until)) : '',
        is_active: current.is_active,
      });
    } else {
      this.couponForm.reset({
        code: this.ticketsService.generateRandomCode(),
        type: 'percentage',
        ticket_sku: '',
        value: 15,
        max_uses: null,
        valid_from: this.formatDatetime(new Date()),
        valid_until: null,
        is_active: true,
      });
    }
  }

  onTypeChange(): void {
    const type = this.couponForm.get('type')?.value;
    if (type === 'courtesy' || type === 'bogo') {
      this.couponForm.get('value')?.clearValidators();
      this.couponForm.get('value')?.setValue(null);
    } else if (type === 'percentage') {
      this.couponForm.get('value')?.setValidators([Validators.required, Validators.min(1), Validators.max(100)]);
      if (!this.couponForm.get('value')?.value) this.couponForm.get('value')?.setValue(10);
    } else {
      this.couponForm.get('value')?.setValidators([Validators.required, Validators.min(1)]);
      if (!this.couponForm.get('value')?.value) this.couponForm.get('value')?.setValue(50);
    }
    this.couponForm.get('value')?.updateValueAndValidity();
  }

  autoGenerateCode(): void {
    this.couponForm.patchValue({
      code: this.ticketsService.generateRandomCode(),
    });
  }

  private formatDatetime(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  onCancel(): void {
    if (this.isPageMode()) {
      this.router.navigate(['/events', this.resolvedEventId(), 'coupons']);
    } else {
      this.cancelled.emit();
    }
  }

  async onSubmit(): Promise<void> {
    if (this.couponForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const val = this.couponForm.value;
    const userId = this.authService.user()?.id;
    const ticketSku = val.ticket_sku?.trim() ? val.ticket_sku.trim().toUpperCase() : null;
    const currentCoupon = this.activeCoupon();
    const targetEventId = this.resolvedEventId();

    try {
      if (currentCoupon) {
        const updated = await this.ticketsService.updateCoupon(
          currentCoupon.id,
          {
            event_id: targetEventId,
            ticket_sku: ticketSku,
            code: val.code,
            type: val.type as CouponType,
            value: val.type === 'courtesy' || val.type === 'bogo' ? null : Number(val.value),
            max_uses: val.max_uses ? Number(val.max_uses) : null,
            valid_from: new Date(val.valid_from).toISOString(),
            valid_until: val.valid_until ? new Date(val.valid_until).toISOString() : null,
            is_active: Boolean(val.is_active),
          },
          userId
        );
        if (this.isPageMode()) {
          this.router.navigate(['/events', targetEventId, 'coupons']);
        } else {
          this.saved.emit(updated);
        }
      } else {
        const created = await this.ticketsService.createCoupon(
          {
            event_id: targetEventId,
            ticket_sku: ticketSku,
            code: val.code,
            type: val.type as CouponType,
            value: val.type === 'courtesy' || val.type === 'bogo' ? null : Number(val.value),
            max_uses: val.max_uses ? Number(val.max_uses) : null,
            valid_from: new Date(val.valid_from).toISOString(),
            valid_until: val.valid_until ? new Date(val.valid_until).toISOString() : null,
            is_active: Boolean(val.is_active),
          },
          userId
        );
        if (this.isPageMode()) {
          this.router.navigate(['/events', targetEventId, 'coupons']);
        } else {
          this.saved.emit(created);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el cupón';
      this.errorMessage.set(msg);
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
