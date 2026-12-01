import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  imports: [CommonModule, RouterModule, SkeletonComponent],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Top Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Dashboard del Artista
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Resumen de ventas, aforo disponible y liquidaciones netas en tiempo real.
          </p>
        </div>

        <a
          routerLink="/events/new"
          class="hidden lg:inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
        >
          <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
          <span>Crear Evento</span>
        </a>
      </div>

      <!-- If no artist profile configured yet -->
      <div
        *ngIf="!isLoading() && !artist()"
        class="p-6 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface border border-light-outline-variant/20 flex flex-col md:flex-row items-center justify-between gap-6"
      >
        <div class="space-y-1 text-center md:text-left">
          <h3 class="font-title text-title-lg text-light-inverse-on-surface flex items-center justify-center md:justify-start gap-2">
            <i class="fa-solid fa-wand-magic-sparkles text-light-tertiary"></i>
            <span>Completa tu Perfil de Artista</span>
          </h3>
          <p class="text-light-inverse-on-surface/75 font-body text-body-sm">
            Para poder publicar eventos y recibir pagos necesitas registrar tu información artística y fiscal.
          </p>
        </div>
        <a
          routerLink="/artist/profile"
          class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
        >
          <span>Configurar Ahora</span>
          <i class="fa-solid fa-arrow-right text-xs"></i>
        </a>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="space-y-8">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <tf-skeleton variant="card"></tf-skeleton>
          <tf-skeleton variant="card"></tf-skeleton>
          <tf-skeleton variant="card"></tf-skeleton>
          <tf-skeleton variant="card"></tf-skeleton>
        </div>
        <tf-skeleton variant="card"></tf-skeleton>
        <tf-skeleton variant="card"></tf-skeleton>
      </div>

      <ng-container *ngIf="!isLoading()">
        <!-- 4-Column KPI Grid -->
        <section aria-label="Métricas principales" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Eventos activos</span>
              <i class="fa-solid fa-calendar-days text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ stats()?.totalEvents ?? 0 }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ stats()?.publishedEvents ?? 0 }} publicados · {{ stats()?.draftEvents ?? 0 }} borrador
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
              Tras 20% comisión
            </span>
          </article>
        </section>

        <!-- SVG Sales Chart -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Ventas de los últimos 7 días
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Boletos emitidos por día en tus eventos publicados
              </p>
            </div>
            <span class="self-start sm:self-auto inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm">
              <i
                class="text-xs"
                [ngClass]="weeklyTrend().isPositive ? 'fa-solid fa-arrow-trend-up' : 'fa-solid fa-arrow-trend-down'"
                aria-hidden="true"
              ></i>
              <span>{{ weeklyTrend().label }}</span>
            </span>
          </div>

          <div class="w-full overflow-x-auto">
            <svg
              viewBox="0 0 720 200"
              class="w-full h-48 text-light-primary dark:text-dark-primary"
              role="img"
              aria-label="Gráfica SVG de ventas diarias de boletos"
            >
              <line x1="40" y1="30" x2="700" y2="30" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="80" x2="700" y2="80" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="130" x2="700" y2="130" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="4 4"></line>
              <line x1="40" y1="170" x2="700" y2="170" stroke="currentColor" stroke-opacity="0.25"></line>

              <!-- Area Fill -->
              <path
                [attr.d]="areaPath()"
                fill="currentColor"
                fill-opacity="0.12"
              ></path>

              <!-- Line -->
              <path
                [attr.d]="linePath()"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              ></path>

              <!-- Data Points -->
              <ng-container *ngFor="let pt of chartPoints(); let last = last">
                <circle
                  *ngIf="!last"
                  [attr.cx]="pt.cx"
                  [attr.cy]="pt.cy"
                  r="5"
                  fill="currentColor"
                >
                  <title>{{ pt.fullDate }}: {{ pt.tickets }} boletos ({{ formatCurrency(pt.revenue) }})</title>
                </circle>
                <circle
                  *ngIf="last"
                  [attr.cx]="pt.cx"
                  [attr.cy]="pt.cy"
                  r="6"
                  fill="#FFD166"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <title>Hoy ({{ pt.fullDate }}): {{ pt.tickets }} boletos ({{ formatCurrency(pt.revenue) }})</title>
                </circle>
              </ng-container>

              <!-- Day Labels -->
              <text
                *ngFor="let pt of chartPoints(); let last = last"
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

          <div *ngIf="upcomingEvents().length === 0" class="py-10 text-center">
            <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              No tienes eventos registrados todavía
            </p>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Crea tu primer evento para comenzar a vender boletos en BoletoCoqueto.
            </p>
            <div class="mt-4">
              <a
                routerLink="/events/new"
                class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-colors"
              >
                <i class="fa-solid fa-plus text-sm"></i>
                <span>Crear Evento</span>
              </a>
            </div>
          </div>

          <div *ngIf="upcomingEvents().length > 0" class="flex flex-col gap-gutter-sm">
            <div
              *ngFor="let event of upcomingEvents()"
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
                  <span
                    *ngIf="event.status === 'published'"
                    class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                  >
                    <span>Publicado</span>
                  </span>
                  <span
                    *ngIf="event.status !== 'published'"
                    class="inline-flex items-center bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant px-2.5 py-0.5 rounded-full font-label text-label-sm"
                  >
                    <span>{{ event.status === 'draft' ? 'Borrador' : event.status }}</span>
                  </span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ formatDate(event.event_date) }} · {{ event.venueName }} · {{ event.soldCount }} / {{ event.stockCount }} vendidos
                </p>
              </div>

              <!-- Action Button: Escanear QR if published, Publicar Evento if draft -->
              <a
                *ngIf="event.status === 'published'"
                [routerLink]="['/events', event.id, 'access-control']"
                class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-colors"
              >
                <i class="fa-solid fa-qrcode text-sm" aria-hidden="true"></i>
                <span>Escanear QR</span>
              </a>

              <button
                *ngIf="event.status === 'draft'"
                type="button"
                [disabled]="publishingId() === event.id"
                (click)="publishDraftEvent(event)"
                class="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors disabled:opacity-50"
              >
                <span>{{ publishingId() === event.id ? 'Publicando...' : 'Publicar Evento' }}</span>
              </button>
            </div>
          </div>
        </section>
      </ng-container>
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
  readonly publishingId = signal<string | null>(null);

  readonly chartPoints = signal<ChartPoint[]>([]);
  readonly weeklyTrend = signal<WeeklyTrend>({
    percentage: 18,
    isPositive: true,
    label: '+18% esta semana',
  });

  readonly soldCapacityPercent = computed(() => {
    const s = this.stats();
    if (!s) return 0;
    const total = (s.ticketsSold || 0) + (s.ticketsAvailable || 0);
    if (total <= 0) return 0;
    return Math.round(((s.ticketsSold || 0) / total) * 100);
  });

  readonly linePath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) {
      return 'M 60 140 L 165 115 L 270 125 L 375 82 L 480 95 L 585 48 L 685 38';
    }
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx} ${p.cy}`).join(' ');
  });

  readonly areaPath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) {
      return 'M 60 140 L 165 115 L 270 125 L 375 82 L 480 95 L 585 48 L 685 38 L 685 170 L 60 170 Z';
    }
    const line = this.linePath();
    const firstX = pts[0].cx;
    const lastX = pts[pts.length - 1].cx;
    return `${line} L ${lastX} 170 L ${firstX} 170 Z`;
  });

  async ngOnInit(): Promise<void> {
    await this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.isLoading.set(true);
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
          this.generateChartPoints(res.dailySales);
        } else {
          const emptyStats: DashboardStats = {
            totalEvents: 0,
            draftEvents: 0,
            publishedEvents: 0,
            ticketsSold: 0,
            ticketsAvailable: 0,
            netRevenue: 0,
          };
          this.stats.set(emptyStats);
          this.weeklyTrend.set({ percentage: 0, isPositive: true, label: '0% esta semana' });
          this.generateChartPoints([]);
        }
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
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

  generateChartPoints(dailySales: DailySalesRecord[]): void {
    const daysOfWeek = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const xCoords = [60, 165, 270, 375, 480, 585, 685];
    const defaultYCoords = [140, 115, 125, 82, 95, 48, 38];

    const salesMap = new Map<string, { revenue: number; tickets: number }>();
    (dailySales || []).forEach((d) => {
      salesMap.set(d.date, { revenue: d.revenue, tickets: d.tickets });
    });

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

    const maxTickets = Math.max(...rawPoints.map((p) => p.tickets), 0);

    const points: ChartPoint[] = rawPoints.map((p, idx) => {
      let cy = defaultYCoords[idx];
      if (maxTickets > 0) {
        const ratio = p.tickets / maxTickets;
        cy = Math.round(160 - ratio * 122);
      }
      return {
        ...p,
        cx: xCoords[idx],
        cy,
      };
    });

    this.chartPoints.set(points);
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0,
    }).format(amount);
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return 'Fecha por confirmar';
    const date = new Date(dateStr);
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  }
}
