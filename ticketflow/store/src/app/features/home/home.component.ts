import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HomeService } from './home.service';
import { ToastService } from '@ticketflow/shared-ui';

export interface DisplayEvent {
  id: string;
  title: string;
  category: 'musica' | 'comedia' | 'teatro' | 'charlas';
  city: 'CDMX' | 'Monterrey' | 'Guadalajara';
  searchKeywords: string;
  imageUrl: string;
  imageAlt: string;
  badgeText: string;
  badgeIcon?: string;
  badgeVariant: 'success' | 'error';
  date: string;
  price: string;
  venue: string;
  accessType: string;
  isSoldOut: boolean;
  link?: string;
}

@Component({
  selector: 'store-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
  ],
  template: `
    <div class="space-y-0">
      <!-- Hero Section with Search -->
      <section class="relative bg-light-inverse-surface text-light-inverse-on-surface overflow-hidden">
        <img
          src="https://lh3.googleusercontent.com/aida/ALJJyrAM7lKqXS34SJsbP22rE-vJrM2P0Cj7sqceY-C-CbqeyFRQASOKg0HZQr0siMLdjSiCquts-Zs0JXsDfyKwT5kKHNUDtd5TkXk-cYb6qm-C4Jo2FPgQL6BUxPLzaH1_qXan-8CvP0kcVJpdI_m0jCuAlGRpwwLPQz6LUAJjhRGu-1qnsXAS73iAntGt8aJgMChJgqKUepW5f5ABpmKxSkLBUi0hS0UvwT-1udmR9qv5IIrCQMPE"
          alt="Público disfrutando de un concierto independiente con iluminación cálida"
          class="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div class="absolute inset-0 bg-light-inverse-surface/70"></div>

        <div class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div class="max-w-3xl flex flex-col gap-gutter-md">
            <h1
              data-component-id="typography-display"
              data-component-type="typography"
              data-component-variant="display"
              data-design-text-token="display-lg"
              class="font-display text-display-lg-mobile md:text-display-lg text-light-inverse-on-surface text-balance"
            >
              Descubre tu próximo show en vivo sin comisiones abusivas
            </h1>

            <p
              data-component-id="typography-body"
              data-component-type="typography"
              data-component-variant="body"
              data-design-text-token="body-md"
              class="font-body text-body-md text-light-inverse-on-surface/85 max-w-prose text-pretty"
            >
              Conecta directo con músicos, comediantes y recintos independientes en México y LATAM. Reserva en segundos y recibe tu boleto QR al instante.
            </p>

            <!-- Search Bar -->
            <form
              id="search-form"
              (ngSubmit)="applyFilters()"
              class="mt-2 bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface p-2 rounded-lg border border-light-outline-variant/30 shadow-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-center"
            >
              <div class="md:col-span-6 relative flex items-center">
                <span aria-hidden="true" class="absolute left-3.5 text-light-outline dark:text-dark-outline">
                  <i class="fa-solid fa-magnifying-glass"></i>
                </span>
                <input
                  id="search-input"
                  [(ngModel)]="searchQuery"
                  (input)="applyFilters()"
                  name="searchQuery"
                  type="search"
                  aria-label="Buscar evento, artista o recinto"
                  placeholder="Buscar evento, artista o recinto..."
                  class="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border-transparent dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                />
              </div>

              <div class="md:col-span-3 relative flex items-center">
                <span aria-hidden="true" class="absolute left-3.5 text-light-outline dark:text-dark-outline">
                  <i class="fa-solid fa-location-dot"></i>
                </span>
                <select
                  id="city-filter"
                  [(ngModel)]="selectedCity"
                  (change)="applyFilters()"
                  name="selectedCity"
                  aria-label="Filtrar por ciudad"
                  class="w-full pl-10 pr-8 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border-transparent dark:bg-dark-surface-variant dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                >
                  <option value="all">Todas las ciudades</option>
                  <option value="CDMX">Ciudad de México</option>
                  <option value="Monterrey">Monterrey</option>
                  <option value="Guadalajara">Guadalajara</option>
                </select>
              </div>

              <div class="md:col-span-3">
                <button
                  data-component-id="button-tertiary"
                  data-component-type="button"
                  data-component-variant="tertiary"
                  type="submit"
                  class="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shadow-sm"
                >
                  <span data-design-text-token="label-lg">Buscar Shows</span>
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
              *ngFor="let cat of categories"
              type="button"
              (click)="setCategory(cat.id)"
              [class]="activeCategory === cat.id
                ? 'category-chip px-4 py-2 rounded-full font-label text-label-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors duration-state-change shadow-sm'
                : 'category-chip px-4 py-2 rounded-full font-label text-label-lg bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors duration-state-change'"
            >
              <span data-design-text-token="label-lg">{{ cat.label }}</span>
            </button>
          </div>

          <p id="results-count" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            <span data-design-text-token="label-sm">{{ resultsCountText }}</span>
          </p>
        </div>

        <!-- Events Grid -->
        <div *ngIf="filteredEvents.length > 0" id="events-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
          <article
            *ngFor="let ev of filteredEvents"
            data-event-card
            [attr.data-category]="ev.category"
            [attr.data-city]="ev.city"
            [attr.data-search]="ev.searchKeywords"
            data-component-id="card-action"
            data-component-type="card"
            data-component-variant="action"
            class="h-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden flex flex-col justify-between hover:border-light-secondary dark:hover:border-dark-secondary hover:shadow-lg transition-all duration-card-hover ease-card-hover"
          >
            <div>
              <div class="relative h-48 overflow-hidden bg-light-surface-variant dark:bg-dark-surface-variant">
                <img
                  [src]="ev.imageUrl"
                  [alt]="ev.imageAlt"
                  class="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="lazy"
                />
                <span
                  [attr.data-component-id]="ev.badgeVariant === 'error' ? 'badge-sold-out' : 'badge-success'"
                  data-component-type="badge"
                  [attr.data-component-variant]="ev.badgeVariant"
                  role="status"
                  [class]="ev.badgeVariant === 'error'
                    ? 'absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error px-3 py-1 rounded-full font-label text-label-sm shadow-sm'
                    : 'absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm'"
                >
                  <i *ngIf="ev.badgeIcon" [class]="ev.badgeIcon + ' text-xs'" aria-hidden="true"></i>
                  <span data-design-text-token="label-sm">{{ ev.badgeText }}</span>
                </span>
              </div>

              <div class="p-4 flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between gap-2">
                  <span data-design-text-token="label-sm" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <i class="fa-regular fa-calendar mr-1" aria-hidden="true"></i>{{ ev.date }}
                  </span>
                  <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                    {{ ev.price }}
                  </span>
                </div>

                <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface text-balance line-clamp-1">
                  {{ ev.title }}
                </h2>

                <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  <i class="fa-solid fa-location-dot mr-1.5" aria-hidden="true"></i>{{ ev.venue }} · {{ ev.city }}
                </p>
              </div>
            </div>

            <footer class="px-4 pb-4 pt-2 flex items-center justify-between gap-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <span
                data-design-text-token="label-sm"
                [class]="ev.isSoldOut ? 'font-label text-label-sm text-light-error dark:text-dark-error font-semibold' : 'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'"
              >
                {{ ev.accessType }}
              </span>

              <a *ngIf="!ev.isSoldOut" [routerLink]="ev.link ? ev.link : ['/search']" [queryParams]="{ q: ev.title }">
                <button
                  data-component-id="button-primary"
                  data-component-type="button"
                  data-component-variant="primary"
                  type="button"
                  class="inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change shadow-sm"
                >
                  <span data-design-text-token="label-lg">Comprar Boletos</span>
                </button>
              </a>

              <button
                *ngIf="ev.isSoldOut"
                (click)="onWaitlist(ev)"
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                type="button"
                class="inline-flex items-center justify-center gap-2 border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:bg-light-primary-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change"
              >
                <span data-design-text-token="label-lg">Lista de Espera</span>
              </button>
            </footer>
          </article>
        </div>

        <!-- Empty Search State -->
        <div
          *ngIf="filteredEvents.length === 0"
          id="empty-state"
          class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-gutter-sm my-6"
        >
          <i class="fa-solid fa-ticket text-3xl text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
          <h3 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            No encontramos shows con ese filtro
          </h3>
          <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Prueba otra ciudad, categoría o limpia tu búsqueda.
          </p>
          <button
            (click)="resetFilters()"
            id="reset-filters"
            type="button"
            class="mt-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
          >
            <span data-design-text-token="label-lg">Ver todos los eventos</span>
          </button>
        </div>

      </section>

      <!-- Organizer CTA Banner -->
      <section id="vender" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        <div class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-8 lg:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-gutter-lg shadow-xl">
          <div class="max-w-2xl flex flex-col gap-gutter-sm">
            <h2
              data-design-text-token="headline-lg"
              class="font-headline text-headline-md lg:text-headline-lg text-light-inverse-on-surface text-balance"
            >
              ¿Organizas conciertos, stand-up o teatro?
            </h2>
            <p
              data-design-text-token="body-md"
              class="font-body text-body-md text-light-inverse-on-surface/80 text-pretty"
            >
              Publica tu evento en minutos, cobra con PayPal sin contratos forzosos y valida boletos QR en puerta desde tu celular.
            </p>
          </div>
          <a href="https://ticketflow-admin.vercel.app/" target="_blank" rel="noopener noreferrer">
            <button
              data-component-id="button-tertiary"
              data-component-type="button"
              data-component-variant="tertiary"
              type="button"
              class="shrink-0 inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-colors duration-state-change shadow-md"
            >
              <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
              <span data-design-text-token="label-lg">Comenzar a Vender</span>
            </button>
          </a>
        </div>
      </section>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly isLoading = signal(false);

  searchQuery = '';
  selectedCity = 'all';
  activeCategory = 'all';

  readonly categories = [
    { id: 'all', label: 'Todos' },
    { id: 'musica', label: 'Música' },
    { id: 'comedia', label: 'Stand Up' },
    { id: 'teatro', label: 'Teatro' },
    { id: 'charlas', label: 'Charlas' },
  ];

  readonly allEvents: DisplayEvent[] = [
    {
      id: 'los-blenders',
      title: 'Los Blenders en Vivo',
      category: 'musica',
      city: 'CDMX',
      searchKeywords: 'los blenders en vivo gira nocturna foro indie rocks cdmx',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA',
      imageAlt: 'Los Blenders tocando en vivo bajo luces violetas y ámbar',
      badgeText: 'Últimos boletos',
      badgeIcon: 'fa-solid fa-fire',
      badgeVariant: 'success',
      date: 'Sáb 12 Dic · 20:00',
      price: '$28.00 USD',
      venue: 'Foro Indie Rocks!',
      accessType: 'Acceso General',
      isSoldOut: false,
    },
    {
      id: 'stand-up-sin-filtro',
      title: 'Stand Up: Sin Filtro',
      category: 'comedia',
      city: 'CDMX',
      searchKeywords: 'stand up sin filtro teatro varsovia cdmx',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrDFcAiMTroYNli5ipvWuIXVizLKscnztpgfcy_OdvgA3RmZGb1Vfy0cseUvAi06spAVySyJwP7RX5IxROTHn2QhuI1UgwxCFWQc9tTIXqnxOJNl75ybAiJHxf6zTai6BdeFaFzL0IlGqIVMVXJxyFaYXKoQKWHeA-Twicdhzmkcd-Ei4TTs4rr2sXiJxS7yWoFciZhJTOUxB3NUImnTWq_5sIcABz2NPSeSXtgni_hMxs4VbOkQVA',
      imageAlt: 'Escenario íntimo de stand-up comedy con micrófono bajo reflector dorado',
      badgeText: 'Disponible',
      badgeIcon: 'fa-solid fa-circle-check',
      badgeVariant: 'success',
      date: 'Vie 18 Dic · 21:30',
      price: '$35.00 USD',
      venue: 'Teatro Varsovia',
      accessType: '2 localidades',
      isSoldOut: false,
    },
    {
      id: 'sesion-jazz-vinilos',
      title: 'Sesión de Jazz & Vinilos',
      category: 'musica',
      city: 'Monterrey',
      searchKeywords: 'sesion de jazz vinilos cafe iguana monterrey',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrB0z41oojHYuwnbwxGp-pl5HXOVETYRhlggT1AJVSYHJUex2OvW_5GqAYY3IMpLfy_0TesiV3XW-ajEwjT0hvrHerEZj_NGp1Lv4QyjsUIHDEDPsKazrnZAuv-E6r61S2qa5GRtoMeImtooNMtBfmM-5P0clmdwWVlHwwqFE1ElZybhq8siu3lbak3XmSvuU_YhU95uKUJYXRZBuzwFMQa0pyNRd2YicBPc70vcYKHy4eKQd4glVqR7P1A',
      imageAlt: 'Cuarteto de jazz tocando en club nocturno con iluminación cálida',
      badgeText: 'Disponible',
      badgeIcon: 'fa-solid fa-circle-check',
      badgeVariant: 'success',
      date: 'Sáb 19 Dic · 21:00',
      price: '$18.00 USD',
      venue: 'Café Iguana',
      accessType: 'Mesa + Trago',
      isSoldOut: false,
    },
    {
      id: 'festival-pulso-indie',
      title: 'Festival Pulso Indie',
      category: 'musica',
      city: 'Guadalajara',
      searchKeywords: 'festival pulso independiente parque trasloma guadalajara',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrAwIOIiuovMDmzQaNqkdIXeLnWQ13CjBElxnS74DXSnOxCgYjRe3XKhcXHRKv6FbCOVFgmBwMZLRDKc_bL_biwWzSmz6ZSXnK-nz8hURybU58SMG5DYGFwCTToT0nxTD-8R3bUGhXPk5IbUvXb5oNaRBkYu0CqzKDGf-M4VwLfbyxF8wxIhzJaxIZ6Njl8R1Y5urLJSBYUhVDm7JDQsiqeDGudoJArgTzZtgNVvvyjAeeWBFObiYDY',
      imageAlt: 'Escenario al aire libre durante el atardecer en festival de música independiente',
      badgeText: 'Destacado',
      badgeIcon: 'fa-solid fa-star',
      badgeVariant: 'success',
      date: 'Dom 20 Dic · 16:00',
      price: '$45.00 USD',
      venue: 'Parque Trasloma',
      accessType: 'Fase 2 · 3 zonas',
      isSoldOut: false,
    },
    {
      id: 'obra-el-ultimo-acto',
      title: 'Obra: El Último Acto',
      category: 'teatro',
      city: 'Guadalajara',
      searchKeywords: 'obra el ultimo acto teatro diana guadalajara',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrDTEtaFNA0gRBBk-UQXOM9x7HiApBPNtHahA9hgZq32huMofmyrMpBEemEJmCkB0-kpcYhFi8Npdr_OmfaenglpjL3aMazYa3Uasq44vWV3Xg0wCrtt9J6cj3X0wFIetUnStnGqiaA333o0w6G0aw1SSsZ19FU3-DRGIhONVnu2nRZFyOO7eMxC4OrIOEtPbWMTmgMjN7eOIZenqR2UBx7zrZqSWaeB2FMa0hWpGiNf_6hpY0Vl8Q',
      imageAlt: 'Escena dramática de teatro contemporáneo con iluminación cálida',
      badgeText: 'AGOTADO',
      badgeIcon: '',
      badgeVariant: 'error',
      date: 'Jue 24 Dic · 19:30',
      price: '$22.00 USD',
      venue: 'Teatro Diana',
      accessType: 'Sin stock',
      isSoldOut: true,
    },
    {
      id: 'produccion-musical-diy',
      title: 'Producción Musical DIY',
      category: 'charlas',
      city: 'CDMX',
      searchKeywords: 'produccion musical diy centro cultural roberto cantoral cdmx',
      imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrDP8taA4En8b4sf7Nz1Hz9fpWQzqtE7TzHkRUdtOBuNb19OWw8m05zyBgyrHk-bmdAyb8BZ-G9EXsa7XoDMhY9tlkz8YtweEjdjXEGZ9wLVDqqOcXyUHJcKU4uhs57NqlfxpbxDaQ3ZIFFKRlcI6KRQq26nIZiccrwSe6SqD_uvuv7gt8_j9VTR90ft_ZkrTLdJ6ySKoKSHJ-ZV-K-0SefL_ig6czJHF24eW-kv7Hl_h23zWNXLyZUz',
      imageAlt: 'Productor musical independiente frente a sintetizador analógico en estudio',
      badgeText: 'Disponible',
      badgeIcon: 'fa-solid fa-circle-check',
      badgeVariant: 'success',
      date: 'Sáb 26 Dic · 17:00',
      price: '$15.00 USD',
      venue: 'Centro Cultural Cantoral',
      accessType: 'Cupo limitado',
      isSoldOut: false,
    },
  ];

  filteredEvents: DisplayEvent[] = [];

  get resultsCountText(): string {
    const count = this.filteredEvents.length;
    return `${count} ${count === 1 ? 'evento disponible' : 'eventos disponibles'}`;
  }

  async ngOnInit(): Promise<void> {
    this.filteredEvents = [...this.allEvents];
    await this.tryMergeBackendEvents();
  }

  private async tryMergeBackendEvents(): Promise<void> {
    try {
      const backendEvents = await this.homeService.getFeaturedEvents();
      if (backendEvents && backendEvents.length > 0) {
        // Map backend events into display format and prepend/merge if desired
        const mapped: DisplayEvent[] = backendEvents.map((be) => {
          const cat = (be.event_types?.name?.toLowerCase().includes('comedia')
            ? 'comedia'
            : be.event_types?.name?.toLowerCase().includes('teatro')
            ? 'teatro'
            : be.event_types?.name?.toLowerCase().includes('charla')
            ? 'charlas'
            : 'musica') as DisplayEvent['category'];

          const minPrice = be.ticket_types && be.ticket_types.length > 0
            ? Math.min(...be.ticket_types.map((t) => t.price))
            : 0;

          const venueAddr = be.venues?.address || be.address || '';
          const totalAvailable = (be.ticket_types || []).reduce(
            (sum, t) => sum + Math.max(0, (t.stock || 0) - (t.sold || 0) - (t.reserved || 0)),
            0
          );
          const hasTickets = Boolean(be.ticket_types && be.ticket_types.length > 0);

          return {
            id: be.id,
            title: be.name,
            category: cat,
            city: (venueAddr.includes('Monterrey')
              ? 'Monterrey'
              : venueAddr.includes('Guadalajara')
              ? 'Guadalajara'
              : 'CDMX') as DisplayEvent['city'],
            searchKeywords: `${be.name} ${be.artists?.name || ''} ${be.venues?.name || ''} ${venueAddr}`.toLowerCase(),
            imageUrl: be.flyer_url || this.allEvents[0].imageUrl,
            imageAlt: be.name,
            badgeText: 'Disponible',
            badgeIcon: 'fa-solid fa-circle-check',
            badgeVariant: 'success',
            date: be.event_date ? new Date(be.event_date).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Próximamente',
            price: minPrice > 0 ? `$${minPrice.toFixed(2)} USD` : 'Cortesía',
            venue: be.venues?.name || 'Recinto Confirmado',
            accessType: 'Acceso General',
            isSoldOut: (hasTickets && totalAvailable <= 0) || be.status === 'cancelled',
            link: `/events/${be.id}`,
          };
        });

        // If backend provided events, prepend them to allEvents
        this.allEvents.unshift(...mapped);
        this.applyFilters();
      }
    } catch {
      // Graceful fallback to static curated events
    }
  }

  setCategory(categoryId: string): void {
    this.activeCategory = categoryId;
    this.applyFilters();
  }

  applyFilters(): void {
    const query = (this.searchQuery || '').trim().toLowerCase();
    const city = this.selectedCity;
    const cat = this.activeCategory;

    this.filteredEvents = this.allEvents.filter((ev) => {
      const catMatch = cat === 'all' || ev.category === cat;
      const cityMatch = city === 'all' || ev.city === city;
      const textMatch =
        !query ||
        ev.searchKeywords.includes(query) ||
        ev.title.toLowerCase().includes(query) ||
        ev.venue.toLowerCase().includes(query);

      return catMatch && cityMatch && textMatch;
    });
  }

  resetFilters(): void {
    this.activeCategory = 'all';
    this.selectedCity = 'all';
    this.searchQuery = '';
    this.applyFilters();
  }

  onWaitlist(ev: DisplayEvent): void {
    this.toast.info(
      'Lista de espera',
      `¡Te has anotado a la lista de espera para "${ev.title}"! Te notificaremos si se liberan boletos.`,
      4000
    );
  }
}
