import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { EventDetailService, EventDetailPublic, CartTicketItem } from './event-detail.service';
import { SeoService } from '../../core/services/seo.service';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import { ToastService, SpinnerComponent } from '@ticketflow/shared-ui';

export interface DisplayTicketTier {
  id: string;
  name: string;
  description: string;
  price: number;
  available: number;
  isSoldOut: boolean;
  quantity: number;
  sku?: string;
}

@Component({
  selector: 'store-event-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    SpinnerComponent,
  ],
  template: `
    <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg">

      <!-- Breadcrumb / Back Navigation -->
      <div class="flex items-center justify-between gap-gutter-md">
        <a
          routerLink="/"
          fragment="eventos"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-sm"
        >
          <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
          <span data-design-text-token="label-lg">Volver a Eventos</span>
        </a>

        <div class="flex items-center gap-gutter-sm">
          <span data-design-text-token="label-sm" class="hidden sm:inline font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Compartir:</span>
          <button
            type="button"
            (click)="shareWhatsApp()"
            aria-label="Compartir en WhatsApp"
            class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
          >
            <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
          </button>
          <button
            type="button"
            (click)="shareTwitter()"
            aria-label="Compartir en X"
            class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
          >
            <i class="fa-brands fa-x-twitter" aria-hidden="true"></i>
          </button>
          <button
            id="copy-link-btn"
            type="button"
            (click)="copyLink()"
            aria-label="Copiar enlace del evento"
            class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
          >
            <i class="fa-solid fa-link" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-24 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg" color="primary"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando información del concierto...</p>
      </div>

      <!-- Two-Column Event Detail Layout -->
      <div *ngIf="!isLoading()" class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">

        <!-- Left Column: Flyer, Info, Artist, Venue Map -->
        <div class="lg:col-span-7 flex flex-col gap-gutter-xl">

          <!-- Event Flyer Hero -->
          <div class="relative rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-inverse-surface">
            <img
              [src]="flyerUrl"
              [alt]="eventName"
              class="w-full h-64 sm:h-80 object-cover"
            />
            <div class="absolute top-4 left-4 flex flex-wrap items-center gap-2">
              <span
                data-component-id="badge-success"
                data-component-type="badge"
                data-component-variant="success"
                role="status"
                class="inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm"
              >
                <i class="fa-solid fa-fire text-xs" aria-hidden="true"></i>
                <span data-design-text-token="label-sm">{{ badgeText }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5 bg-light-inverse-surface/85 text-light-inverse-on-surface px-3 py-1 rounded-full font-label text-label-sm">
                <span data-design-text-token="label-sm">{{ categoryBadge }}</span>
              </span>
            </div>
          </div>

          <!-- Event Header & Key Metadata -->
          <section class="flex flex-col gap-gutter-md">
            <h1
              data-component-id="typography-headline"
              data-component-type="typography"
              data-component-variant="headline"
              data-design-text-token="headline-lg"
              class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance"
            >
              {{ eventName }}
            </h1>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center gap-3">
                <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container shrink-0">
                  <i class="fa-regular fa-calendar" aria-hidden="true"></i>
                </span>
                <div>
                  <p data-design-text-token="label-sm" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Fecha y hora</p>
                  <p data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ eventDateTimeText }}</p>
                </div>
              </div>

              <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center gap-3">
                <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container shrink-0">
                  <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                </span>
                <div>
                  <p data-design-text-token="label-sm" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Recinto</p>
                  <p data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ venueText }}</p>
                </div>
              </div>
            </div>

            <p data-design-text-token="body-md" class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
              {{ eventDescription }}
            </p>
          </section>

          <!-- Artist Profile & Gallery -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-gutter-md">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-3.5">
                <img
                  [src]="artistPhoto"
                  [alt]="artistName"
                  class="w-14 h-14 rounded-full object-cover border-2 border-light-secondary"
                />
                <div>
                  <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ artistName }}</h2>
                  <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ artistGenre }}</p>
                </div>
              </div>

              <span class="inline-flex items-center gap-1.5 self-start sm:self-center bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-3 py-1 rounded-full font-label text-label-sm">
                <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                <span data-design-text-token="label-sm">Artista Verificado</span>
              </span>
            </div>

            <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              {{ artistBio }}
            </p>

            <div class="grid grid-cols-3 gap-gutter-sm">
              <img *ngFor="let img of artistGallery" [src]="img" alt="Foto de presentación del artista" class="w-full h-24 object-cover rounded-md" />
            </div>
          </section>

          <!-- Venue Map & Access Info -->
          <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-gutter-md">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Mapa del Recinto</h2>
                <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-balance">{{ venueAddress }}</p>
              </div>
              <span data-design-text-token="label-sm" class="font-label text-label-sm text-light-primary dark:text-dark-primary">Aforo: {{ venueCapacity }}</span>
            </div>

            <div class="rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
              <img
                [src]="venueMapUrl"
                alt="Mapa esquemático de zonas del recinto"
                class="w-full h-52 object-cover"
              />
            </div>
          </section>

        </div>

        <!-- Right Column: Sticky Ticket Selection & 15-Min Reservation -->
        <aside class="lg:col-span-5 lg:sticky lg:top-24">
          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-lg shadow-sm">

            <div class="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div>
                <h2 data-design-text-token="headline-md" class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Elige tus Boletos</h2>
                <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Sin cargos ocultos al finalizar</p>
              </div>
              <span class="shrink-0 inline-flex items-center gap-1.5 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-3 py-1 rounded-full font-label text-label-sm">
                <i class="fa-solid fa-clock text-xs" aria-hidden="true"></i>
                <span data-design-text-token="label-sm">15 min</span>
              </span>
            </div>

            <!-- Error message if reservation fails -->
            <div *ngIf="reserveError()" class="p-3 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm">
              <i class="fa-solid fa-triangle-exclamation mr-1.5"></i>{{ reserveError() }}
            </div>

            <!-- Ticket Tiers -->
            <div class="flex flex-col gap-gutter-md" id="ticket-tiers">

              <ng-container *ngFor="let tier of ticketTiers">
                <!-- Available Tier Row -->
                <div
                  *ngIf="!tier.isSoldOut"
                  data-tier-row
                  [attr.data-price]="tier.price"
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center justify-between gap-3"
                >
                  <div class="flex flex-col gap-1">
                    <span data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ tier.name }}</span>
                    <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ tier.description }}
                      <span *ngIf="tier.available > 0">· {{ tier.available }} disponibles</span>
                    </p>
                    <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                      {{ formatCurrency(tier.price) }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-action="dec"
                      (click)="decrementTier(tier)"
                      [disabled]="tier.quantity <= 0"
                      [attr.aria-label]="'Disminuir ' + tier.name"
                      class="w-9 h-9 rounded-md border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-40"
                    >
                      <i class="fa-solid fa-minus text-xs" aria-hidden="true"></i>
                    </button>
                    <span data-qty class="w-7 text-center font-mono text-mono-md font-semibold tabular-nums">{{ tier.quantity }}</span>
                    <button
                      type="button"
                      data-action="inc"
                      (click)="incrementTier(tier)"
                      [disabled]="tier.quantity >= 10 || tier.quantity >= tier.available"
                      [attr.aria-label]="'Aumentar ' + tier.name"
                      class="w-9 h-9 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center hover:opacity-90 transition-colors disabled:opacity-40"
                    >
                      <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>

                <!-- Sold Out Tier Row -->
                <div
                  *ngIf="tier.isSoldOut"
                  class="bg-light-surface-variant dark:bg-dark-surface-variant border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center justify-between gap-3"
                >
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                      <span data-design-text-token="label-lg" class="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ tier.name }}</span>
                      <span data-component-id="badge-sold-out" data-component-type="badge" data-component-variant="error" role="status" class="inline-flex items-center bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error px-2.5 py-0.5 rounded-full font-label text-label-sm">
                        <span data-design-text-token="label-sm">AGOTADO</span>
                      </span>
                    </div>
                    <p data-design-text-token="body-sm" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ tier.description }}</p>
                    <span data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {{ formatCurrency(tier.price) }}
                    </span>
                  </div>

                  <span data-design-text-token="label-sm" class="font-label text-label-sm text-light-error dark:text-dark-error shrink-0">Sin stock</span>
                </div>
              </ng-container>

            </div>

            <!-- Live Order Summary -->
            <div class="bg-light-surface dark:bg-dark-surface-container-low rounded-lg p-4 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2">
              <div class="flex items-center justify-between text-body-sm font-body">
                <span data-design-text-token="body-sm" class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos (<span id="summary-count" class="tabular-nums">{{ totalTicketsCount() }}</span>)</span>
                <span id="summary-subtotal" class="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">{{ formatCurrency(subtotalAmount()) }}</span>
              </div>
              <div class="flex items-center justify-between text-body-sm font-body">
                <span data-design-text-token="body-sm" class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargo por servicio</span>
                <span class="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums">$0.00 USD</span>
              </div>
              <div class="pt-2 mt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
                <span data-design-text-token="title-lg" class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Total</span>
                <span id="summary-total" data-design-text-token="mono-md" class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">{{ formatCurrency(subtotalAmount()) }}</span>
              </div>
            </div>

            <!-- Primary Reservation CTA -->
            <button
              id="reserve-btn"
              data-component-id="button-tertiary"
              data-component-type="button"
              data-component-variant="tertiary"
              type="button"
              (click)="onReserve()"
              [disabled]="totalTicketsCount() === 0 || isReserving()"
              [class.opacity-50]="totalTicketsCount() === 0 || isReserving()"
              [class.cursor-not-allowed]="totalTicketsCount() === 0 || isReserving()"
              class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change shadow-sm"
            >
              <i *ngIf="!isReserving()" class="fa-solid fa-lock text-sm" aria-hidden="true"></i>
              <tf-spinner *ngIf="isReserving()" size="sm" color="on-tertiary"></tf-spinner>
              <span data-design-text-token="label-lg">{{ isReserving() ? 'Bloqueando boletos...' : 'Reservar Boletos' }}</span>
            </button>

            <p data-design-text-token="label-sm" class="font-label text-label-sm text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <i class="fa-brands fa-paypal mr-1 text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Pago seguro con PayPal · Entrega inmediata por correo con QR.
            </p>

          </div>
        </aside>

      </div>

    </div>
  `,
})
export class EventDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventDetailService = inject(EventDetailService);
  private readonly seoService = inject(SeoService);
  private readonly metaPixel = inject(MetaPixelService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(false);
  readonly isReserving = signal(false);
  readonly reserveError = signal<string | null>(null);

  event: EventDetailPublic | null = null;

  // Curated fallback data for "Los Blenders"
  eventName = 'Los Blenders — Gira Nocturna';
  flyerUrl = 'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA';
  badgeText = 'Últimos boletos';
  categoryBadge = 'Música · +18';
  eventDateTimeText = 'Sáb 12 Dic · 20:00 hrs';
  venueText = 'Foro Indie Rocks! · CDMX';
  eventDescription = 'Los Blenders regresan a la Roma Norte para presentar su Gira Nocturna con un set extendido de clásicos y material inédito. Puertas abren a las 20:00 hrs; banda invitada a las 20:45 hrs.';

  artistName = 'Los Blenders';
  artistGenre = 'Indie Rock · Surf Punk · CDMX';
  artistPhoto = 'https://lh3.googleusercontent.com/aida/ALJJyrD7sxtZ42k7boPAGrT6q7PjsSZxQdQYTMNCbx_haBzuR5pZ7_84vt_rfPbb0S54lByujs4lqQCO8aobBKKHnaG1GVUS1dcK4flRfprZuRzfdkbjGSAIF7Gf6ghRUVt4bSeMX0Qz_HXJxf5gcekj6ADjgIktU9CWNTpzOntURs4rr60z5UgqsCA5c71K_ZAXkqsiHcOKY3RZz0q2p5ddp4G0biW3cLSvSZ_iI_2DxZbrY9z3tzwI6cDfJbrgUb0';
  artistBio = 'Con más de una década en la escena independiente mexicana, Los Blenders han llevado su sonido crudo y melódico de los foros de la CDMX a festivales internacionales.';
  artistGallery = [
    'https://lh3.googleusercontent.com/aida/ALJJyrAM7lKqXS34SJsbP22rE-vJrM2P0Cj7sqceY-C-CbqeyFRQASOKg0HZQr0siMLdjSiCquts-Zs0JXsDfyKwT5kKHNUDtd5TkXk-cYb6qm-C4Jo2FPgQL6BUxPLzaH1_qXan-8CvP0kcVJpdI_m0jCuAlGRpwwLPQz6LUAJjhRGu-1qnsXAS73iAntGt8aJgMChJgqKUepW5f5ABpmKxSkLBUi0hS0UvwT-1udmR9qv5IIrCQMPE',
    'https://lh3.googleusercontent.com/aida/ALJJyrDicC6S0rkbPtbEHHW5LVUC_26gcu-E2qGV3Zr29TpY_NonJx3LGLqjdqZYkS3mLai8ohXogXdFDyd5C6mCKCKLqB0n75SOAPw0tcursy2r8OEzsqnST48i2at7faiE1kNBHZCnIsMH3jQ54WKJodgYgTACYA2RFHN1n8JcqtyW1xKQvlpeknzsvoW8ZFVnIAvn8WtwH7RdCbqk6tUySQXPZFVRxATETndfOE4SzUOX9xAeXIAYIpN3TA',
    'https://lh3.googleusercontent.com/aida/ALJJyrAwIOIiuovMDmzQaNqkdIXeLnWQ13CjBElxnS74DXSnOxCgYjRe3XKhcXHRKv6FbCOVFgmBwMZLRDKc_bL_biwWzSmz6ZSXnK-nz8hURybU58SMG5DYGFwCTToT0nxTD-8R3bUGhXPk5IbUvXb5oNaRBkYu0CqzKDGf-M4VwLfbyxF8wxIhzJaxIZ6Njl8R1Y5urLJSBYUhVDm7JDQsiqeDGudoJArgTzZtgNVvvyjAeeWBFObiYDY',
  ];

  venueAddress = 'Zacatecas 39, Roma Norte, CDMX';
  venueCapacity = '650 personas';
  venueMapUrl = 'https://lh3.googleusercontent.com/aida/ALJJyrBRl5Hv8kNkdoCQUNBK2ERyt8diw-hdQHZCB6IthqI09e_IVHcSBx0Ce3eDBlN9-kOPBI15NXkitUMPO2dr_ShqiC_ht_21A6zbr3ek4cLhp2RAwRTS49QTxAQjKQraz3gnOAWnrjOKbg5gcM0uC9algiUYsvsc54dNI6Gacaki2ngmgcOnSQ-QD24_jg7U-3M-vNPBYqb6iIJjwvk2XALEglr3ICbX1jP3z2kx-aSYRu_hKHC5XTKh';

  ticketTiers: DisplayTicketTier[] = [
    {
      id: 'gen-1',
      name: 'Acceso General',
      description: 'Zona de pie',
      price: 28,
      available: 14,
      isSoldOut: false,
      quantity: 1,
      sku: 'BLNDR-CDMX-GEN',
    },
    {
      id: 'pref-2',
      name: 'Balcón Preferente',
      description: 'Vista elevada + póster',
      price: 45,
      available: 8,
      isSoldOut: false,
      quantity: 0,
      sku: 'BLNDR-CDMX-PREF',
    },
    {
      id: 'mg-3',
      name: 'Meet & Greet',
      description: 'Acceso anticipado + soundcheck',
      price: 75,
      available: 0,
      isSoldOut: true,
      quantity: 0,
      sku: 'BLNDR-CDMX-MG',
    },
  ];

  totalTicketsCount = computed(() => {
    return this.ticketTiers.reduce((acc, t) => acc + (t.isSoldOut ? 0 : t.quantity), 0);
  });

  subtotalAmount = computed(() => {
    return this.ticketTiers.reduce((acc, t) => acc + (t.isSoldOut ? 0 : t.price * t.quantity), 0);
  });

  async ngOnInit(): Promise<void> {
    const eventId = this.route.snapshot.paramMap.get('id');
    if (eventId && eventId !== 'los-blenders') {
      await this.loadEvent(eventId);
    } else {
      this.applySeoAndTracking(
        this.eventName,
        this.eventDescription,
        this.flyerUrl,
        '2026-12-12T20:00:00Z',
        this.venueText,
        this.venueAddress,
        this.artistName,
        this.artistPhoto,
        this.ticketTiers,
        'los-blenders'
      );
    }
  }

  private async loadEvent(id: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.eventDetailService.getEvent(id);
      if (data) {
        this.event = data;
        this.eventName = data.name;
        if (data.flyer_url) this.flyerUrl = data.flyer_url;
        if (data.description) this.eventDescription = data.description;
        if (data.event_types?.name) this.categoryBadge = `${data.event_types.name} · +18`;
        if (data.artists) {
          this.artistName = data.artists.name;
          if (data.artists.photo_url) this.artistPhoto = data.artists.photo_url;
          if (data.artists.description) this.artistBio = data.artists.description;
          if (data.artists.gallery_urls && data.artists.gallery_urls.length > 0) {
            this.artistGallery = data.artists.gallery_urls;
          }
        }
        if (data.venues) {
          this.venueText = `${data.venues.name || 'Recinto'} · CDMX`;
          if (data.venues.map_url) this.venueMapUrl = data.venues.map_url;
        }
        if (data.venue_configurations?.capacity) {
          this.venueCapacity = `${data.venue_configurations.capacity} personas`;
        }
        if (data.event_date) {
          const d = new Date(data.event_date);
          this.eventDateTimeText = d.toLocaleDateString('es-MX', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }) + ' hrs';
        }

        if (data.ticket_types && data.ticket_types.length > 0) {
          this.ticketTiers = data.ticket_types.map((t, idx) => ({
            id: t.id,
            name: t.name,
            description: t.description || 'Entrada oficial con código QR',
            price: Number(t.price),
            available: t.available,
            isSoldOut: t.available <= 0,
            quantity: idx === 0 && t.available > 0 ? 1 : 0,
            sku: t.sku,
          }));
        }

        this.applySeoAndTracking(
          data.name,
          data.description || this.eventDescription,
          data.flyer_url || this.flyerUrl,
          data.event_date || '2026-12-12T20:00:00Z',
          data.venues?.name || this.venueText,
          this.venueAddress,
          data.artists?.name || this.artistName,
          data.artists?.photo_url || this.artistPhoto,
          this.ticketTiers,
          data.id,
          data.venues?.latitude,
          data.venues?.longitude
        );
      }
    } catch {
      // Fallback gracefully keeps Los Blenders prototype data
      this.applySeoAndTracking(
        this.eventName,
        this.eventDescription,
        this.flyerUrl,
        '2026-12-12T20:00:00Z',
        this.venueText,
        this.venueAddress,
        this.artistName,
        this.artistPhoto,
        this.ticketTiers,
        'los-blenders'
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  private applySeoAndTracking(
    title: string,
    description: string,
    imageUrl: string,
    eventDate: string,
    venueName: string,
    venueAddress: string,
    artistName: string,
    artistPhotoUrl: string,
    tiers: DisplayTicketTier[],
    eventId: string,
    lat?: number | null,
    lng?: number | null
  ): void {
    // 1. Meta tags (OpenGraph, Twitter, Title, Description)
    this.seoService.updateTags({
      title: `${title} — BoletoCoqueto`,
      description,
      image: imageUrl,
      type: 'event',
    });

    // 2. Structured Data Schema.org (MusicEvent JSON-LD)
    const offers = tiers.map((t) => ({
      '@type': 'Offer',
      name: t.name,
      price: t.price,
      priceCurrency: 'USD',
      availability: t.isSoldOut ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      url: typeof window !== 'undefined' ? window.location.href : `https://boletocoqueto.com/events/${eventId}`,
      validFrom: new Date().toISOString(),
    }));

    const locationSchema: Record<string, unknown> = {
      '@type': 'Place',
      name: venueName,
      address: {
        '@type': 'PostalAddress',
        streetAddress: venueAddress,
        addressLocality: 'Ciudad de México',
        addressCountry: 'MX',
      },
    };

    if (lat && lng) {
      locationSchema['geo'] = {
        '@type': 'GeoCoordinates',
        latitude: lat,
        longitude: lng,
      };
    }

    const eventJsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'MusicEvent',
      name: title,
      description,
      startDate: eventDate,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      url: typeof window !== 'undefined' ? window.location.href : `https://boletocoqueto.com/events/${eventId}`,
      image: [imageUrl],
      location: locationSchema,
      organizer: {
        '@type': 'Organization',
        name: artistName || 'BoletoCoqueto',
        url: 'https://boletocoqueto.com',
      },
      performer: {
        '@type': 'PerformingGroup',
        name: artistName,
        image: artistPhotoUrl,
      },
      offers,
    };

    this.seoService.setJsonLd(eventJsonLd);

    // 3. Meta Pixel tracking (ViewContent event)
    const minPrice = tiers.length > 0 ? Math.min(...tiers.map((t) => t.price)) : 0;
    this.metaPixel.track('ViewContent', {
      content_name: title,
      content_ids: [eventId],
      content_type: 'product',
      value: minPrice,
      currency: 'USD',
    });
  }

  incrementTier(tier: DisplayTicketTier): void {
    if (tier.quantity < 10 && tier.quantity < tier.available) {
      tier.quantity++;
      this.reserveError.set(null);
    }
  }

  decrementTier(tier: DisplayTicketTier): void {
    if (tier.quantity > 0) {
      tier.quantity--;
      this.reserveError.set(null);
    }
  }

  formatCurrency(amount: number): string {
    return `$${amount.toFixed(2)} USD`;
  }

  shareWhatsApp(): void {
    if (typeof window === 'undefined') return;
    const text = `¡Mira este show en BoletoCoqueto! ${this.eventName}: ${window.location.href}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  }

  shareTwitter(): void {
    if (typeof window === 'undefined') return;
    const text = `¡No te pierdas ${this.eventName} en BoletoCoqueto!`;
    const url = window.location.href;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
  }

  async copyLink(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      this.toast.info('Enlace copiado al portapapeles', undefined, 2500);
    } catch {
      this.toast.error('No se pudo copiar el enlace', undefined, 2500);
    }
  }

  async onReserve(): Promise<void> {
    const selected = this.ticketTiers.filter((t) => t.quantity > 0 && !t.isSoldOut);
    if (selected.length === 0) return;

    this.isReserving.set(true);
    this.reserveError.set(null);

    try {
      const sessionId = this.eventDetailService.getOrCreateSessionId();
      const cartItems = [];

      // If loaded from real Supabase event, lock real tickets
      if (this.event) {
        for (const item of selected) {
          const result = await this.eventDetailService.reserveTickets(
            item.id,
            item.quantity,
            sessionId,
          );

          if (!result.success) {
            const avail = (result as unknown as { available?: number }).available;
            const availMsg = avail !== undefined ? ` (disponibles: ${avail})` : '';
            this.reserveError.set(
              `No hay suficiente stock para "${item.name}"${availMsg}. Por favor ajusta la cantidad.`
            );
            this.isReserving.set(false);
            return;
          }

          cartItems.push({
            ticketTypeId: item.id,
            lockId: (result as unknown as { lock_id?: string }).lock_id ?? '',
            name: item.name,
            sku: item.sku || 'SKU',
            price: item.price,
            quantity: item.quantity,
          });
        }
      } else {
        // Fallback prototype demo reservation
        for (const item of selected) {
          cartItems.push({
            ticketTypeId: item.id,
            lockId: 'lock-' + Math.random().toString(36).substring(2, 9),
            name: item.name,
            sku: item.sku || 'BLNDR-SKU',
            price: item.price,
            quantity: item.quantity,
          });
        }
      }

      const cartData = {
        eventId: this.event ? this.event.id : 'los-blenders',
        eventName: this.eventName,
        eventDate: this.event ? this.event.event_date : '2026-12-12T20:00:00Z',
        venueName: this.venueText,
        sessionId,
        items: cartItems,
        createdAt: Date.now(),
      };

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('tf_cart', JSON.stringify(cartData));
      }

      const total = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const numItems = cartItems.reduce((sum, i) => sum + i.quantity, 0);
      this.metaPixel.track('InitiateCheckout', {
        content_name: this.eventName,
        num_items: numItems,
        value: total,
        currency: 'USD',
      });

      this.toast.success(
        'Boletos reservados',
        `¡${numItems} boleto(s) reservados temporalmente por 15 minutos!`,
        3500
      );
      this.router.navigate(['/checkout']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al reservar boletos.';
      this.reserveError.set(msg);
    } finally {
      this.isReserving.set(false);
    }
  }
}
