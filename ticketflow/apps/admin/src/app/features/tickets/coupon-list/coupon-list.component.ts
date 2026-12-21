import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TicketsService } from '../tickets.service';
import { EventsService } from '../../events/events.service';
import { CouponFormComponent } from '../coupon-form/coupon-form.component';
import type {
  Coupon,
  EventWithRelations,
} from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-coupon-list',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    CouponFormComponent,
    DatePipe,
    NgClass
],
  template: `
    <div class="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
      <!-- Breadcrumbs & Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <nav class="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
            <a routerLink="/events" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors flex items-center gap-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Eventos
            </a>
            <span>/</span>
            @if (event()) {
              <a [routerLink]="['/events', event()!.id]" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors">
                {{ event()!.name }}
              </a>
            }
            <span>/</span>
            <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">Cupones</span>
          </nav>
    
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Cupones & Cortesías
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Gestiona descuentos promocionales, pases de prensa y cortesías especiales.
          </p>
        </div>
    
        <div class="flex flex-wrap items-center gap-2.5">
          @if (eventId) {
            <a
              [routerLink]="['/events', eventId, 'tickets']"
              class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
              >
              <i class="fa-solid fa-ticket text-sm" aria-hidden="true"></i>
              <span>Ver Boletos</span>
            </a>
          }
    
          <button
            type="button"
            (click)="openCreateModal()"
            class="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
            >
            <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
            <span>Crear Cupón</span>
          </button>
        </div>
      </div>
    
      <!-- Stats Summary -->
      <section aria-label="Resumen de cupones" class="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total de Cupones</span>
            <i class="fa-solid fa-tags text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ coupons().length }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cupones Activos</span>
            <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ activeCount() }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Canjes Realizados</span>
            <i class="fa-solid fa-users text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ totalUsesCount() }}
          </p>
        </article>
      </section>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando cupones...</p>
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
    
      <!-- Coupons List -->
      @if (!isLoading() && coupons().length > 0) {
        <div class="flex flex-col gap-gutter-md">
          @for (c of coupons(); track c) {
            <div
              class="p-5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
              <!-- Left: Code & Type -->
              <div class="space-y-2 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono text-mono-md font-bold text-light-on-tertiary-container uppercase px-2.5 py-1 rounded-md bg-light-tertiary-container">
                    {{ c.code }}
                  </span>
                  <span
                    class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm"
                [ngClass]="c.is_active
                  ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                  : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
                    >
                    {{ c.is_active ? 'Activo' : 'Inactivo' }}
                  </span>
                  <span class="font-label text-label-sm px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">
                    {{ formatType(c.type) }}
                  </span>
                  @if (c.ticket_sku) {
                    <span
                      class="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-light-surface dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant/70 dark:border-dark-outline-variant/70 inline-flex items-center gap-1"
                      >
                      <i class="fa-solid fa-ticket text-[10px]" aria-hidden="true"></i> SKU: {{ c.ticket_sku }}
                    </span>
                  }
                  @if (!c.ticket_sku) {
                    <span
                      class="font-label text-xs px-2 py-0.5 rounded-md bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                      Todos los boletos
                    </span>
                  }
                </div>
                <div class="flex flex-wrap items-center gap-3 font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Válido desde: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ c.valid_from | date:'mediumDate' }}</strong></span>
                  @if (c.valid_until) {
                    <span>Hasta: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ c.valid_until | date:'mediumDate' }}</strong></span>
                  }
                  @if (!c.valid_until) {
                    <span>Sin vencimiento</span>
                  }
                </div>
              </div>
              <!-- Middle: Discount Amount & Uses -->
              <div class="flex items-center gap-6">
                <div class="text-center">
                  <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Descuento</span>
                  <span class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                    {{ c.type === 'bogo' ? '2x1' : c.value ? (c.type === 'percentage' ? c.value + '%' : '$' + c.value + ' MXN') : '100% Cortesía' }}
                  </span>
                </div>
                <div class="text-center min-w-[90px]">
                  <span class="font-label text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant block">Usos</span>
                  <span class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {{ c.uses_count }} / {{ c.max_uses || '∞' }}
                  </span>
                </div>
              </div>
              <!-- Right: Actions -->
              <div class="flex items-center justify-end gap-2">
                <button
                  type="button"
                  (click)="copyCode(c.code)"
                  class="px-3 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors inline-flex items-center gap-1"
                  title="Copiar código"
                  >
                  <i class="fa-regular fa-copy" aria-hidden="true"></i> Copiar
                </button>
                <button
                  type="button"
                  (click)="editCoupon(c)"
                  class="p-2.5 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:opacity-90 transition-opacity text-xs"
                  title="Editar Cupón"
                  >
                  <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                </button>
                <button
                  type="button"
                  (click)="deleteCoupon(c)"
                  class="p-2.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 transition-opacity text-xs"
                  title="Eliminar Cupón"
                  >
                  <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          }
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && coupons().length === 0) {
        <section
          class="py-12 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3"
          >
          <div class="text-4xl text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-tags" aria-hidden="true"></i>
          </div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay cupones registrados</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Crea códigos promocionales porcentuales (ej. 20% OFF) o cortesías directas para invitados especiales.
          </p>
          <button
            type="button"
            (click)="openCreateModal()"
            class="mt-1 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
            >
            <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
            <span>Crear Primer Cupón</span>
          </button>
        </section>
      }
    
      <!-- Coupon Form Modal -->
      @if (showModal()) {
        <app-coupon-form [eventId]="eventId!"
          [coupon]="selectedCoupon()"
          (saved)="onCouponSaved($event)"
          (cancelled)="closeModal()"
         />
      }
    </div>
    `,
})
export class CouponListComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly ticketsService = inject(TicketsService);
  private readonly eventsService = inject(EventsService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly coupons = signal<Coupon[]>([]);
  readonly event = signal<EventWithRelations | null>(null);

  readonly showModal = signal(false);
  readonly selectedCoupon = signal<Coupon | null>(null);

  eventId: string | null = null;

  readonly activeCount = computed(() =>
    this.coupons().filter((c) => c.is_active).length
  );
  readonly totalUsesCount = computed(() =>
    this.coupons().reduce((acc, c) => acc + (c.uses_count || 0), 0)
  );

  async ngOnInit(): Promise<void> {
    this.eventId = this.route.snapshot.paramMap.get('id');
    if (this.eventId) {
      await this.loadData(this.eventId);
    }
  }

  async loadData(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const [eventData, couponData] = await Promise.all([
        this.eventsService.getEvent(id),
        this.ticketsService.getCoupons(id),
      ]);

      this.event.set(eventData);
      this.coupons.set(couponData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar los cupones';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  formatType(type: string): string {
    switch (type) {
      case 'percentage':
        return 'Porcentual';
      case 'fixed':
        return 'Monto Fijo';
      case 'courtesy':
        return 'Cortesía (100%)';
      case 'bogo':
        return 'Oferta 2x1';
      default:
        return type;
    }
  }

  copyCode(code: string): void {
    navigator.clipboard.writeText(code);
    alert(`Código "${code}" copiado al portapapeles.`);
  }

  openCreateModal(): void {
    this.selectedCoupon.set(null);
    this.showModal.set(true);
  }

  editCoupon(coupon: Coupon): void {
    this.selectedCoupon.set(coupon);
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.selectedCoupon.set(null);
  }

  async onCouponSaved(coupon: Coupon): Promise<void> {
    this.closeModal();
    if (this.eventId) {
      await this.loadData(this.eventId);
    }
  }

  async deleteCoupon(coupon: Coupon): Promise<void> {
    if (coupon.uses_count > 0) {
      if (!confirm(`Este cupón ya ha sido canjeado ${coupon.uses_count} veces. ¿Seguro que deseas eliminarlo?`)) {
        return;
      }
    } else if (!confirm(`¿Estás seguro de eliminar el cupón "${coupon.code}"?`)) {
      return;
    }

    try {
      await this.ticketsService.deleteCoupon(coupon.id);
      if (this.eventId) {
        await this.loadData(this.eventId);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al eliminar cupón');
    }
  }
}
