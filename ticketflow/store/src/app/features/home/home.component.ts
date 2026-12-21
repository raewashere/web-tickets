import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';

import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HomeService } from './home.service';
import { EventCardComponent, StoreEventItem } from '../../shared/ui/event-card.component';
import { SkeletonComponent } from '@ticketflow/shared-ui';
import type { Artist, EventType } from '@ticketflow/models';

@Component({
  selector: 'store-home',
  standalone: true,
  imports: [
    RouterModule,
    FormsModule,
    EventCardComponent,
    SkeletonComponent
],
  template: `
    <div class="space-y-0">
      <!-- Hero Section with Search -->
      <section class="relative bg-light-inverse-surface text-light-inverse-on-surface overflow-hidden">
        <!-- Brand Gradient Backdrop (no external mock images) -->
        <div
          class="absolute inset-0 pointer-events-none"
          style="background: radial-gradient(circle at 80% 20%, rgba(188, 150, 230, 0.28), transparent 50%), radial-gradient(circle at 15% 85%, rgba(255, 209, 102, 0.16), transparent 45%);"
          aria-hidden="true"
        ></div>
    
        <div class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div class="max-w-3xl flex flex-col gap-gutter-md">
            <h1 class="font-display text-display-lg-mobile md:text-display-lg text-light-inverse-on-surface text-balance">
              Descubre tu próximo show en vivo sin comisiones abusivas
            </h1>
    
            <p class="font-body text-body-md text-light-inverse-on-surface/85 max-w-prose text-pretty">
              Conecta directo con músicos, comediantes y recintos independientes en México y LATAM. Reserva en segundos y recibe tu boleto QR al instante.
            </p>
    
            <!-- Search Bar -->
            <form
              id="search-form"
              (ngSubmit)="onSearchSubmit()"
              class="mt-2 bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface p-2 rounded-lg border border-light-outline-variant/30 shadow-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-center"
              >
              <div class="md:col-span-6 relative flex items-center">
                <span aria-hidden="true" class="absolute left-3.5 text-light-outline dark:text-dark-outline">
                  <i class="fa-solid fa-magnifying-glass"></i>
                </span>
                <input
                  id="search-input"
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)"
                  name="searchQuery"
                  type="search"
                  aria-label="Buscar evento, artista o recinto"
                  placeholder="Buscar evento, artista o recinto..."
                  class="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border-transparent dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
              </div>
    
              <div class="md:col-span-3 relative flex items-center">
                <span aria-hidden="true" class="absolute left-3.5 text-light-outline dark:text-dark-outline">
                  <i class="fa-solid fa-layer-group"></i>
                </span>
                <select
                  id="category-select"
                  [ngModel]="activeCategoryId()"
                  (ngModelChange)="activeCategoryId.set($event)"
                  name="activeCategoryId"
                  aria-label="Filtrar por categoría"
                  class="w-full pl-10 pr-8 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border-transparent dark:bg-dark-surface-variant dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  >
                  <option value="all">Todas las categorías</option>
                  @for (cat of eventTypes(); track cat) {
                    <option [value]="cat.id">
                      {{ cat.name }}
                    </option>
                  }
                </select>
              </div>
    
              <div class="md:col-span-3">
                <button
                  type="submit"
                  class="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-5 py-2.5 rounded-md font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity shadow-sm"
                  >
                  <span>Buscar Shows</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    
      <!-- Event Discovery Grid Section -->
      <section id="eventos" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-gutter-lg">
    
        <!-- Category Filters & Result Count -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div class="flex flex-wrap items-center gap-gutter-sm" role="tablist" aria-label="Filtrar por categoría">
            <button
              type="button"
              (click)="activeCategoryId.set('all')"
              [class]="activeCategoryId() === 'all'
                ? 'px-4 py-2 rounded-full font-label text-label-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors shadow-sm'
                : 'px-4 py-2 rounded-full font-label text-label-lg bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors'"
              >
              Todos
            </button>
            @for (cat of eventTypes(); track cat) {
              <button
                type="button"
                (click)="activeCategoryId.set(cat.id)"
              [class]="activeCategoryId() === cat.id
                ? 'px-4 py-2 rounded-full font-label text-label-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors shadow-sm'
                : 'px-4 py-2 rounded-full font-label text-label-lg bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors'"
                >
                {{ cat.name }}
              </button>
            }
          </div>
    
          <div class="flex items-center gap-4">
            @if (!isLoading()) {
              <p id="results-count" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {{ resultsCountText() }}
              </p>
            }
            <a
              routerLink="/search"
              class="font-label text-label-sm font-bold text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1"
              >
              <span>Ver toda la cartelera</span>
              <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </a>
          </div>
        </div>
    
        <!-- Loading Skeletons -->
        @if (isLoading()) {
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            @for (i of [1, 2, 3, 4, 5, 6]; track i) {
              <div
                class="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container overflow-hidden p-4 flex flex-col gap-3"
                >
                <tf-skeleton height="11rem" rounded="lg" />
                <tf-skeleton width="45%" height="1rem" />
                <tf-skeleton width="85%" height="1.4rem" />
                <tf-skeleton width="65%" height="1rem" />
              </div>
            }
          </div>
        }
    
        <!-- Error State -->
        @if (!isLoading() && errorMessage()) {
          <div
            class="bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container rounded-lg p-8 text-center flex flex-col items-center gap-3"
            >
            <i class="fa-solid fa-triangle-exclamation text-2xl" aria-hidden="true"></i>
            <p class="font-body text-body-md font-medium">{{ errorMessage() }}</p>
            <button
              type="button"
              (click)="loadData()"
              class="px-4 py-2 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90"
              >
              Reintentar
            </button>
          </div>
        }
    
        <!-- Real Events Grid -->
        @if (!isLoading() && !errorMessage() && filteredEvents().length > 0) {
          <div
            id="events-grid"
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
            >
            @for (ev of filteredEvents(); track ev; let i = $index) {
              <store-event-card [event]="ev"
                [priority]="i < 3"
                (artistClick)="onArtistClick($event)"
               />
            }
          </div>
        }
    
        <!-- Empty State -->
        @if (!isLoading() && !errorMessage() && filteredEvents().length === 0) {
          <div
            id="empty-state"
            class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-gutter-sm my-6"
            >
            <i class="fa-solid fa-ticket text-3xl text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {{ events().length === 0 ? 'Aún no hay eventos próximos publicados' : 'No encontramos shows con ese filtro' }}
            </h3>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ events().length === 0
              ? 'Vuelve pronto para descubrir nuevos conciertos, stand-up y teatro en vivo.'
              : 'Prueba otra categoría o limpia tu búsqueda para explorar toda la cartelera.' }}
            </p>
            <div class="flex items-center gap-3 mt-2">
              @if (events().length > 0) {
                <button
                  (click)="resetFilters()"
                  id="reset-filters"
                  type="button"
                  class="px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                  >
                  Limpiar filtros
                </button>
              }
              <a
                routerLink="/search"
                class="px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/40 transition-colors"
                >
                Ir a búsqueda avanzada
              </a>
            </div>
          </div>
        }
    
      </section>
    
      <!-- Organizer CTA Banner -->
      @defer (on viewport) {
        <section id="vender" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
          <div class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-8 lg:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-gutter-lg shadow-xl">
            <div class="max-w-2xl flex flex-col gap-gutter-sm">
              <h2 class="font-headline text-headline-md lg:text-headline-lg text-light-inverse-on-surface text-balance">
                ¿Organizas conciertos, stand-up o teatro?
              </h2>
              <p class="font-body text-body-md text-light-inverse-on-surface/80 text-pretty">
                Publica tu evento en minutos, cobra con PayPal sin contratos forzosos y valida boletos QR en puerta desde tu celular.
              </p>
            </div>
            <div class="shrink-0 flex flex-wrap items-center gap-3">
              <a
                routerLink="/vender"
                class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-label-lg font-medium hover:bg-light-inverse-on-surface/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary transition-colors"
                >
                <span>¿Cómo funciona?</span>
              </a>
              <a
                href="https://admin.boletocoqueto.com/"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-5 py-2.5 rounded-md font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-opacity shadow-md"
                >
                <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                <span>Comenzar a Vender</span>
              </a>
            </div>
          </div>
        </section>
      } @placeholder {
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12" aria-hidden="true">
          <tf-skeleton height="11rem" rounded="xl" />
        </div>
      }
    </div>
    `,
})
export class HomeComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly router = inject(Router);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly events = signal<StoreEventItem[]>([]);
  readonly eventTypes = signal<EventType[]>([]);

  readonly searchQuery = signal('');
  readonly activeCategoryId = signal('all');

  readonly filteredEvents = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const catId = this.activeCategoryId();

    return this.events().filter((ev) => {
      const catMatch = catId === 'all' || ev.event_type_id === catId || ev.event_types?.id === catId;
      if (!catMatch) return false;
      if (!query) return true;

      const haystack = [
        ev.name,
        ev.artists?.name,
        ev.venues?.name,
        ev.venues?.address,
        ev.address,
        ev.event_types?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  });

  readonly resultsCountText = computed(() => {
    const count = this.filteredEvents().length;
    return `${count} ${count === 1 ? 'evento disponible' : 'eventos disponibles'}`;
  });

  async ngOnInit(): Promise<void> {
    await this.loadData();
  }

  async loadData(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const [featured, types] = await Promise.all([
        this.homeService.getFeaturedEvents(),
        this.homeService.getEventTypes(),
      ]);
      this.events.set(featured);
      this.eventTypes.set(types);
    } catch (err) {
      console.error('Error loading home data:', err);
      this.errorMessage.set('No pudimos cargar la cartelera de eventos. Intenta de nuevo.');
    } finally {
      this.isLoading.set(false);
    }
  }

  onSearchSubmit(): void {
    const q = this.searchQuery().trim();
    const type = this.activeCategoryId() !== 'all' ? this.activeCategoryId() : undefined;
    if (q || type) {
      this.router.navigate(['/search'], {
        queryParams: {
          ...(q ? { q } : {}),
          ...(type ? { type } : {}),
        },
      });
    }
  }

  onArtistClick(artist: Pick<Artist, 'id' | 'name' | 'photo_url' | 'description' | 'gallery_urls'>): void {
    this.router.navigate(['/search'], { queryParams: { q: artist.name } });
  }

  resetFilters(): void {
    this.activeCategoryId.set('all');
    this.searchQuery.set('');
  }
}
