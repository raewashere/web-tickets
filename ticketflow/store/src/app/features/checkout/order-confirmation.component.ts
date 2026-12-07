import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SupabaseService, AuthService } from '@ticketflow/data-access';
import type { OrderWithRelations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-order-confirmation',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    SpinnerComponent,
  ],
  template: `
    <div class="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-gutter-lg">
      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-24 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg" color="primary"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando confirmación de tu compra...</p>
      </div>

      <!-- Main Confirmation View -->
      <div *ngIf="!isLoading() && order()" class="flex flex-col gap-gutter-lg animate-fade-in">
        <!-- Success Hero Header -->
        <div class="text-center flex flex-col items-center gap-3">
          <div class="inline-flex w-20 h-20 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container items-center justify-center text-4xl shadow-sm mb-1">
            <i class="fa-solid fa-check" aria-hidden="true"></i>
          </div>

          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            ¡Compra Confirmada con Éxito!
          </h1>

          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md mx-auto">
            Hemos emitido tus entradas oficiales. Puedes consultarlas y acceder a tus códigos QR en cualquier momento desde tu cuenta.
          </p>

          <!-- Order ID Pill -->
          <div class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
            <span>Orden:</span>
            <span class="text-light-primary dark:text-dark-primary font-bold">#{{ order()!.id.substring(0, 8).toUpperCase() }}</span>
          </div>
        </div>

        <!-- Order Details Card -->
        <div class="p-6 sm:p-8 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container shadow-sm flex flex-col gap-gutter-lg">
          <!-- Event Info -->
          <div class="space-y-1 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary block">Detalles del Espectáculo</span>
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ order()!.events?.name }}</h2>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <i class="fa-regular fa-calendar mr-1 text-light-primary dark:text-dark-primary" aria-hidden="true"></i> {{ order()!.events?.event_date | date:'fullDate' }} · {{ order()!.events?.event_date | date:'HH:mm' }} hrs
            </p>
          </div>

          <!-- Items Table -->
          <div class="space-y-3">
            <h3 class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos Emitidos</h3>

            <div class="rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-4 divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40">
              <div
                *ngFor="let item of order()!.order_items"
                class="py-3 flex items-center justify-between gap-4"
              >
                <div>
                  <span class="font-body text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface">{{ item.ticket_types?.name || 'Boleto' }}</span>
                  <span class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1.5">({{ item.quantity }}x)</span>
                </div>

                <div class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">
                  \${{ (item.total || (item.unit_price * item.quantity)) | number:'1.2-2' }} MXN
                </div>
              </div>
            </div>
          </div>

          <!-- Financial Summary -->
          <div class="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 space-y-2">
            <div class="flex items-center justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>Subtotal:</span>
              <span class="font-mono text-mono-md tabular-nums font-semibold">\${{ order()!.subtotal | number:'1.2-2' }} MXN</span>
            </div>

            <div *ngIf="order()!.discount_amount > 0" class="flex items-center justify-between font-body text-body-sm text-light-primary dark:text-dark-primary font-semibold">
              <span>Descuento Aplicado:</span>
              <span class="font-mono text-mono-md tabular-nums">-\${{ order()!.discount_amount | number:'1.2-2' }} MXN</span>
            </div>

            <div class="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
              <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Total Pagado:</span>
              <span class="font-mono text-mono-md text-lg font-bold tabular-nums text-light-primary dark:text-dark-primary">
                \${{ order()!.total | number:'1.2-2' }} MXN
              </span>
            </div>
          </div>
        </div>

        <!-- Action CTAs -->
        <div class="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm pt-2">
          <a
            *ngIf="auth.user()"
            [routerLink]="['/my-tickets', order()!.id]"
            class="w-full sm:w-auto"
          >
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
            >
              <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
              <span>Ver Pase Digital (QR & PDF)</span>
            </button>
          </a>

          <a
            *ngIf="!auth.user() && order()?.access_token"
            [routerLink]="['/ticket', order()!.id]"
            [queryParams]="{ token: order()!.access_token }"
            class="w-full sm:w-auto"
          >
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
            >
              <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
              <span>Ver Pase Digital de Invitado</span>
            </button>
          </a>

          <a *ngIf="auth.user()" routerLink="/my-tickets" class="w-full sm:w-auto">
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg transition-colors flex items-center justify-center gap-2"
            >
              <i class="fa-solid fa-ticket" aria-hidden="true"></i>
              <span>Todos Mis Boletos</span>
            </button>
          </a>

          <a routerLink="/search" class="w-full sm:w-auto">
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-lg transition-colors flex items-center justify-center gap-2"
            >
              Explorar Más Shows
            </button>
          </a>
        </div>
      </div>
    </div>
  `,
})
export class OrderConfirmationComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly supabase = inject(SupabaseService).client;
  readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly order = signal<(OrderWithRelations & { access_token?: string }) | null>(null);

  async ngOnInit(): Promise<void> {
    const orderId = this.route.snapshot.paramMap.get('orderId');
    if (orderId) {
      await this.loadOrder(orderId);
    }
  }

  private async loadOrder(id: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('orders')
        .select('*, events(*, venues(*), artists(id, name, photo_url)), order_items(*, ticket_types(*)), coupons(*)')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Error fetching confirmed order:', error);
      } else {
        this.order.set(data as OrderWithRelations & { access_token?: string });
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
