import {
  Component,
  OnInit,
  effect,
  inject,
  signal,
  input,
  output
} from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import type { TicketTypeWithAvailability } from '@ticketflow/models';
import type { CartTicketItem } from './event-detail.service';
import { WaitlistService } from '../../core/services/waitlist.service';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import { AuthService } from '@ticketflow/data-access';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-ticket-selector',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-lg">
      <!-- Header -->
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Elige tus Boletos
          </h2>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Sin cargos ocultos · Máx. 10 boletos por orden
          </p>
        </div>
        <span class="shrink-0 inline-flex items-center gap-1.5 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-3 py-1 rounded-full font-label text-label-sm">
          <i class="fa-solid fa-clock text-xs" aria-hidden="true"></i>
          <span>15 min</span>
        </span>
      </div>
    
      <!-- Ticket Tiers -->
      @if (ticketTypes().length > 0) {
        <div class="flex flex-col gap-gutter-md" id="ticket-tiers">
          @for (t of ticketTypes(); track t.id) {
            <!-- Available Tier Row -->
            @if (t.available > 0) {
              <div
                data-tier-row
                class="bg-light-surface dark:bg-dark-surface-container-low border rounded-lg p-4 flex items-center justify-between gap-3 transition-colors"
            [ngClass]="getQuantity(t.id) > 0
              ? 'border-light-primary dark:border-dark-primary ring-1 ring-light-primary/20 dark:ring-dark-primary/20'
              : 'border-light-outline-variant dark:border-dark-outline-variant'"
                >
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {{ t.name }}
                    </span>
                    @if (t.sku) {
                      <span class="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ t.sku }}
                      </span>
                    }
                  </div>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ t.description || 'Entrada oficial con código QR' }}
                    <span> · {{ t.available }} disponibles</span>
                  </p>
                  <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                    {{ Number(t.price) === 0 ? 'Cortesía ($0.00 MXN)' : ('$' + (t.price | number:'1.2-2') + ' MXN') }}
                  </span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-action="dec"
                    (click)="decrement(t)"
                    [disabled]="getQuantity(t.id) <= 0 || isReserving()"
                    [attr.aria-label]="'Disminuir ' + t.name"
                    class="w-9 h-9 rounded-md border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                    <i class="fa-solid fa-minus text-xs" aria-hidden="true"></i>
                  </button>
                  <span data-qty class="w-7 text-center font-mono text-mono-md font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {{ getQuantity(t.id) }}
                  </span>
                  <button
                    type="button"
                    data-action="inc"
                    (click)="increment(t)"
                    [disabled]="getQuantity(t.id) >= Math.min(10, t.available) || totalCount >= 10 || isReserving()"
                    [attr.aria-label]="'Aumentar ' + t.name"
                    class="w-9 h-9 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                    <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            }
            <!-- Sold Out Tier Row -->
            @if (t.available <= 0) {
              <div
                class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/50 border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center justify-between gap-3"
                >
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ t.name }}
                    </span>
                    <span role="status" class="inline-flex items-center bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error px-2.5 py-0.5 rounded-full font-label text-xs font-bold">
                      AGOTADO
                    </span>
                  </div>
                  @if (t.description) {
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ t.description }}
                    </p>
                  }
                  <span class="font-mono text-mono-md font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    \${{ t.price | number:'1.2-2' }} MXN
                  </span>
                </div>
                @if (eventId()) {
                  <button
                    type="button"
                    (click)="selectTierForWaitlist(t.id)"
                    class="shrink-0 inline-flex items-center gap-1.5 text-xs font-label font-bold text-light-primary dark:text-dark-primary hover:underline"
                    >
                    <i class="fa-solid fa-bell" aria-hidden="true"></i>
                    <span>Avisarme</span>
                  </button>
                }
              </div>
            }
          }
        </div>
      }
    
      <!-- Empty State -->
      @if (ticketTypes().length === 0) {
        <div
          class="p-8 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2"
          >
          <i class="fa-solid fa-ticket text-3xl opacity-50" aria-hidden="true"></i>
          <span class="font-body text-body-sm">Aún no hay localidades disponibles para la venta.</span>
        </div>
      }
    
      <!-- Live Order Summary -->
      @if (ticketTypes().length > 0 && !allSoldOut) {
        <div
          class="bg-light-surface dark:bg-dark-surface-container-low rounded-lg p-4 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2"
          >
          <div class="flex items-center justify-between text-body-sm font-body">
            <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Boletos (<span id="summary-count" class="tabular-nums font-semibold">{{ totalCount }}</span>)
            </span>
            <span id="summary-subtotal" class="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              \${{ totalPrice | number:'1.2-2' }} MXN
            </span>
          </div>
          <div class="flex items-center justify-between text-body-sm font-body">
            <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargo por servicio</span>
            <span class="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums">$0.00 MXN</span>
          </div>
          <div class="pt-2 mt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
            <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Total</span>
            <span id="summary-total" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              \${{ totalPrice | number:'1.2-2' }} MXN
            </span>
          </div>
        </div>
      }
    
      <!-- Primary Reservation CTA -->
      @if (ticketTypes().length > 0 && !allSoldOut) {
        <button
          id="reserve-btn"
          type="button"
          (click)="onProceed()"
          [disabled]="totalCount === 0 || isReserving()"
          class="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
          @if (!isReserving()) {
            <i class="fa-solid fa-lock text-sm" aria-hidden="true"></i>
          }
          @if (isReserving()) {
            <tf-spinner size="sm" color="primary" />
          }
          <span>
            {{ isReserving()
            ? 'Bloqueando boletos...'
            : totalCount > 0
            ? 'Reservar ' + totalCount + (totalCount === 1 ? ' Boleto' : ' Boletos')
            : 'Selecciona tus boletos' }}
          </span>
        </button>
      }
    
      <!-- Waitlist Box (Visible if event has sold-out tiers) -->
      @if (hasSoldOutTiers && eventId()) {
        <div
          id="waitlist-box"
          class="p-5 rounded-xl bg-light-secondary-container/40 dark:bg-dark-secondary-container/30 border border-light-secondary/40 dark:border-dark-secondary/40 flex flex-col gap-3.5"
          >
          <div class="space-y-1">
            <span class="text-[10px] font-label font-bold uppercase tracking-widest text-light-on-primary-container dark:text-dark-on-primary-container bg-light-primary-container dark:bg-dark-primary-container px-2.5 py-0.5 rounded-full inline-block">
              Lista de Espera Oficial
            </span>
            <h3 class="font-title text-body-md font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
              <i class="fa-solid fa-bell text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
              <span>¿No alcanzaste boletos?</span>
            </h3>
            <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Regístrate y recibe una alerta prioritaria en tu correo si se liberan reservaciones no pagadas o cancelaciones.
            </p>
          </div>
          <!-- Success notification -->
          @if (waitlistSuccessMessage()) {
            <div
              class="p-3.5 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-xs font-semibold flex items-center gap-2"
              >
              <i class="fa-solid fa-circle-check shrink-0" aria-hidden="true"></i>
              <span>{{ waitlistSuccessMessage() }}</span>
            </div>
          }
          <!-- Waitlist Form -->
          @if (!waitlistSuccessMessage()) {
            <div class="flex flex-col gap-3 text-xs">
              <label class="flex flex-col gap-1">
                <span class="font-label font-bold text-light-on-surface dark:text-dark-on-surface">Zona de interés</span>
                <select
                  [(ngModel)]="selectedWaitlistTier"
                  class="w-full px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-body focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                  >
                  <option value="">Cualquier localidad disponible</option>
                  @for (t of ticketTypes(); track t.id) {
                    <option [value]="t.id">
                      {{ t.name }} (\${{ t.price | number:'1.2-2' }} MXN) {{ t.available <= 0 ? '— Agotado' : '' }}
                    </option>
                  }
                </select>
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label font-bold text-light-on-surface dark:text-dark-on-surface">Correo electrónico *</span>
                <input
                  type="email"
                  [(ngModel)]="waitlistEmail"
                  placeholder="tu@correo.com"
                  class="w-full px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-body focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                  />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant">Teléfono / WhatsApp (opcional)</span>
                <input
                  type="tel"
                  [(ngModel)]="waitlistPhone"
                  placeholder="+52 55 1234 5678"
                  class="w-full px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-body focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                  />
              </label>
              @if (waitlistError()) {
                <p class="text-light-error dark:text-dark-error font-bold text-xs">
                  {{ waitlistError() }}
                </p>
              }
              <button
                type="button"
                (click)="submitWaitlist()"
                [disabled]="isSubmittingWaitlist()"
                class="w-full py-2.5 px-4 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label font-bold text-xs transition-opacity shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                @if (isSubmittingWaitlist()) {
                  <tf-spinner size="sm" color="surface" />
                }
                <span>
                  @if (!isSubmittingWaitlist()) {
                    <i class="fa-solid fa-bell mr-1" aria-hidden="true"></i>
                  }
                  {{ isSubmittingWaitlist() ? 'Registrando...' : 'Avisarme al Liberarse Boletos' }}
                </span>
              </button>
            </div>
          }
        </div>
      }
    </div>
    `,
})
export class TicketSelectorComponent implements OnInit {
  readonly eventId = input<string>();
  readonly eventName = input<string>();
  readonly ticketTypes = input<TicketTypeWithAvailability[]>([]);
  readonly isReserving = input(false);
  readonly checkoutRequested = output<CartTicketItem[]>();

  private readonly waitlistService = inject(WaitlistService);
  private readonly metaPixel = inject(MetaPixelService);
  private readonly auth = inject(AuthService);

  protected readonly Math = Math;
  protected readonly Number = Number;

  quantities: Record<string, number> = {};

  selectedWaitlistTier = '';
  waitlistEmail = '';
  waitlistPhone = '';
  readonly isSubmittingWaitlist = signal(false);
  readonly waitlistSuccessMessage = signal<string | null>(null);
  readonly waitlistError = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.ticketTypes();
      this.initQuantities();
    });
  }

  get hasSoldOutTiers(): boolean {
    return this.ticketTypes().some((t) => t.available <= 0);
  }

  get allSoldOut(): boolean {
    const types = this.ticketTypes();
    return types.length > 0 && types.every((t) => t.available <= 0);
  }

  ngOnInit(): void {
    this.initQuantities();
    this.initEmail();
  }

  private initEmail(): void {
    const userEmail = this.auth.user()?.email;
    if (userEmail && !this.waitlistEmail) {
      this.waitlistEmail = userEmail;
    }
  }

  private initQuantities(): void {
    this.quantities = {};
    for (const t of this.ticketTypes()) {
      this.quantities[t.id] = 0;
    }
  }

  getQuantity(ticketId: string): number {
    return this.quantities[ticketId] || 0;
  }

  get totalCount(): number {
    return Object.values(this.quantities).reduce((a, b) => a + b, 0);
  }

  get totalPrice(): number {
    return this.ticketTypes().reduce((acc, t) => {
      const q = this.getQuantity(t.id);
      return acc + q * Number(t.price);
    }, 0);
  }

  increment(t: TicketTypeWithAvailability): void {
    const current = this.getQuantity(t.id);
    const maxAllowed = Math.min(10, t.available);
    if (current < maxAllowed && this.totalCount < 10) {
      this.quantities[t.id] = current + 1;
    }
  }

  decrement(t: TicketTypeWithAvailability): void {
    const current = this.getQuantity(t.id);
    if (current > 0) {
      this.quantities[t.id] = current - 1;
    }
  }

  onProceed(): void {
    const selectedItems: CartTicketItem[] = [];
    for (const t of this.ticketTypes()) {
      const q = this.getQuantity(t.id);
      if (q > 0) {
        selectedItems.push({
          ticketType: t,
          quantity: q,
        });
      }
    }
    this.checkoutRequested.emit(selectedItems);
  }

  selectTierForWaitlist(ticketTypeId: string): void {
    this.selectedWaitlistTier = ticketTypeId;
    this.initEmail();
    if (typeof document !== 'undefined') {
      document.getElementById('waitlist-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async submitWaitlist(): Promise<void> {
    const eventId = this.eventId();
    if (!eventId) return;

    const email = this.waitlistEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.waitlistError.set('Por favor ingresa un correo electrónico válido.');
      return;
    }

    this.isSubmittingWaitlist.set(true);
    this.waitlistError.set(null);

    try {
      const res = await this.waitlistService.joinWaitlist(
        eventId,
        this.selectedWaitlistTier || null,
        email,
        this.waitlistPhone
      );

      if (res.success) {
        this.metaPixel.track('Lead', {
          content_name: this.eventName() || 'Lista de Espera',
          content_category: 'waitlist',
        });
        this.waitlistSuccessMessage.set(
          res.message || '¡Te has unido exitosamente a la lista de espera!'
        );
      } else {
        this.waitlistError.set(res.error || 'No fue posible registrarte en la lista de espera.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al unirse a la lista.';
      this.waitlistError.set(msg);
    } finally {
      this.isSubmittingWaitlist.set(false);
    }
  }
}
