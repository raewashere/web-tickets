import {
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SearchService, SearchFilterParams, SearchResult } from './search.service';
import { FilterPanelComponent } from './filter-panel.component';
import { EventCardComponent } from '../../shared/ui/event-card.component';
import { SeoService } from '../../core/services/seo.service';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import type { EventType } from '@ticketflow/models';
import { SkeletonComponent, EmptyStateComponent } from '@ticketflow/shared-ui';
import { reportError, toUserMessage } from '@ticketflow/data-access';

@Component({
  selector: 'store-search-results',
  standalone: true,
  imports: [
    RouterModule,
    FormsModule,
    FilterPanelComponent,
    EventCardComponent,
    SkeletonComponent,
    EmptyStateComponent
],
  template: `
    <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg">
      <!-- Search Header & Search Input -->
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md pb-5 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Explorar Cartelera
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Encuentra los mejores conciertos, festivales y shows en vivo.
          </p>
        </div>
    
        <!-- Quick search bar -->
        <div class="w-full md:max-w-md relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (ngModelChange)="onSearchInput($event)"
            (keyup.enter)="onSearchSubmit()"
            placeholder="Buscar por artista, evento o recinto..."
            class="w-full pl-10 pr-24 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm transition-colors duration-state-change"
            />
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-light-outline dark:text-dark-outline text-sm">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </span>
          <button
            type="button"
            (click)="onSearchSubmit()"
            class="absolute right-1.5 top-1.5 bottom-1.5 px-3.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90 transition-opacity"
            >
            Buscar
          </button>
        </div>
      </div>
    
      <!-- Mobile Filter Trigger Button -->
      <div class="lg:hidden flex items-center justify-between p-3 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          (click)="isMobileFilterOpen.set(true)"
          class="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
          >
          <i class="fa-solid fa-sliders text-light-tertiary dark:text-dark-tertiary" aria-hidden="true"></i>
          <span>Filtros y Ordenación</span>
          @if (currentParams.eventTypeId || currentParams.dateFrom) {
            <span class="w-2 h-2 rounded-full bg-light-tertiary dark:bg-dark-tertiary"></span>
          }
        </button>
      </div>
    
      <!-- Main Layout: Sidebar Filters + Results Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-gutter-xl items-start">
        <!-- Sidebar Filter Panel (Desktop & Mobile toggle) -->
        <div class="lg:col-span-1 hidden lg:block">
          <store-filter-panel [eventTypes]="eventTypes()"
            [initialParams]="currentParams"
            (filtersChange)="onFiltersChange($event)"
           />
        </div>
    
        <!-- Results Column -->
        <div class="lg:col-span-3 flex flex-col gap-gutter-lg">
          <!-- Results Counter Bar -->
          <div class="flex flex-wrap items-center justify-between gap-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <span>
              Mostrando <strong class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">{{ results()?.events?.length || 0 }}</strong> de <strong class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">{{ results()?.total || 0 }}</strong> espectáculos
            </span>
    
            @if (currentParams.query) {
              <span class="font-label text-label-lg text-light-primary dark:text-dark-primary">
                Resultados para: "{{ currentParams.query }}"
              </span>
            }
          </div>
    
          <!-- Loading State -->
          @if (isLoading()) {
            <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
              <tf-skeleton variant="event-card" />
              <tf-skeleton variant="event-card" />
              <tf-skeleton variant="event-card" />
              <tf-skeleton variant="event-card" />
              <tf-skeleton variant="event-card" />
              <tf-skeleton variant="event-card" />
            </div>
          }
    
          <!-- Error Alert -->
          @if (errorMessage()) {
            <div
              class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
              >
              {{ errorMessage() }}
            </div>
          }
    
          <!-- Events Grid -->
          @if (!isLoading() && results() && results()!.events.length > 0) {
            <div
              class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-lg"
              >
              @for (ev of results()!.events; track ev; let i = $index) {
                <store-event-card [event]="ev"
                  [priority]="i < 3"
                  (artistClick)="openArtistModal($event)"
                 />
              }
            </div>
          }
    
          <!-- Empty State -->
          @if (!isLoading() && results() && results()!.events.length === 0) {
            @defer (on idle) {
              <tf-empty-state title="No se encontraron eventos"
                description="Prueba modificando tus términos de búsqueda o eliminando los filtros de categoría y fecha."
                illustration="search"
                actionLabel="Ver Todos los Eventos"
                (actionClicked)="resetSearch()"
               />
            } @placeholder {
              <tf-skeleton variant="card" />
            }
          }
    
          <!-- Pagination -->
          @if (!isLoading() && results() && results()!.totalPages > 1) {
            <div
              class="pt-6 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between"
              >
              <button
                type="button"
                class="px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                [disabled]="results()!.page <= 1"
                (click)="changePage(results()!.page - 1)"
                >
                <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Anterior
              </button>
              <span class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Página {{ results()!.page }} de {{ results()!.totalPages }}
              </span>
              <button
                type="button"
                class="px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                [disabled]="results()!.page >= results()!.totalPages"
                (click)="changePage(results()!.page + 1)"
                >
                Siguiente <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
              </button>
            </div>
          }
        </div>
      </div>
    
      <!-- Artist Profile Modal -->
      @if (selectedArtist()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
          <button
            type="button"
            aria-label="Cerrar perfil de artista"
            class="fixed inset-0 w-full h-full cursor-default"
            (click)="closeArtistModal()"
          ></button>
          <div
            class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 sm:p-8 flex flex-col gap-gutter-lg relative z-10 border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
            >
            <button
              type="button"
              (click)="closeArtistModal()"
              aria-label="Cerrar perfil de artista"
              class="absolute top-4 right-4 w-8 h-8 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant hover:opacity-80 text-light-on-surface dark:text-dark-on-surface flex items-center justify-center text-sm transition-opacity"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Header -->
            <div class="flex items-center gap-4">
              <div class="w-20 h-20 rounded-lg bg-light-primary-container dark:bg-dark-primary-container border-2 border-light-secondary dark:border-dark-secondary shadow-sm overflow-hidden shrink-0">
                @if (selectedArtist()?.photo_url) {
                  <img
                    [src]="selectedArtist()!.photo_url"
                    [alt]="'Fotografía de perfil del artista ' + selectedArtist()?.name"
                    class="w-full h-full object-cover"
                    />
                }
                @if (!selectedArtist()?.photo_url) {
                  <div class="w-full h-full flex items-center justify-center text-light-primary dark:text-dark-primary font-headline text-headline-lg">
                    {{ (selectedArtist()?.name || 'A').charAt(0) }}
                  </div>
                }
              </div>
              <div>
                <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary block">Perfil del Artista</span>
                <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {{ selectedArtist()?.name }}
                </h2>
              </div>
            </div>
            <!-- Bio -->
            <div class="space-y-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-4">
              <h3 class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Biografía / Trayectoria</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                {{ selectedArtist()?.description || 'No hay descripción disponible para este artista.' }}
              </p>
            </div>
            <!-- Gallery Photos -->
            @if (selectedArtist()?.gallery_urls && selectedArtist()!.gallery_urls!.length > 0) {
              <div class="space-y-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-4">
                <h3 class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5">
                  <i class="fa-solid fa-camera text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Galería de Fotos
                </h3>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                  @for (photo of selectedArtist()!.gallery_urls; track photo; let idx = $index) {
                    <button
                      type="button"
                      class="relative rounded-lg overflow-hidden aspect-square border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low group cursor-pointer hover:shadow-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                      (click)="selectedGalleryPhoto.set(photo)"
                      >
                      <img
                        [src]="photo"
                        [alt]="'Fotografía ' + (idx + 1) + ' de la galería de ' + selectedArtist()?.name"
                        loading="lazy"
                        class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </div>
      }
    
      <!-- Lightbox for Gallery Photo -->
      @if (selectedGalleryPhoto()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
          <button
            type="button"
            aria-label="Cerrar imagen"
            class="fixed inset-0 w-full h-full cursor-default"
            (click)="selectedGalleryPhoto.set(null)"
          ></button>
          <div class="relative z-10 max-w-4xl max-h-[90vh] overflow-hidden rounded-lg">
            <img
              [src]="selectedGalleryPhoto()"
              [alt]="'Vista ampliada de la fotografía de galería de ' + (selectedArtist()?.name || 'artista')"
              class="max-w-full max-h-[85vh] object-contain rounded-lg"
              />
            <button
              type="button"
              (click)="selectedGalleryPhoto.set(null)"
              aria-label="Cerrar imagen"
              class="absolute top-4 right-4 w-9 h-9 bg-black/70 hover:bg-black text-white rounded-full flex items-center justify-center text-sm transition"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      }
    
      <!-- Mobile Filter Drawer Backdrop & Modal -->
      @if (isMobileFilterOpen()) {
        <div
          class="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm lg:hidden flex justify-end transition-opacity"
          >
          <div class="w-full max-w-xs sm:max-w-sm bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface h-full overflow-y-auto p-6 space-y-6 shadow-2xl flex flex-col justify-between border-l border-light-outline-variant dark:border-dark-outline-variant">
            <div class="space-y-6">
              <div class="flex items-center justify-between pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
                  <i class="fa-solid fa-sliders text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Filtros
                </h3>
                <button
                  type="button"
                  (click)="isMobileFilterOpen.set(false)"
                  aria-label="Cerrar filtros"
                  class="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center text-sm"
                  >
                  <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </div>
              <store-filter-panel [eventTypes]="eventTypes()"
                [initialParams]="currentParams"
                (filtersChange)="onFiltersChange($event); isMobileFilterOpen.set(false)"
               />
            </div>
            <div class="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                (click)="isMobileFilterOpen.set(false)"
                class="w-full py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm"
                >
                Ver Espectáculos
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class SearchResultsComponent implements OnInit {
  private readonly searchService = inject(SearchService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seoService = inject(SeoService);
  private readonly metaPixel = inject(MetaPixelService);

  readonly isMobileFilterOpen = signal(false);
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly results = signal<SearchResult | null>(null);
  readonly eventTypes = signal<EventType[]>([]);
  readonly selectedArtist = signal<any | null>(null);
  readonly selectedGalleryPhoto = signal<string | null>(null);

  searchQuery = '';
  currentParams: SearchFilterParams = {};
  private lastTrackedQuery = '';

  openArtistModal(artist: any): void {
    this.selectedArtist.set(artist);
  }

  closeArtistModal(): void {
    this.selectedArtist.set(null);
  }

  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput$ = new Subject<string>();

  async ngOnInit(): Promise<void> {
    this.searchInput$
      .pipe(
        debounceTime(350),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        this.updateUrlParams({ query: value.trim() || undefined, page: 1 });
      });

    // 1. Fetch categories
    try {
      const types = await this.searchService.getEventTypes();
      this.eventTypes.set(types);
    } catch (err) {
      reportError(err, { operation: 'searchResults.loadEventTypes' });
    }

    // 2. React to query parameters in URL (cleaned up automatically on destroy)
    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(async (params) => {
      this.currentParams = {
        query: params['q'] || undefined,
        eventTypeId: params['type'] || undefined,
        dateFrom: params['dateFrom'] || undefined,
        dateTo: params['dateTo'] || undefined,
        sort: params['sort'] || 'date_asc',
        page: params['page'] ? Number(params['page']) : 1,
      };
      this.searchQuery = this.currentParams.query || '';
      this.updateSearchSeo();
      const trimmedQuery = this.currentParams.query?.trim() || '';
      if (trimmedQuery && trimmedQuery !== this.lastTrackedQuery) {
        this.metaPixel.track('Search', { search_string: trimmedQuery });
      }
      this.lastTrackedQuery = trimmedQuery;
      await this.executeSearch();
    });
  }

  private updateSearchSeo(): void {
    const q = this.currentParams.query;
    const typeParam = this.currentParams.eventTypeId;
    const matchedCategory = typeParam
      ? this.eventTypes().find(
          (t) =>
            t.id === typeParam ||
            t.name.toLowerCase().includes(typeParam.toLowerCase())
        )
      : undefined;

    if (q) {
      this.seoService.updateTags({
        title: `Boletos para "${q}" — Cartelera en Vivo`,
        description: `Encuentra boletos oficiales para "${q}" en BoletoCoqueto. Compra directo del artista sin crear cuenta y recibe tu código QR al instante.`,
      });
    } else if (matchedCategory) {
      this.seoService.updateTags({
        title: `Boletos de ${matchedCategory.name} — Cartelera Oficial`,
        description: `Explora los próximos eventos y conciertos de ${matchedCategory.name}. Entradas 100% oficiales con código QR y garantía PayPal en BoletoCoqueto.`,
      });
    } else {
      this.seoService.updateTags({
        title: 'Cartelera de Conciertos, Festivales y Shows en Vivo',
        description:
          'Explora la cartelera oficial de conciertos, festivales y eventos en vivo. Filtra por artista, género musical o fecha y asegura tus entradas con código QR.',
      });
    }
  }

  private async executeSearch(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.searchService.searchEvents(this.currentParams);
      this.results.set(data);
    } catch (err: unknown) {
      const classified = reportError(err, {
        operation: 'searchResults.executeSearch',
        query: this.currentParams.query ?? null,
        page: this.currentParams.page ?? 1,
      });
      this.errorMessage.set(toUserMessage(classified, 'Error al buscar eventos. Intenta de nuevo.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  onSearchInput(value: string): void {
    this.searchInput$.next(value ?? '');
  }

  onSearchSubmit(): void {
    this.updateUrlParams({ query: this.searchQuery.trim() || undefined, page: 1 });
  }

  onFiltersChange(filters: Partial<SearchFilterParams>): void {
    this.updateUrlParams({ ...filters, page: 1 });
  }

  changePage(newPage: number): void {
    this.updateUrlParams({ page: newPage });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  resetSearch(): void {
    this.searchQuery = '';
    this.router.navigate(['/search']);
  }

  private updateUrlParams(updates: Partial<SearchFilterParams>): void {
    const qParams: Record<string, string | number | undefined> = {
      q: updates.query !== undefined ? updates.query : this.currentParams.query,
      type: updates.eventTypeId !== undefined ? updates.eventTypeId : this.currentParams.eventTypeId,
      dateFrom: updates.dateFrom !== undefined ? updates.dateFrom : this.currentParams.dateFrom,
      dateTo: updates.dateTo !== undefined ? updates.dateTo : this.currentParams.dateTo,
      sort: updates.sort !== undefined ? updates.sort : this.currentParams.sort,
      page: updates.page !== undefined ? updates.page : this.currentParams.page,
    };

    // Clean undefined or empty values
    Object.keys(qParams).forEach((key) => {
      if (!qParams[key] || qParams[key] === '') {
        delete qParams[key];
      }
    });

    this.router.navigate(['/search'], { queryParams: qParams });
  }
}
