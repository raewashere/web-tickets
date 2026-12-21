import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { EventDetailService, EventDetailPublic, CartTicketItem } from './event-detail.service';
import { TicketSelectorComponent } from './ticket-selector.component';
import { VenueMapComponent } from './venue-map.component';
import { SeoService } from '../../core/services/seo.service';
import { MetaPixelService } from '../../core/services/meta-pixel.service';
import { ToastService, SkeletonComponent, BrandLogoComponent } from '@ticketflow/shared-ui';
import type { EventLineupItem, LineupRole } from '@ticketflow/models';

@Component({
  selector: 'store-event-detail',
  standalone: true,
  imports: [
    RouterModule,
    SkeletonComponent,
    BrandLogoComponent,
    TicketSelectorComponent,
    VenueMapComponent,
    DecimalPipe,
    NgClass
],
  template: `
    <div
      class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-gutter-lg"
      [class.pb-24]="hasAvailableTickets()"
      [class.lg:pb-8]="hasAvailableTickets()"
      >
    
      <!-- Breadcrumb / Back Navigation -->
      <div class="flex items-center justify-between gap-gutter-md">
        <a
          routerLink="/search"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-sm"
          >
          <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
          <span>Volver a la Cartelera</span>
        </a>
    
        @if (event()) {
          <div class="flex items-center gap-gutter-sm">
            <span class="hidden sm:inline font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Compartir:</span>
            @if (canNativeShare) {
              <button
                type="button"
                (click)="shareNative()"
                aria-label="Compartir evento"
                class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
                >
                <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
              </button>
            }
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
              type="button"
              (click)="shareFacebook()"
              aria-label="Compartir en Facebook"
              class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors"
              >
              <i class="fa-brands fa-facebook-f" aria-hidden="true"></i>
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
        }
      </div>
    
      <!-- Loading State (Skeleton) -->
      @if (isLoading()) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start" aria-busy="true" aria-label="Cargando información del evento">
          <div class="lg:col-span-7 flex flex-col gap-gutter-lg">
            <tf-skeleton variant="event-card" />
            <tf-skeleton variant="card" />
          </div>
          <div class="lg:col-span-5 flex flex-col gap-gutter-md">
            <tf-skeleton variant="card" />
            <tf-skeleton variant="card" />
          </div>
        </div>
      }
    
      <!-- Error / Not Found State -->
      @if (!isLoading() && errorMessage()) {
        <div
          class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-4"
          >
          <div class="w-16 h-16 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-error dark:text-dark-error flex items-center justify-center text-2xl">
            <i class="fa-solid fa-calendar-xmark" aria-hidden="true"></i>
          </div>
          <div class="space-y-1 max-w-md">
            <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Evento no disponible
            </h2>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ errorMessage() }}
            </p>
          </div>
          <a
            routerLink="/search"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shadow-sm"
            >
            <i class="fa-solid fa-compass" aria-hidden="true"></i>
            <span>Explorar Cartelera</span>
          </a>
        </div>
      }
    
      <!-- Two-Column Event Detail Layout -->
      @if (!isLoading() && event(); as ev) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <!-- Left Column: Flyer, Info, Artist, Venue Map -->
          <div class="lg:col-span-7 flex flex-col gap-gutter-xl">
            <!-- Event Flyer Hero -->
            <div class="relative rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-inverse-surface">
              @if (ev.flyer_url) {
                <img
                  [src]="ev.flyer_url"
                  [alt]="ev.name"
                  fetchpriority="high"
                  class="w-full h-64 sm:h-80 object-cover"
                  />
              }
              @if (!ev.flyer_url) {
                <div
                  class="w-full h-64 sm:h-80 flex flex-col items-center justify-center bg-gradient-to-br from-light-inverse-surface via-light-primary to-light-secondary/60 p-6"
                  >
                  <tf-brand-logo variant="stacked" size="md" theme="dark" badge="LIVE" />
                </div>
              }
              <div class="absolute top-4 left-4 flex flex-wrap items-center gap-2">
                <span
                  role="status"
                [ngClass]="availabilityBadge().variant === 'error'
                  ? 'inline-flex items-center gap-1.5 bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error px-3 py-1 rounded-full font-label text-label-sm shadow-sm'
                  : 'inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm'"
                  >
                  <i [class]="availabilityBadge().icon + ' text-xs'" aria-hidden="true"></i>
                  <span>{{ availabilityBadge().label }}</span>
                </span>
                @if (ev.event_types?.name) {
                  <span
                    class="inline-flex items-center gap-1.5 bg-light-inverse-surface/85 text-light-inverse-on-surface px-3 py-1 rounded-full font-label text-label-sm"
                    >
                    <span>{{ ev.event_types!.name }}</span>
                  </span>
                }
              </div>
            </div>
            <!-- Event Header & Key Metadata -->
            <section class="flex flex-col gap-gutter-md">
              <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                {{ ev.name }}
              </h1>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center gap-3">
                  <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container shrink-0">
                    <i class="fa-regular fa-calendar" aria-hidden="true"></i>
                  </span>
                  <div>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Fecha y hora</p>
                    <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ formatDateTime(ev.event_date) }}</p>
                    @if (ev.doors_open) {
                      <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        Puertas: {{ formatTimeOnly(ev.doors_open) }}
                        @if (ev.duration_minutes) {
                          <span> · Duración aprox. {{ ev.duration_minutes }} min</span>
                        }
                      </p>
                    }
                  </div>
                </div>
                <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center gap-3">
                  <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container shrink-0">
                    <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
                  </span>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Recinto</p>
                      @if (ev.venues?.verified) {
                        <span
                          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] font-semibold"
                          >
                          <i class="fa-solid fa-circle-check text-[10px]" aria-hidden="true"></i>
                          <span>Recinto verificado</span>
                        </span>
                      }
                    </div>
                    <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {{ ev.venues?.name || 'Recinto por confirmar' }}
                    </p>
                    @if (ev.venue_configurations?.name) {
                      <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        Formato: {{ ev.venue_configurations!.name }}
                      </p>
                    }
                  </div>
                </div>
              </div>
              @if (ev.description) {
                <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty whitespace-pre-line">
                  {{ ev.description }}
                </p>
              }
            </section>
            <!-- Multi-Artist Line-up & Set Times -->
            @if (sortedLineup().length > 0) {
              <section
                class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-gutter-md"
                >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <span class="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container shrink-0">
                      <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                    </span>
                    <div>
                      <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Line-up y Horarios
                      </h2>
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Artistas participantes y orden de presentación
                      </p>
                    </div>
                  </div>
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm">
                    {{ sortedLineup().length }} {{ sortedLineup().length === 1 ? 'artista' : 'artistas' }}
                  </span>
                </div>
                <div class="flex flex-col gap-gutter-sm">
                  @for (slot of sortedLineup(); track slot) {
                    <div
                      class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                      >
                      <div class="flex flex-col gap-1 min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                          <span
                            class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm"
                            [ngClass]="getLineupRoleBadgeClass(slot.role)"
                            >
                            {{ formatLineupRole(slot.role) }}
                          </span>
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                            {{ slot.artist_name }}
                          </span>
                        </div>
                        @if (slot.stage_name) {
                          <p
                            class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1.5"
                            >
                            <i class="fa-solid fa-layer-group text-xs text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                            <span>{{ slot.stage_name }}</span>
                          </p>
                        }
                      </div>
                      @if (slot.starts_at || slot.ends_at) {
                        <div
                          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-variant/70 dark:bg-dark-surface-variant/70 text-light-primary dark:text-dark-primary font-mono text-mono-md tabular-nums shrink-0 self-start sm:self-center"
                          >
                          <i class="fa-regular fa-clock text-xs" aria-hidden="true"></i>
                          <span>{{ formatLineupTimeRange(slot) }}</span>
                        </div>
                      }
                    </div>
                  }
                </div>
              </section>
            }
            <!-- Artist Profile & Gallery -->
            @if (ev.artists; as artist) {
              @defer (on viewport) {
                <section
                  class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-gutter-md"
                  >
                  <div class="flex items-center gap-3.5">
                    @if (artist.photo_url) {
                      <img
                        [src]="artist.photo_url"
                        [alt]="artist.name"
                        loading="lazy"
                        class="w-14 h-14 rounded-full object-cover border-2 border-light-secondary shrink-0"
                        />
                    }
                    @if (!artist.photo_url) {
                      <div
                        class="w-14 h-14 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center font-headline text-xl font-bold border-2 border-light-secondary shrink-0"
                        >
                        {{ artist.name.charAt(0).toUpperCase() }}
                      </div>
                    }
                    <div>
                      <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Artista</p>
                      <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ artist.name }}</h2>
                    </div>
                  </div>
                  @if (artist.description) {
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty whitespace-pre-line">
                      {{ artist.description }}
                    </p>
                  }
                  @if (artist.gallery_urls && artist.gallery_urls.length > 0) {
                    <div class="grid grid-cols-3 gap-gutter-sm">
                      @for (img of artist.gallery_urls; track img) {
                        <button
                          type="button"
                          (click)="selectedGalleryPhoto.set(img)"
                          class="rounded-md overflow-hidden border border-light-outline-variant/60 dark:border-dark-outline-variant/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary group"
                          >
                          <img
                            [src]="img"
                            [alt]="'Foto de ' + artist.name"
                            loading="lazy"
                            class="w-full h-24 object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                        </button>
                      }
                    </div>
                  }
                </section>
              } @placeholder {
                <tf-skeleton variant="card" />
              }
            }
            <!-- Venue Map & Access Info -->
            @if (ev.venues || ev.address || ev.venue_configurations?.capacity) {
              <section
                class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-5 flex flex-col gap-gutter-md"
                >
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Ubicación y Recinto
                    </h2>
                    @if (resolvedAddress()) {
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-balance">
                        {{ resolvedAddress() }}
                      </p>
                    }
                  </div>
                  @if (ev.venue_configurations?.capacity) {
                    <span
                      class="font-label text-label-sm text-light-primary dark:text-dark-primary font-semibold shrink-0"
                      >
                      Aforo: {{ ev.venue_configurations!.capacity | number }} personas
                    </span>
                  }
                </div>
                <!-- Interactive OpenStreetMap / Leaflet Map -->
                @if (ev.venues?.latitude && ev.venues!.longitude) {
                  @defer (on viewport; prefetch on idle) {
                    <store-venue-map [lat]="ev.venues!.latitude!"
                      [lng]="ev.venues!.longitude!"
                      [venueName]="ev.venues!.name"
                     />
                  } @placeholder {
                    <tf-skeleton height="16rem" rounded="lg" />
                  } @loading (after 100ms; minimum 200ms) {
                    <tf-skeleton height="16rem" rounded="lg" />
                  }
                }
              <!-- Schematic Seating Map (if venue uploaded one) -->
              @if (ev.venues?.map_url) {
                <div class="flex flex-col gap-2">
                  <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Mapa esquemático de zonas
                  </p>
                  <button
                    type="button"
                    (click)="selectedGalleryPhoto.set(ev.venues!.map_url!)"
                    class="rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant text-left group"
                    >
                    <img
                      [src]="ev.venues!.map_url!"
                      [alt]="'Mapa de zonas de ' + (ev.venues!.name || 'recinto')"
                      class="w-full max-h-64 object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                  </button>
                </div>
              }
            </section>
          }
        </div>
        <!-- Right Column: Sticky Ticket Selection & Waitlist -->
        <aside class="lg:col-span-5 lg:sticky lg:top-24">
          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md shadow-sm">
            <!-- Ended Event Notice -->
            @if (isEventEnded()) {
              <div
                class="p-6 text-center rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center gap-3"
                >
                <div class="w-12 h-12 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center text-xl">
                  <i class="fa-solid fa-hourglass-end" aria-hidden="true"></i>
                </div>
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Evento Finalizado
                </h2>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  La venta de boletos para esta presentación ha concluido.
                </p>
                <a
                  routerLink="/search"
                  class="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                  >
                  Ver Próximos Shows
                </a>
              </div>
            }
            <!-- Active Event Ticket Selector -->
            @if (!isEventEnded()) {
              @if (reserveError()) {
                <div class="p-3 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2">
                  <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
                  <span>{{ reserveError() }}</span>
                </div>
              }
              <store-ticket-selector [eventId]="ev.id"
                [eventName]="ev.name"
                [ticketTypes]="ev.ticket_types"
                [isReserving]="isReserving()"
                (checkoutRequested)="onReserve($event)"
               />
              <div class="flex flex-col items-center gap-1 text-center pt-1">
                <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center gap-1.5 flex-wrap">
                  <i class="fa-solid fa-shield-halved text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                  <span>Tarjeta Visa, Mastercard, AMEX o PayPal · Sin crear cuenta</span>
                </p>
                <a
                  routerLink="/privacy"
                  fragment="garantia"
                  class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                  Conoce nuestra Garantía del Comprador
                </a>
              </div>
            }
          </div>
        </aside>
      </div>
    }
    
    </div>
    
    <!-- Sticky Mobile Bottom CTA Bar -->
    @if (!isLoading() && event() && hasAvailableTickets()) {
      <div
        class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant px-4 py-3 shadow-lg"
        >
        <div class="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Boletos disponibles
            </p>
            <p class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums truncate">
              {{ minAvailablePrice() === 0
              ? 'Entrada Libre'
              : 'Desde $' + (minAvailablePrice() | number:'1.2-2') + ' MXN' }}
            </p>
          </div>
          <button
            type="button"
            (click)="scrollToTickets()"
            class="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm"
            >
            <i class="fa-solid fa-ticket text-sm" aria-hidden="true"></i>
            <span>Elegir Boletos</span>
          </button>
        </div>
      </div>
    }
    
    <!-- Gallery / Map Lightbox Modal -->
    @if (selectedGalleryPhoto()) {
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
        <button
          type="button"
          aria-label="Cerrar imagen"
          (click)="selectedGalleryPhoto.set(null)"
          class="fixed inset-0 w-full h-full cursor-default"
        ></button>
        <div class="relative z-10 max-w-4xl w-full flex flex-col items-center">
          <button
            type="button"
            (click)="selectedGalleryPhoto.set(null)"
            aria-label="Cerrar imagen"
            class="self-end mb-2 w-10 h-10 rounded-full bg-light-inverse-on-surface/15 hover:bg-light-inverse-on-surface/25 text-light-inverse-on-surface flex items-center justify-center transition-colors"
            >
            <i class="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
          </button>
          <img
            [src]="selectedGalleryPhoto()!"
            alt="Vista ampliada"
            class="max-h-[82vh] w-auto rounded-lg shadow-2xl object-contain"
            />
        </div>
      </div>
    }
    `,
})
export class EventDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventDetailService = inject(EventDetailService);
  private readonly seoService = inject(SeoService);
  private readonly metaPixel = inject(MetaPixelService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isReserving = signal(false);
  readonly reserveError = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly event = signal<EventDetailPublic | null>(null);
  readonly selectedGalleryPhoto = signal<string | null>(null);

  readonly canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  readonly isEventEnded = computed(() => {
    const ev = this.event();
    if (!ev?.event_date) return false;
    const startMs = new Date(ev.event_date).getTime();
    if (isNaN(startMs)) return false;
    const durationMs = (ev.duration_minutes || 120) * 60 * 1000;
    return Date.now() > startMs + durationMs;
  });

  readonly resolvedAddress = computed(() => {
    const ev = this.event();
    return ev?.address || ev?.venues?.address || '';
  });

  readonly sortedLineup = computed<EventLineupItem[]>(() => {
    const lineup = this.event()?.event_lineup;
    if (!lineup || lineup.length === 0) return [];
    return [...lineup].sort((a, b) => {
      const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      if (a.starts_at && b.starts_at) return a.starts_at.localeCompare(b.starts_at);
      if (a.starts_at) return -1;
      if (b.starts_at) return 1;
      return 0;
    });
  });

  readonly hasAvailableTickets = computed(() => {
    const ev = this.event();
    if (!ev || this.isEventEnded()) return false;
    return (ev.ticket_types || []).some((t) => t.available > 0);
  });

  readonly minAvailablePrice = computed(() => {
    const ev = this.event();
    if (!ev) return 0;
    const availableTiers = (ev.ticket_types || []).filter((t) => t.available > 0);
    if (availableTiers.length === 0) return 0;
    return Math.min(...availableTiers.map((t) => Number(t.price)));
  });

  readonly availabilityBadge = computed(() => {
    const ev = this.event();
    if (!ev) return { label: 'Disponible', icon: 'fa-solid fa-circle-check', variant: 'success' as const };
    if (this.isEventEnded()) {
      return { label: 'Finalizado', icon: 'fa-solid fa-hourglass-end', variant: 'error' as const };
    }
    const tiers = ev.ticket_types || [];
    if (tiers.length === 0) {
      return { label: 'Próximamente', icon: 'fa-solid fa-clock', variant: 'success' as const };
    }
    const totalAvail = tiers.reduce((sum, t) => sum + t.available, 0);
    if (totalAvail <= 0) {
      return { label: 'AGOTADO', icon: 'fa-solid fa-ban', variant: 'error' as const };
    }
    if (totalAvail <= 20) {
      return { label: 'Últimos boletos', icon: 'fa-solid fa-fire', variant: 'success' as const };
    }
    return { label: 'Disponible', icon: 'fa-solid fa-circle-check', variant: 'success' as const };
  });

  async ngOnInit(): Promise<void> {
    const eventId = this.route.snapshot.paramMap.get('id');
    if (!eventId) {
      this.errorMessage.set('No se especificó un identificador de evento válido.');
      this.isLoading.set(false);
      return;
    }
    await this.loadEvent(eventId);
  }

  private async loadEvent(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.eventDetailService.getEvent(id);
      if (!data) {
        this.errorMessage.set('No encontramos este evento o ya no se encuentra publicado.');
        return;
      }

      this.event.set(data);
      this.applySeoAndTracking(data);
    } catch (err) {
      console.error('Error loading event:', err);
      this.errorMessage.set('No pudimos cargar los detalles del evento. Intenta recargar la página.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private applySeoAndTracking(data: EventDetailPublic): void {
    const venueName = data.venues?.name || 'Recinto por confirmar';
    const address = data.address || data.venues?.address || '';
    const artistName = data.artists?.name || 'BoletoCoqueto';
    const description =
      data.description || `Compra boletos oficiales para ${data.name} en ${venueName}.`;
    const canonicalUrl = `https://boletocoqueto.com/events/${data.id}`;

    this.seoService.updateTags({
      title: `${data.name} en ${venueName}`,
      description,
      image: data.flyer_url || undefined,
      type: 'event',
      canonicalUrl,
      keywords: [data.name, artistName, venueName, data.event_types?.name || 'boletos']
        .filter(Boolean)
        .join(', '),
    });

    const schemaEventType = this.resolveSchemaEventType(data.event_types?.name);
    const startDateMs = data.event_date ? new Date(data.event_date).getTime() : NaN;
    const endDateIso = !isNaN(startDateMs)
      ? new Date(startDateMs + (data.duration_minutes || 120) * 60 * 1000).toISOString()
      : undefined;
    const eventStatusUrl =
      data.status === 'cancelled'
        ? 'https://schema.org/EventCancelled'
        : 'https://schema.org/EventScheduled';

    const offers = (data.ticket_types || []).map((t) => ({
      '@type': 'Offer',
      name: t.name,
      price: Number(t.price),
      priceCurrency: 'MXN',
      availability: t.available <= 0 ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      url: canonicalUrl,
      ...(data.created_at ? { validFrom: data.created_at } : {}),
    }));

    const venueExt = data.venues as
      | (typeof data.venues & { city?: string | null; state?: string | null })
      | null;
    const normalizedParts = address
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && !/^(m[eé]xico|mx)$/i.test(part));
    const addressLocality =
      venueExt?.city?.trim() ||
      (normalizedParts.length >= 3
        ? normalizedParts[normalizedParts.length - 2]
        : normalizedParts.length === 2
          ? normalizedParts[1]
          : undefined);
    const addressRegion =
      venueExt?.state?.trim() ||
      (normalizedParts.length >= 3 ? normalizedParts[normalizedParts.length - 1] : undefined);

    const postalAddress: Record<string, unknown> = {
      '@type': 'PostalAddress',
      streetAddress: address,
      ...(addressLocality ? { addressLocality } : {}),
      ...(addressRegion ? { addressRegion } : {}),
      addressCountry: 'MX',
    };

    const locationSchema: Record<string, unknown> = {
      '@type': 'Place',
      name: venueName,
      address: postalAddress,
    };

    if (data.venues?.latitude && data.venues?.longitude) {
      locationSchema['geo'] = {
        '@type': 'GeoCoordinates',
        latitude: data.venues.latitude,
        longitude: data.venues.longitude,
      };
    }

    const performers: Array<Record<string, unknown>> = [];
    const seenPerformers = new Set<string>();
    const addPerformer = (name: string, photoUrl?: string | null): void => {
      const cleanName = name.trim();
      const key = cleanName.toLowerCase();
      if (!cleanName || seenPerformers.has(key)) return;
      seenPerformers.add(key);
      performers.push({
        '@type': 'PerformingGroup',
        name: cleanName,
        ...(photoUrl ? { image: photoUrl } : {}),
      });
    };

    addPerformer(artistName, data.artists?.photo_url);
    for (const slot of data.event_lineup || []) {
      if (slot.artist_name) {
        addPerformer(slot.artist_name);
      }
    }

    const eventJsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': schemaEventType,
      name: data.name,
      description,
      startDate: data.event_date,
      ...(endDateIso ? { endDate: endDateIso } : {}),
      eventStatus: eventStatusUrl,
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      url: canonicalUrl,
      ...(data.flyer_url ? { image: [data.flyer_url] } : {}),
      location: locationSchema,
      organizer: {
        '@type': 'Organization',
        name: artistName,
        url: 'https://boletocoqueto.com',
      },
      performer: performers,
      offers,
    };

    const breadcrumbJsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Inicio',
          item: 'https://boletocoqueto.com/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Cartelera',
          item: 'https://boletocoqueto.com/search',
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: data.name,
          item: canonicalUrl,
        },
      ],
    };

    this.seoService.setJsonLd([eventJsonLd, breadcrumbJsonLd]);

    if (data.artists?.meta_pixel_id) {
      this.metaPixel.load(data.artists.meta_pixel_id);
    }

    const minPrice =
      data.ticket_types && data.ticket_types.length > 0
        ? Math.min(...data.ticket_types.map((t) => Number(t.price)))
        : 0;
    this.metaPixel.track('ViewContent', {
      content_name: data.name,
      content_ids: [data.id],
      content_type: 'product',
      value: minPrice,
      currency: 'MXN',
    });
  }

  private resolveSchemaEventType(eventTypeName?: string | null): string {
    const normalized = (eventTypeName || '').trim().toLowerCase();
    if (/comedia|stand[\s-]?up|comedy/.test(normalized)) {
      return 'ComedyEvent';
    }
    if (/teatro|theater|theatre/.test(normalized)) {
      return 'TheaterEvent';
    }
    if (/festival/.test(normalized)) {
      return 'Festival';
    }
    return 'MusicEvent';
  }

  scrollToTickets(): void {
    if (typeof document !== 'undefined') {
      document.getElementById('ticket-tiers')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }

  formatDateTime(isoDate: string | null | undefined): string {
    if (!isoDate) return 'Fecha por confirmar';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return (
      d.toLocaleDateString('es-MX', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' hrs'
    );
  }

  formatTimeOnly(isoDate: string): string {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return (
      d.toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
      }) + ' hrs'
    );
  }

  formatLineupRole(role: LineupRole): string {
    switch (role) {
      case 'headliner':
        return 'Headliner';
      case 'co-headliner':
        return 'Co-Headliner';
      case 'opener':
        return 'Telonero';
      case 'support':
      default:
        return 'Invitado';
    }
  }

  getLineupRoleBadgeClass(role: LineupRole): string {
    switch (role) {
      case 'headliner':
        return 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary';
      case 'co-headliner':
        return 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container';
      case 'opener':
        return 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant';
      case 'support':
      default:
        return 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container';
    }
  }

  formatLineupTimeRange(slot: EventLineupItem): string {
    const start = slot.starts_at ? slot.starts_at.substring(0, 5) : '';
    const end = slot.ends_at ? slot.ends_at.substring(0, 5) : '';
    if (start && end) return `${start} - ${end} hrs`;
    if (start) return `${start} hrs`;
    if (end) return `Hasta ${end} hrs`;
    return '';
  }

  async shareNative(): Promise<void> {
    const ev = this.event();
    if (!ev || typeof navigator === 'undefined' || !navigator.share) return;
    try {
      await navigator.share({
        title: ev.name,
        text: `¡Mira este evento en BoletoCoqueto! ${ev.name}`,
        url: window.location.href,
      });
    } catch {
      // User cancelled share dialog
    }
  }

  shareWhatsApp(): void {
    const ev = this.event();
    if (!ev || typeof window === 'undefined') return;
    const text = `¡Mira este show en BoletoCoqueto! ${ev.name}: ${window.location.href}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  }

  shareTwitter(): void {
    const ev = this.event();
    if (!ev || typeof window === 'undefined') return;
    const text = `¡No te pierdas ${ev.name} en BoletoCoqueto!`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(window.location.href)}`,
      '_blank'
    );
  }

  shareFacebook(): void {
    if (typeof window === 'undefined') return;
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
      '_blank'
    );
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

  async onReserve(selected: CartTicketItem[]): Promise<void> {
    const ev = this.event();
    if (!ev || selected.length === 0) return;

    this.isReserving.set(true);
    this.reserveError.set(null);

    try {
      const sessionId = this.eventDetailService.getOrCreateSessionId();
      const cartItems = [];
      let earliestLockedUntil: string | null = null;

      for (const item of selected) {
        const result = await this.eventDetailService.reserveTickets(
          item.ticketType.id,
          item.quantity,
          sessionId
        );

        if (!result.success) {
          const availMsg =
            result.available !== undefined ? ` (disponibles: ${result.available})` : '';
          this.reserveError.set(
            `No hay suficiente stock para "${item.ticketType.name}"${availMsg}. Por favor ajusta la cantidad.`
          );
          this.isReserving.set(false);
          return;
        }

        if (result.locked_until) {
          if (
            !earliestLockedUntil ||
            new Date(result.locked_until).getTime() < new Date(earliestLockedUntil).getTime()
          ) {
            earliestLockedUntil = result.locked_until;
          }
        }

        cartItems.push({
          ticketTypeId: item.ticketType.id,
          lockId: result.lock_id ?? '',
          name: item.ticketType.name,
          sku: item.ticketType.sku || 'SKU',
          price: Number(item.ticketType.price),
          quantity: item.quantity,
        });
      }

      const cartData = {
        eventId: ev.id,
        eventName: ev.name,
        eventDate: ev.event_date,
        venueName: ev.venues?.name || 'Recinto por confirmar',
        flyerUrl: ev.flyer_url ?? null,
        artistMetaPixelId: ev.artists?.meta_pixel_id ?? null,
        lockedUntil: earliestLockedUntil,
        sessionId,
        items: cartItems,
        createdAt: Date.now(),
      };

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('tf_cart', JSON.stringify(cartData));
      }

      const total = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const numItems = cartItems.reduce((sum, i) => sum + i.quantity, 0);
      const pixelPayload = {
        content_name: ev.name,
        content_ids: [ev.id],
        content_type: 'product',
        num_items: numItems,
        value: total,
        currency: 'MXN',
      };
      this.metaPixel.track('AddToCart', pixelPayload);
      this.metaPixel.track('InitiateCheckout', pixelPayload);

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
