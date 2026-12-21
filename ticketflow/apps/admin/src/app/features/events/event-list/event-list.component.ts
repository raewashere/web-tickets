import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventsService } from '../events.service';
import { ArtistsService } from '../../artists/artists.service';
import { AuthService } from '@ticketflow/data-access';
import type { EventWithRelations, EventStatus } from '@ticketflow/models';
import { SkeletonComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-event-list',
  standalone: true,
  imports: [
    RouterModule,
    FormsModule,
    SkeletonComponent,
    DatePipe,
    DecimalPipe,
    NgClass
],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Mis Eventos & Conciertos
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Administra tus fechas, configuraciones de aforo, boletaje y estados de publicación.
          </p>
        </div>
    
        <a
          routerLink="/events/new"
          class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity self-start sm:self-auto"
          >
          <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
          <span>Crear Nuevo Evento</span>
        </a>
      </div>
    
      <!-- Stats Summary -->
      <section aria-label="Resumen de eventos" class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total Eventos</span>
            <i class="fa-solid fa-calendar-days text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ events().length }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Publicados</span>
            <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ publishedCount() }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Borradores</span>
            <i class="fa-solid fa-pen-ruler text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ draftCount() }}
          </p>
        </article>
    
        <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Completados</span>
            <i class="fa-solid fa-flag-checkered text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ completedCount() }}
          </p>
        </article>
      </section>
    
      <!-- Search & Status Tabs Filter -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <!-- Status Tabs -->
        <div class="flex items-center gap-1.5 p-1 bg-light-surface-variant dark:bg-dark-surface-variant rounded-lg self-start overflow-x-auto max-w-full">
          @for (tab of statusTabs; track tab) {
            <button
              type="button"
              (click)="selectTab(tab.key)"
            [ngClass]="activeTab === tab.key
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'"
              class="px-3.5 py-1.5 rounded-md font-label text-label-sm transition-colors whitespace-nowrap"
              >
              {{ tab.label }}
            </button>
          }
        </div>
    
        <!-- Search Input -->
        <div class="relative w-full md:max-w-xs">
          <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            placeholder="Buscar por nombre, recinto o dirección..."
            class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
        </div>
      </div>
    
      <!-- Loading State (Skeleton) -->
      @if (isLoading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md" aria-busy="true" aria-label="Cargando tus eventos">
          <tf-skeleton variant="event-card" />
          <tf-skeleton variant="event-card" />
          <tf-skeleton variant="event-card" />
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Events Grid -->
      @if (!isLoading() && filteredEvents().length > 0) {
        <div
          class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
          >
          @for (ev of filteredEvents(); track ev) {
            <article
              class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden flex flex-col justify-between group"
              >
              <div>
                <!-- Flyer Preview Header -->
                <div
                  class="h-44 relative overflow-hidden flex items-center justify-center"
                  [ngClass]="!ev.flyer_url ? 'bg-light-inverse-surface' : 'bg-light-surface-variant dark:bg-dark-surface-variant'"
                  >
                  @if (ev.flyer_url) {
                    <img
                      [src]="ev.flyer_url"
                      [alt]="ev.name"
                      class="w-full h-full object-cover object-center"
                      />
                  }
                  @if (!ev.flyer_url) {
                    <div class="text-center text-light-inverse-on-surface/80">
                      <span class="text-4xl block text-light-tertiary/80"><i class="fa-solid fa-palette" aria-hidden="true"></i></span>
                      <span class="font-label text-label-sm mt-1.5 block text-light-inverse-on-surface/75">Sin afiche promocional</span>
                    </div>
                  }
                  <!-- Status Badge on Flyer -->
                  <div class="absolute top-3 right-3">
                    <span
                      class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm shadow-sm"
                  [class.bg-light-tertiary-container]="ev.status === 'published'" [class.text-light-on-tertiary-container]="ev.status === 'published'" [class.bg-light-primary-container]="ev.status === 'completed'" [class.text-light-on-primary-container]="ev.status === 'completed'" [class.dark:bg-dark-primary-container]="ev.status === 'completed'" [class.dark:text-dark-on-primary-container]="ev.status === 'completed'" [class.bg-light-error-container]="ev.status === 'cancelled'" [class.text-light-on-error-container]="ev.status === 'cancelled'" [class.dark:bg-dark-error-container]="ev.status === 'cancelled'" [class.dark:text-dark-on-error-container]="ev.status === 'cancelled'" [class.bg-light-surface-variant]="ev.status === 'draft'" [class.text-light-on-surface-variant]="ev.status === 'draft'" [class.dark:bg-dark-surface-variant]="ev.status === 'draft'" [class.dark:text-dark-on-surface-variant]="ev.status === 'draft'"
                      >
                      {{ getStatusLabel(ev.status) }}
                    </span>
                  </div>
                  <!-- Category Pill -->
                  @if (ev.event_types) {
                    <div class="absolute bottom-3 left-3">
                      <span class="px-2.5 py-1 rounded-md bg-light-inverse-surface/85 backdrop-blur-sm text-light-inverse-on-surface font-label text-label-sm uppercase tracking-wider">
                        {{ ev.event_types.name }}
                      </span>
                    </div>
                  }
                </div>
                <!-- Event Information -->
                <div class="p-5 flex flex-col gap-3">
                  <div>
                    <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary transition-colors line-clamp-1">
                      <a [routerLink]="['/events', ev.id]">{{ ev.name }}</a>
                    </h3>
                    <!-- Date & Time -->
                    <p class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-1 flex items-center gap-1.5">
                      <i class="fa-regular fa-calendar text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                      <span>{{ ev.event_date | date:'mediumDate' }} · {{ ev.event_date | date:'HH:mm' }} hrs</span>
                    </p>
                  </div>
                  <!-- Venue and config -->
                  <div class="p-3 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 space-y-1">
                    <div class="flex items-center justify-between gap-2 text-light-on-surface dark:text-dark-on-surface">
                      <span class="font-label text-label-sm font-bold flex items-center gap-1.5 truncate">
                        <i class="fa-solid fa-location-dot text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                        <span class="truncate">{{ ev.venues?.name || 'Recinto no definido' }}</span>
                      </span>
                      @if (ev.venues?.verified) {
                        <span
                          class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container text-[10px]"
                          title="Recinto verificado"
                          >
                          <i class="fa-solid fa-check" aria-hidden="true"></i>
                        </span>
                      }
                    </div>
                    @if (ev.address) {
                      <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate flex items-center gap-1">
                        <i class="fa-solid fa-map-pin text-light-primary dark:text-dark-primary text-[10px]" aria-hidden="true"></i>
                        <span [title]="ev.address">{{ ev.address }}</span>
                      </p>
                    }
                    <div class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-between">
                      <span>Aforo: {{ ev.venue_configurations?.name || 'Estándar' }}</span>
                      @if (ev.venue_configurations?.capacity) {
                        <span class="font-mono tabular-nums font-semibold">
                          {{ ev.venue_configurations!.capacity | number }} pers.
                        </span>
                      }
                    </div>
                  </div>
                </div>
              </div>
              <!-- Card Footer Actions -->
              <footer class="px-5 pb-4 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
                <a
                  [routerLink]="['/events', ev.id]"
                  class="flex-1 inline-flex items-center justify-center px-3.5 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
                  >
                  Ver Detalle
                </a>
                <a
                  [routerLink]="['/events', ev.id, 'edit']"
                  title="Editar Evento"
                  class="inline-flex items-center justify-center px-3.5 py-2 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:opacity-90 transition-opacity"
                  >
                  <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                </a>
              </footer>
            </article>
          }
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredEvents().length === 0) {
        <div
          class="py-12 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3"
          >
          <i class="fa-solid fa-calendar-days text-3xl text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            {{ searchQuery || activeTab !== 'all' ? 'No se encontraron eventos' : 'Aún no tienes eventos registrados' }}
          </h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            {{ searchQuery || activeTab !== 'all'
            ? 'Prueba cambiando los filtros de estado o el término de búsqueda.'
            : 'Empieza programando tu primer concierto o espectáculo seleccionando fecha y recinto.' }}
          </p>
          @if (searchQuery || activeTab !== 'all') {
            <button
              type="button"
              (click)="resetFilters()"
              class="mt-1 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors"
              >
              Limpiar Filtros
            </button>
          }
          @if (!searchQuery && activeTab === 'all') {
            <a
              routerLink="/events/new"
              class="mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
              >
              <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
              <span>Crear Primer Evento</span>
            </a>
          }
        </div>
      }
    </div>
    `,
})
export class EventListComponent implements OnInit {
  private readonly eventsService = inject(EventsService);
  private readonly artistsService = inject(ArtistsService);
  private readonly authService = inject(AuthService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly events = signal<EventWithRelations[]>([]);

  searchQuery = '';
  activeTab = 'all';

  readonly statusTabs = [
    { key: 'all', label: 'Todos' },
    { key: 'published', label: 'Publicados' },
    { key: 'draft', label: 'Borradores' },
    { key: 'completed', label: 'Finalizados' },
    { key: 'cancelled', label: 'Cancelados' },
  ];

  readonly publishedCount = computed(() =>
    this.events().filter((e) => e.status === 'published').length
  );
  readonly draftCount = computed(() =>
    this.events().filter((e) => e.status === 'draft').length
  );
  readonly completedCount = computed(() =>
    this.events().filter((e) => e.status === 'completed').length
  );

  readonly filteredEvents = computed(() => {
    let list = this.events();
    if (this.activeTab !== 'all') {
      list = list.filter((e) => e.status === this.activeTab);
    }
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((e) =>
        e.name.toLowerCase().includes(q) ||
        (e.address && e.address.toLowerCase().includes(q)) ||
        (e.venues?.name && e.venues.name.toLowerCase().includes(q)) ||
        (e.venues?.address && e.venues.address.toLowerCase().includes(q))
      );
    }
    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadEvents();
  }

  async loadEvents(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.authService.user();
      let artistId: string | undefined;

      if (user && !this.authService.isAdmin()) {
        const profile = await this.artistsService.getMyArtistProfile(user.id);
        if (profile) {
          artistId = profile.id;
        }
      }

      const data = await this.eventsService.getMyEvents(artistId);
      this.events.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar los eventos';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  selectTab(key: string): void {
    this.activeTab = key;
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.activeTab = 'all';
  }

  getStatusLabel(status: EventStatus): string {
    switch (status) {
      case 'draft':
        return 'Borrador';
      case 'published':
        return 'Publicado';
      case 'cancelled':
        return 'Cancelado';
      case 'completed':
        return 'Finalizado';
      default:
        return status;
    }
  }

  getStatusBadgeVariant(status: EventStatus): 'default' | 'primary' | 'accent' | 'danger' {
    switch (status) {
      case 'published':
        return 'accent';
      case 'completed':
        return 'primary';
      case 'cancelled':
        return 'danger';
      case 'draft':
      default:
        return 'default';
    }
  }
}
