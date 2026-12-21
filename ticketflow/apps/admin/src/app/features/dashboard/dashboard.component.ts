import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  DashboardService,
  DailySalesRecord,
  WeeklyTrend,
  DashboardEventSummary,
} from './dashboard.service';
import { AuthService } from '@ticketflow/data-access';
import { ArtistsService } from '../artists/artists.service';
import { EventsService } from '../events/events.service';
import type { DashboardStats, ArtistWithType } from '@ticketflow/models';
import { SkeletonComponent, ToastService } from '@ticketflow/shared-ui';

export interface ChartPoint {
  dayLabel: string;
  fullDate: string;
  revenue: number;
  tickets: number;
  cx: number;
  cy: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterModule, SkeletonComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Top Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {{ artist()?.name ? ('Hola, ' + artist()!.name) : 'Dashboard del Artista' }}
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Resumen de ventas en MXN, aforo disponible y eventos en tiempo real.
          </p>
        </div>
    
        <a
          routerLink="/events/new"
          class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity self-start sm:self-auto"
          >
          <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
          <span>Crear Evento</span>
        </a>
      </div>
    
      <!-- Error Alert -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-sm flex items-center justify-between gap-3"
          >
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
            <span>{{ errorMessage() }}</span>
          </div>
          <button type="button" (click)="loadDashboard()" class="text-xs font-bold underline shrink-0">
            Reintentar
          </button>
        </div>
      }
    
      <!-- If no artist profile configured yet -->
      @if (!isLoading() && !artist() && !errorMessage()) {
        <div
          class="p-6 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface border border-light-outline-variant/20 flex flex-col md:flex-row items-center justify-between gap-6"
          >
          <div class="space-y-1 text-center md:text-left">
            <h3 class="font-title text-title-lg text-light-inverse-on-surface flex items-center justify-center md:justify-start gap-2">
              <i class="fa-solid fa-wand-magic-sparkles text-light-tertiary" aria-hidden="true"></i>
              <span>Completa tu Perfil de Artista</span>
            </h3>
            <p class="text-light-inverse-on-surface/75 font-body text-body-sm">
              Para poder publicar eventos y recibir pagos necesitas registrar tu información artística y fiscal.
            </p>
          </div>
          <a
            routerLink="/artist/profile"
            class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
            >
            <span>Configurar Ahora</span>
            <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
          </a>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="space-y-8">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
          </div>
          <tf-skeleton variant="card" />
          <tf-skeleton variant="card" />
        </div>
      }
    
      @if (!isLoading()) {
        <!-- 4-Column KPI Grid -->
        <section aria-label="Métricas principales" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Eventos publicados</span>
              <i class="fa-solid fa-calendar-days text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ stats()?.publishedEvents ?? 0 }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ stats()?.totalEvents ?? 0 }} en total · {{ stats()?.draftEvents ?? 0 }} borrador
            </span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos vendidos</span>
              <i class="fa-solid fa-ticket text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ stats()?.ticketsSold ?? 0 }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ soldCapacityPercent() }}% del aforo total
            </span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Disponibles</span>
              <i class="fa-solid fa-chair text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ stats()?.ticketsAvailable ?? 0 }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              En localidades activas
            </span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Ingresos netos</span>
              <i class="fa-solid fa-wallet text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ formatCurrency(stats()?.netRevenue ?? 0) }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              MXN · Neto tras comisión
            </span>
          </article>
        </section>
        <!-- SVG Sales Chart -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Ventas de los últimos 7 días
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {{ chartMetric() === 'tickets'
                ? ('Total 7 días: ' + totalWeekTickets() + ' boletos')
                : ('Total 7 días: ' + formatCurrency(totalWeekRevenue()) + ' MXN') }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex rounded-full bg-light-surface-variant dark:bg-dark-surface-variant p-0.5 text-xs font-label">
                <button
                  type="button"
                  (click)="chartMetric.set('tickets')"
                  [class]="chartMetric() === 'tickets'
                    ? 'px-3 py-1 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                    : 'px-3 py-1 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant'"
                  >
                  Boletos
                </button>
                <button
                  type="button"
                  (click)="chartMetric.set('revenue')"
                  [class]="chartMetric() === 'revenue'
                    ? 'px-3 py-1 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                    : 'px-3 py-1 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant'"
                  >
                  Ingresos (MXN)
                </button>
              </div>
              <span class="inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm">
                <i
                  class="text-xs"
                  [ngClass]="weeklyTrend().isPositive ? 'fa-solid fa-arrow-trend-up' : 'fa-solid fa-arrow-trend-down'"
                  aria-hidden="true"
                ></i>
                <span>{{ weeklyTrend().label }}</span>
              </span>
            </div>
          </div>
          @if (!hasAnyWeekSales()) {
            <p
              class="text-xs font-body text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface dark:bg-dark-surface-container-low rounded-md px-3.5 py-2 border border-light-outline-variant/50 dark:border-dark-outline-variant/50"
              >
              Sin ventas registradas en los últimos 7 días. La gráfica se actualizará automáticamente conforme se confirmen órdenes.
            </p>
          }
          <div class="w-full overflow-x-auto">
            <svg
              viewBox="0 0 720 200"
              class="w-full h-48 text-light-primary dark:text-dark-primary"
              role="img"
              aria-label="Gráfica SVG de ventas diarias"
              >
              <line x1="40" y1="30" x2="700" y2="30" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="80" x2="700" y2="80" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="130" x2="700" y2="130" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="170" x2="700" y2="170" stroke="currentColor" stroke-opacity="0.25"></line>
              <!-- Area Fill -->
              @if (areaPath()) {
                <path
                  [attr.d]="areaPath()"
                  fill="currentColor"
                  fill-opacity="0.12"
                ></path>
              }
              <!-- Line -->
              @if (linePath()) {
                <path
                  [attr.d]="linePath()"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              }
              <!-- Data Points -->
              @for (pt of chartPoints(); track pt; let last = $last) {
                <ng-container>
                  @if (!last) {
                    <circle
                      [attr.cx]="pt.cx"
                      [attr.cy]="pt.cy"
                      r="5"
                      fill="currentColor"
                      >
                      <title>{{ pt.fullDate }}: {{ pt.tickets }} boletos ({{ formatCurrency(pt.revenue) }})</title>
                    </circle>
                  }
                  @if (last) {
                    <circle
                      [attr.cx]="pt.cx"
                      [attr.cy]="pt.cy"
                      r="6"
                      class="fill-brand-amber"
                      stroke="currentColor"
                      stroke-width="2"
                      >
                      <title>Hoy ({{ pt.fullDate }}): {{ pt.tickets }} boletos ({{ formatCurrency(pt.revenue) }})</title>
                    </circle>
                  }
                </ng-container>
              }
              <!-- Day Labels -->
              @for (pt of chartPoints(); track pt; let last = $last) {
                <text
                  [attr.x]="pt.cx"
                  y="190"
                  text-anchor="middle"
                  fill="currentColor"
                  [attr.fill-opacity]="last ? '0.9' : '0.7'"
                  font-size="12"
                  [attr.font-weight]="last ? '600' : '400'"
                  font-family="Quicksand, sans-serif"
                  >
                  {{ last ? 'Hoy' : pt.dayLabel }}
                </text>
              }
            </svg>
          </div>
        </section>
        <!-- Events Management List -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Tus Eventos</h2>
            <a routerLink="/events" class="font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline">
              <span>Ver todos</span>
            </a>
          </div>
          @if (upcomingEvents().length === 0) {
            <div class="py-10 text-center">
              <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                No tienes eventos registrados todavía
              </p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Crea tu primer evento para comenzar a vender boletos en BoletoCoqueto.
              </p>
              <div class="mt-4">
                <a
                  routerLink="/events/new"
                  class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
                  <span>Crear Evento</span>
                </a>
              </div>
            </div>
          }
          @if (upcomingEvents().length > 0) {
            <div class="flex flex-col gap-gutter-sm">
              @for (event of upcomingEvents(); track event) {
                <div
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                  >
                  <div class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <a
                        [routerLink]="['/events', event.id]"
                        class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                        >
                        {{ event.name }}
                      </a>
                      @if (event.status === 'published') {
                        <span
                          class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                          >
                          <span>Publicado</span>
                        </span>
                      }
                      @if (event.status !== 'published') {
                        <span
                          class="inline-flex items-center bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant px-2.5 py-0.5 rounded-full font-label text-label-sm"
                          >
                          <span>{{ event.status === 'draft' ? 'Borrador' : event.status }}</span>
                        </span>
                      }
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ formatDate(event.event_date) }} · {{ event.venueName }} · {{ event.soldCount }} / {{ event.stockCount }} vendidos
                    </p>
                  </div>
                  <!-- Action Button: Escanear QR if published, Publicar Evento if draft -->
                  @if (event.status === 'published') {
                    <a
                      [routerLink]="['/events', event.id, 'access-control']"
                      class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                      >
                      <i class="fa-solid fa-qrcode text-sm" aria-hidden="true"></i>
                      <span>Escanear QR</span>
                    </a>
                  }
                  @if (event.status === 'draft') {
                    <button
                      type="button"
                      [disabled]="publishingId() === event.id"
                      (click)="publishDraftEvent(event)"
                      class="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors disabled:opacity-50"
                      >
                      <span>{{ publishingId() === event.id ? 'Publicando...' : 'Publicar Evento' }}</span>
                    </button>
                  }
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
    `,
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly dashboardService = inject(DashboardService);
  private readonly artistsService = inject(ArtistsService);
  private readonly eventsService = inject(EventsService);
  private readonly toastService = inject(ToastService);

  readonly stats = signal<DashboardStats | null>(null);
  readonly upcomingEvents = signal<DashboardEventSummary[]>([]);
  readonly artist = signal<ArtistWithType | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly publishingId = signal<string | null>(null);

  readonly chartMetric = signal<'tickets' | 'revenue'>('tickets');
  private readonly rawDailySales = signal<DailySalesRecord[]>([]);

  readonly weeklyTrend = signal<WeeklyTrend>({
    percentage: 0,
    isPositive: true,
    label: '0% esta semana',
  });

  readonly soldCapacityPercent = computed(() => {
    const s = this.stats();
    if (!s) return 0;
    const total = (s.ticketsSold || 0) + (s.ticketsAvailable || 0);
    if (total <= 0) return 0;
    return Math.round(((s.ticketsSold || 0) / total) * 100);
  });

  readonly chartPoints = computed<ChartPoint[]>(() => {
    const daysOfWeek = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const xCoords = [60, 165, 270, 375, 480, 585, 685];

    const salesMap = new Map<string, { revenue: number; tickets: number }>();
    for (const d of this.rawDailySales()) {
      salesMap.set(d.date, { revenue: d.revenue, tickets: d.tickets });
    }

    const rawPoints: Array<{ dayLabel: string; fullDate: string; revenue: number; tickets: number }> = [];
    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateKey = `${year}-${month}-${day}`;

      const dayLabel = daysOfWeek[d.getDay()];
      const fullDate = `${d.getDate()} ${months[d.getMonth()]}`;
      const dayData = salesMap.get(dateKey) || { revenue: 0, tickets: 0 };

      rawPoints.push({
        dayLabel,
        fullDate,
        revenue: Math.round(dayData.revenue),
        tickets: dayData.tickets,
      });
    }

    const metric = this.chartMetric();
    const maxVal = Math.max(
      ...rawPoints.map((p) => (metric === 'tickets' ? p.tickets : p.revenue)),
      0
    );

    return rawPoints.map((p, idx) => {
      const val = metric === 'tickets' ? p.tickets : p.revenue;
      const cy = maxVal > 0 ? Math.round(164 - (val / maxVal) * 128) : 166;
      return {
        ...p,
        cx: xCoords[idx],
        cy,
      };
    });
  });

  readonly totalWeekTickets = computed(() =>
    this.chartPoints().reduce((sum, p) => sum + p.tickets, 0)
  );

  readonly totalWeekRevenue = computed(() =>
    this.chartPoints().reduce((sum, p) => sum + p.revenue, 0)
  );

  readonly hasAnyWeekSales = computed(() =>
    this.totalWeekTickets() > 0 || this.totalWeekRevenue() > 0
  );

  readonly linePath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx} ${p.cy}`).join(' ');
  });

  readonly areaPath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) return '';
    const line = this.linePath();
    const firstX = pts[0].cx;
    const lastX = pts[pts.length - 1].cx;
    return `${line} L ${lastX} 170 L ${firstX} 170 Z`;
  });

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();
    await this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.auth.user();
      if (user) {
        const artistProfile = await this.artistsService.getMyArtistProfile(user.id);
        this.artist.set(artistProfile);

        if (artistProfile?.id) {
          const res = await this.dashboardService.getStats(artistProfile.id);
          this.stats.set(res.stats);
          this.upcomingEvents.set(res.upcomingEvents);
          this.weeklyTrend.set(res.weeklyTrend);
          this.rawDailySales.set(res.dailySales || []);
        } else {
          this.stats.set({
            totalEvents: 0,
            draftEvents: 0,
            publishedEvents: 0,
            ticketsSold: 0,
            ticketsAvailable: 0,
            netRevenue: 0,
          });
          this.weeklyTrend.set({ percentage: 0, isPositive: true, label: '0% esta semana' });
          this.rawDailySales.set([]);
        }
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      this.errorMessage.set('No se pudieron cargar las métricas del dashboard.');
      this.weeklyTrend.set({ percentage: 0, isPositive: true, label: '0% esta semana' });
      this.rawDailySales.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  async publishDraftEvent(event: DashboardEventSummary): Promise<void> {
    this.publishingId.set(event.id);
    try {
      await this.eventsService.publishEvent(event.id, this.auth.user()?.id);
      this.toastService.success('Evento publicado', `"${event.name}" ha sido publicado.`);
      await this.loadDashboard();
    } catch (err) {
      console.error('Error publishing event:', err);
      this.toastService.error('Error al publicar', 'No se pudo publicar el evento. Verifica sus localidades.');
    } finally {
      this.publishingId.set(null);
    }
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0,
    }).format(amount || 0);
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return 'Fecha por confirmar';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}
