import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { BackofficeService } from '../../services/backoffice.service';
import type { PlatformGlobalMetrics } from '@ticketflow/models';
import { SkeletonComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-backoffice-dashboard',
  standalone: true,
  imports: [RouterModule, SkeletonComponent, DecimalPipe],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
            Control Global Backoffice
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Métricas Globales de la Plataforma
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Visión panorámica de volumen de ventas en MXN, comisiones netas de BoletoCoqueto, boletos y cuentas.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadMetrics()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Datos</span>
        </button>
      </div>
    
      <!-- Loading state (Skeleton) -->
      @if (isLoading()) {
        <div class="flex flex-col gap-gutter-lg" aria-busy="true" aria-label="Cargando métricas de la plataforma">
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
          </div>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Metrics Content -->
      @if (!isLoading() && metrics()) {
        <div class="flex flex-col gap-gutter-xl">
          <!-- Main Financial KPI Grid -->
          <section aria-label="Indicadores financieros globales" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
            <!-- GMV -->
            <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Volumen Total (GMV)</span>
                <span class="w-10 h-10 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-sack-dollar" aria-hidden="true"></i>
                </span>
              </div>
              <div class="space-y-1">
                <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                  \${{ metrics()!.total_gmv | number:'1.2-2' }} <span class="text-label-sm font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
                </p>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  En <strong class="text-light-on-surface dark:text-dark-on-surface font-semibold font-mono tabular-nums">{{ metrics()!.total_orders_count }}</strong> órdenes confirmadas
                </p>
              </div>
            </article>
            <!-- Platform Commissions -->
            <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Comisiones BoletoCoqueto</span>
                <span class="w-10 h-10 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-chart-line" aria-hidden="true"></i>
                </span>
              </div>
              <div class="space-y-1">
                <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums truncate">
                  \${{ metrics()!.total_platform_commission | number:'1.2-2' }} <span class="text-label-sm font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
                </p>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Retención neta por servicio
                </p>
              </div>
            </article>
            <!-- Tickets Sold -->
            <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos Emitidos</span>
                <span class="w-10 h-10 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                </span>
              </div>
              <div class="space-y-1">
                <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                  {{ metrics()!.total_tickets_sold | number }}
                </p>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Códigos QR activos en eventos
                </p>
              </div>
            </article>
            <!-- Active Events -->
            <article class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Eventos Activos</span>
                <span class="w-10 h-10 rounded-lg bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-calendar-check" aria-hidden="true"></i>
                </span>
              </div>
              <div class="space-y-1">
                <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {{ metrics()!.active_events_count }}
                </p>
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  De <strong class="text-light-on-surface dark:text-dark-on-surface font-semibold font-mono tabular-nums">{{ metrics()!.total_events_count }}</strong> eventos en catálogo
                </p>
              </div>
            </article>
          </section>
          <!-- Direct Navigation Cards Grid -->
          <section aria-label="Accesos directos de gestión" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            <!-- Payouts & Liquidations -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-credit-card" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Liquidaciones & Pagos</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Dispersión de fondos a creadores</p>
                  </div>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Controla las transferencias bancarias SPEI, PayPal o registros manuales con comprobante adjunto.
                </p>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/payouts"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Gestionar Liquidaciones</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
            <!-- Artists & Balances -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Directorio de Artistas</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Creadores y balances fiscales</p>
                  </div>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Consulta los <span class="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_artists_count }}</span> artistas registrados, sus datos fiscales RFC y sus balances pendientes.
                </p>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/artists"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Ver Directorio</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
            <!-- Refunds Management -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Reembolsos Globales</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Solicitudes post-venta</p>
                  </div>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Revisa solicitudes de devolución de compradores, con reintegro atómico de stock y anulación de QR.
                </p>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/refunds"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Auditar Reembolsos</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
            <!-- Venues Moderation -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Recintos y Sedes</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Sedes registradas en la plataforma</p>
                  </div>
                </div>
                <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3 flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Registrados: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_venues_count }}</strong></span>
                  <span class="text-light-primary dark:text-dark-primary font-bold">Verificados: <span class="font-mono tabular-nums">{{ metrics()!.verified_venues_count }}</span></span>
                </div>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/venues"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Auditar Sedes</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
            <!-- Users Management -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-users-gear" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Usuarios & Roles</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Control de permisos global</p>
                  </div>
                </div>
                <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3 flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Cuentas totales:</span>
                  <span class="font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_users_count }}</span>
                </div>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/users"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Administrar Usuarios</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
            <!-- Events Global Overview -->
            <article class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-5 transition-colors duration-card-hover hover:border-light-primary/40 dark:hover:border-dark-primary/40">
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-11 h-11 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-calendar-days" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Catálogo de Eventos</h2>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Shows publicados y recaudación</p>
                  </div>
                </div>
                <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3 flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Activos: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.active_events_count }}</strong></span>
                  <span>Total: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_events_count }}</strong></span>
                </div>
              </div>
              <div class="pt-1">
                <a
                  routerLink="/events"
                  class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <span>Ver Todos los Eventos</span>
                  <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
              </div>
            </article>
          </section>
        </div>
      }
    </div>
    `,
})
export class BackofficeDashboardComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly metrics = signal<PlatformGlobalMetrics | null>(null);

  async ngOnInit(): Promise<void> {
    await this.loadMetrics();
  }

  async loadMetrics(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getGlobalMetrics();
      this.metrics.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar las métricas globales.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}
