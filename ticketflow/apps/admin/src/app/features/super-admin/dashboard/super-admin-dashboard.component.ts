import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SuperAdminService } from '../super-admin.service';
import type { PlatformGlobalMetrics } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-super-admin-dashboard',
  standalone: true,
  imports: [RouterModule, SpinnerComponent, DecimalPipe],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-flex items-center px-3 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm font-bold uppercase tracking-wider mb-2">
            Panel de Control Central
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Métricas Globales de la Plataforma
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Resumen consolidado de ventas, comisiones, ocupación y usuarios en BoletoCoqueto.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadMetrics()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-bold hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-state-change self-start sm:self-auto"
          >
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
          <span>Actualizar Datos</span>
        </button>
      </div>
    
      <!-- Loading state -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando métricas globales...
          </p>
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
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <!-- GMV -->
            <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Volumen Total (GMV)
                </span>
                <span class="w-9 h-9 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-coins" aria-hidden="true"></i>
                </span>
              </div>
              <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                \${{ metrics()!.total_gmv | number:'1.2-2' }}
                <span class="font-label text-label-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                En <strong class="font-mono font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_orders_count }}</strong> órdenes confirmadas
              </p>
            </div>
            <!-- Platform Commissions -->
            <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Comisiones Plataforma
                </span>
                <span class="w-9 h-9 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-chart-line" aria-hidden="true"></i>
                </span>
              </div>
              <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                \${{ metrics()!.total_platform_commission | number:'1.2-2' }}
                <span class="font-label text-label-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ingresos netos por comisión de servicio
              </p>
            </div>
            <!-- Tickets Sold -->
            <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Boletos Emitidos
                </span>
                <span class="w-9 h-9 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                </span>
              </div>
              <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                {{ metrics()!.total_tickets_sold | number }}
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Boletos con código QR único
              </p>
            </div>
            <!-- Active Events -->
            <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-sm font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Eventos Activos
                </span>
                <span class="w-9 h-9 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                  <i class="fa-solid fa-masks-theater" aria-hidden="true"></i>
                </span>
              </div>
              <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                {{ metrics()!.active_events_count }}
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                De <strong class="font-mono font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ metrics()!.total_events_count }}</strong> eventos registrados en total
              </p>
            </div>
          </div>
          <!-- Ecosystem Stats: Users, Artists, Venues -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <!-- Venues Box -->
            <div class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center text-lg shrink-0">
                  <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                </div>
                <div>
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Recintos / Sedes
                  </h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sedes registradas en la plataforma
                  </p>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                  <span class="font-label text-label-sm uppercase font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                    Totales
                  </span>
                  <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {{ metrics()!.total_venues_count }}
                  </span>
                </div>
                <div class="p-3.5 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-light-primary/30 dark:border-dark-primary/30">
                  <span class="font-label text-label-sm uppercase font-bold text-light-on-primary-container dark:text-dark-on-primary-container block">
                    Verificados
                  </span>
                  <span class="font-mono text-headline-md font-bold text-light-on-primary-container dark:text-dark-on-primary-container tabular-nums">
                    {{ metrics()!.verified_venues_count }}
                  </span>
                </div>
              </div>
              <a
                routerLink="/super-admin/venues"
                class="w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-lg font-bold transition-opacity duration-state-change inline-flex items-center justify-center gap-2"
                >
                <span>Auditar y Verificar Recintos</span>
                <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
              </a>
            </div>
            <!-- Artists Box -->
            <div class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center text-lg shrink-0">
                  <i class="fa-solid fa-microphone" aria-hidden="true"></i>
                </div>
                <div>
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Artistas & Creadores
                  </h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Perfiles públicos de agrupación
                  </p>
                </div>
              </div>
              <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-between">
                <span class="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Perfiles Creados
                </span>
                <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {{ metrics()!.total_artists_count }}
                </span>
              </div>
              <a
                routerLink="/super-admin/users"
                class="w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-lg font-bold transition-opacity duration-state-change inline-flex items-center justify-center gap-2"
                >
                <span>Gestionar Creadores y Roles</span>
                <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
              </a>
            </div>
            <!-- Users Box -->
            <div class="p-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center text-lg shrink-0">
                  <i class="fa-solid fa-users" aria-hidden="true"></i>
                </div>
                <div>
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Usuarios Registrados
                  </h2>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Cuentas totales de compradores y staff
                  </p>
                </div>
              </div>
              <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-between">
                <span class="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cuentas Registradas
                </span>
                <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {{ metrics()!.total_users_count }}
                </span>
              </div>
              <a
                routerLink="/super-admin/users"
                class="w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-lg font-bold transition-opacity duration-state-change inline-flex items-center justify-center gap-2"
                >
                <span>Ver Todos los Usuarios</span>
                <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class SuperAdminDashboardComponent implements OnInit {
  private readonly superAdminService = inject(SuperAdminService);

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
      const data = await this.superAdminService.getGlobalMetrics();
      this.metrics.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar las métricas globales.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}
