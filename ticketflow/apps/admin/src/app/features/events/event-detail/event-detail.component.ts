import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { EventsService, EventDetailWithAll } from '../events.service';
import { AuthService } from '@ticketflow/data-access';
import type { EventStatus } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';
import { EventStaffComponent } from '../event-staff/event-staff.component';
import { EventWaitlistComponent } from '../event-waitlist/event-waitlist.component';

@Component({
  selector: 'app-event-detail',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    EventStaffComponent,
    EventWaitlistComponent,
    DatePipe,
    DecimalPipe,
    NgClass
],
  template: `
    <div class="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
      <!-- Breadcrumbs & Status Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <nav class="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
            <a routerLink="/events" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors flex items-center gap-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
              Eventos
            </a>
            <span>/</span>
            <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">{{ event()?.name || 'Cargando...' }}</span>
          </nav>
    
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {{ event()?.name }}
            </h1>
    
            <span
              class="inline-flex items-center px-3 py-0.5 rounded-full font-label text-label-sm"
              [class.bg-light-tertiary-container]="event()?.status === 'published'" [class.text-light-on-tertiary-container]="event()?.status === 'published'" [class.bg-light-primary-container]="event()?.status === 'completed'" [class.text-light-on-primary-container]="event()?.status === 'completed'" [class.dark:bg-dark-primary-container]="event()?.status === 'completed'" [class.dark:text-dark-on-primary-container]="event()?.status === 'completed'" [class.bg-light-error-container]="event()?.status === 'cancelled'" [class.text-light-on-error-container]="event()?.status === 'cancelled'" [class.dark:bg-dark-error-container]="event()?.status === 'cancelled'" [class.dark:text-dark-on-error-container]="event()?.status === 'cancelled'" [class.bg-light-surface-variant]="!event()?.status || event()?.status === 'draft'" [class.text-light-on-surface-variant]="!event()?.status || event()?.status === 'draft'" [class.dark:bg-dark-surface-variant]="!event()?.status || event()?.status === 'draft'" [class.dark:text-dark-on-surface-variant]="!event()?.status || event()?.status === 'draft'"
              >
              {{ getStatusLabel(event()?.status) }}
            </span>
    
            @if (event()?.event_types) {
              <span
                class="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm"
                >
                {{ event()!.event_types!.name }}
              </span>
            }
          </div>
        </div>
    
        <!-- Header Actions -->
        @if (event()) {
          <div class="flex flex-wrap items-center gap-2.5">
            <!-- Publish Action -->
            @if (event()!.status === 'draft') {
              <button
                type="button"
                (click)="onPublish()"
                [disabled]="isActionLoading()"
                class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                <i class="fa-solid fa-rocket text-xs" aria-hidden="true"></i>
                <span>Publicar Evento</span>
              </button>
            }
            <!-- Cancel Action -->
            @if (event()!.status === 'published') {
              <button
                type="button"
                (click)="onCancelEvent()"
                [disabled]="isActionLoading()"
                class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                <i class="fa-solid fa-triangle-exclamation text-xs" aria-hidden="true"></i>
                <span>Cancelar Evento</span>
              </button>
            }
            <!-- Edit Action -->
            <a
              [routerLink]="['/events', event()!.id, 'edit']"
              class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
              >
              <i class="fa-solid fa-pen-to-square text-xs" aria-hidden="true"></i>
              <span>Editar</span>
            </a>
            <!-- Delete Action (Only for drafts) -->
            @if (event()!.status === 'draft') {
              <button
                type="button"
                (click)="onDelete()"
                [disabled]="isActionLoading()"
                class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                <span>Eliminar</span>
              </button>
            }
          </div>
        }
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando detalles del espectáculo...</p>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-3"
          >
          <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Main Event Content -->
      @if (!isLoading() && event()) {
        <div class="flex flex-col gap-gutter-xl">
          <!-- Banner & Quick Info Hero -->
          <section class="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container overflow-hidden grid grid-cols-1 md:grid-cols-3">
            <!-- Flyer Image -->
            <div
              class="md:col-span-1 flex items-center justify-center min-h-[220px] max-h-[360px] overflow-hidden"
              [ngClass]="!event()!.flyer_url ? 'bg-light-inverse-surface' : 'bg-light-surface-variant dark:bg-dark-surface-variant'"
              >
              @if (event()!.flyer_url) {
                <img
                  [src]="event()!.flyer_url"
                  [alt]="event()!.name"
                  class="w-full h-full object-cover object-center"
                  />
              }
              @if (!event()!.flyer_url) {
                <div class="p-8 text-center text-light-inverse-on-surface/75">
                  <span class="text-4xl block mb-2 text-light-tertiary/80">
                    <i class="fa-solid fa-image" aria-hidden="true"></i>
                  </span>
                  <span class="font-label text-label-sm">Sin afiche promocional</span>
                </div>
              }
            </div>
            <!-- Quick Specs Info -->
            <div class="md:col-span-2 p-6 sm:p-8 flex flex-col justify-between gap-gutter-md">
              <div class="flex flex-col gap-gutter-md">
                <!-- Dates & Time -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                    <span class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant block">Fecha del Evento</span>
                    <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface mt-1 block">
                      {{ event()!.event_date | date:'fullDate' }}
                    </span>
                    <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      Hora: {{ event()!.event_date | date:'HH:mm' }} hrs
                      @if (event()!.duration_minutes) {
                        <span> · Duración: {{ event()!.duration_minutes }} min</span>
                      }
                    </span>
                  </div>
                  <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                    <span class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant block">Apertura de Puertas</span>
                    <span class="font-mono text-title-lg font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1 block">
                      {{ event()!.doors_open ? (event()!.doors_open | date:'HH:mm') + ' hrs' : 'Por confirmar' }}
                    </span>
                    <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ event()!.doors_open ? (event()!.doors_open | date:'mediumDate') : 'Mismo día' }}
                    </span>
                  </div>
                </div>
                <!-- Venue Details -->
                <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="space-y-1">
                    <span class="font-label text-label-sm uppercase tracking-wider text-light-primary dark:text-dark-primary block">Recinto & Aforo</span>
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ event()!.venues?.name || 'Recinto no asignado' }}</span>
                      @if (event()!.venues?.verified) {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-label text-label-sm"
                          >
                          <i class="fa-solid fa-check text-[10px]" aria-hidden="true"></i> Verificada
                        </span>
                      }
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Configuración: <strong class="text-light-on-surface dark:text-dark-on-surface">{{ event()!.venue_configurations?.name || 'Estándar' }}</strong>
                      @if (event()!.venue_configurations?.capacity) {
                        <span class="font-mono tabular-nums">
                          · Aforo: {{ event()!.venue_configurations!.capacity | number }} personas
                        </span>
                      }
                    </p>
                    @if (event()!.address) {
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-start gap-1.5 pt-0.5">
                        <i class="fa-solid fa-map-pin text-light-primary dark:text-dark-primary mt-0.5 text-xs" aria-hidden="true"></i>
                        <span><strong class="text-light-on-surface dark:text-dark-on-surface">Dirección:</strong> {{ event()!.address }}</span>
                      </p>
                    }
                  </div>
                  <div>
                    <a
                      [href]="getGoogleMapsLink()"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                      >
                      <i class="fa-solid fa-map-location-dot text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                      <span>Google Maps</span>
                      <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                    </a>
                  </div>
                </div>
                <!-- Description -->
                @if (event()!.description) {
                  <div class="pt-1">
                    <h4 class="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">Sinopsis / Descripción:</h4>
                    <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface whitespace-pre-line leading-relaxed">
                      {{ event()!.description }}
                    </p>
                  </div>
                }
              </div>
            </div>
          </section>
          <!-- Two Columns: Ticket Types & Coupons -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <!-- Ticket Types Section -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <div>
                  <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Tipos de Boletos</h3>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Precios, stock y distribución de localidades.</p>
                </div>
                <a
                  [routerLink]="['/events', event()!.id, 'tickets']"
                  class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                  >
                  <i class="fa-solid fa-gear" aria-hidden="true"></i>
                  <span>Gestionar Boletos</span>
                </a>
              </div>
              <!-- List of tickets -->
              @if (event()!.ticket_types && event()!.ticket_types!.length > 0) {
                <div class="flex flex-col gap-gutter-sm">
                  @for (t of event()!.ticket_types; track t) {
                    <div
                      class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-between gap-3"
                      >
                      <div>
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ t.name }}</span>
                          <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">#{{ t.sku }}</span>
                        </div>
                        <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          Stock: {{ t.stock }} · Vendidos: {{ t.sold }}
                        </span>
                      </div>
                      <div class="text-right font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                        \${{ t.price | number:'1.2-2' }}
                      </div>
                    </div>
                  }
                </div>
              }
              <!-- Empty tickets preview -->
              @if (!event()!.ticket_types || event()!.ticket_types!.length === 0) {
                <div class="py-8 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span class="text-3xl block mb-2 opacity-40">
                    <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                  </span>
                  <p class="font-body text-body-sm">Aún no se han configurado tipos de boletos para este show.</p>
                  <a
                    [routerLink]="['/events', event()!.id, 'tickets']"
                    class="inline-flex items-center justify-center gap-1.5 mt-3 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                    >
                    <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                    <span>Crear Primer Boleto</span>
                  </a>
                </div>
              }
            </section>
            <!-- Coupons & Courtesy Section -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <div>
                  <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Cupones & Cortesías</h3>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Descuentos promocionales y pases de prensa.</p>
                </div>
                <a
                  [routerLink]="['/events', event()!.id, 'coupons']"
                  class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/30 transition-colors"
                  >
                  <i class="fa-solid fa-tag" aria-hidden="true"></i>
                  <span>Gestionar Cupones</span>
                </a>
              </div>
              <!-- List of coupons -->
              @if (event()!.coupons && event()!.coupons!.length > 0) {
                <div class="flex flex-col gap-gutter-sm">
                  @for (c of event()!.coupons; track c) {
                    <div
                      class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-between gap-3"
                      >
                      <div>
                        <span class="font-mono text-mono-md font-bold text-light-on-tertiary-container uppercase tracking-wider bg-light-tertiary-container px-2.5 py-0.5 rounded-md">
                          {{ c.code }}
                        </span>
                        <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1.5">
                          Tipo: {{ c.type }} · <span class="font-mono tabular-nums">Usos: {{ c.uses_count }}/{{ c.max_uses || '∞' }}</span>
                        </p>
                      </div>
                      <div class="text-right font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                        {{ c.type === 'bogo' ? '2x1' : c.value ? c.value + (c.type === 'percentage' ? '%' : ' MXN') : 'Cortesía' }}
                      </div>
                    </div>
                  }
                </div>
              }
              <!-- Empty coupons preview -->
              @if (!event()!.coupons || event()!.coupons!.length === 0) {
                <div class="py-8 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span class="text-3xl block mb-2 opacity-40">
                    <i class="fa-solid fa-tag" aria-hidden="true"></i>
                  </span>
                  <p class="font-body text-body-sm">No hay cupones de descuento activos para este show.</p>
                  <a
                    [routerLink]="['/events', event()!.id, 'coupons']"
                    class="inline-flex items-center justify-center gap-1.5 mt-3 px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors"
                    >
                    <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                    <span>Crear Primer Cupón</span>
                  </a>
                </div>
              }
            </section>
            <!-- Event Staff & Doorman Admission Control Section -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6">
              <app-event-staff [eventId]="event()!.id" />
            </section>
            <!-- Event Waitlist Section -->
            <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6">
              <app-event-waitlist [eventId]="event()!.id" />
            </section>
          </div>
        </div>
      }
    </div>
    `,
})
export class EventDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventsService = inject(EventsService);
  private readonly authService = inject(AuthService);

  readonly isLoading = signal(true);
  readonly isActionLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly event = signal<EventDetailWithAll | null>(null);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      await this.loadEvent(id);
    }
  }

  async loadEvent(id: string): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.eventsService.getEvent(id);
      if (!data) {
        this.errorMessage.set('No se encontró el evento solicitado.');
        return;
      }
      this.event.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar los datos del evento';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  getGoogleMapsLink(): string {
    const ev = this.event();
    if (!ev) return 'https://www.google.com/maps';
    if (ev.latitude && ev.longitude) {
      return `https://www.google.com/maps?q=${ev.latitude},${ev.longitude}`;
    }
    if (ev.venues?.latitude && ev.venues?.longitude) {
      return `https://www.google.com/maps?q=${ev.venues.latitude},${ev.venues.longitude}`;
    }
    if (ev.address) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.address)}`;
    }
    if (ev.venues?.name) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.venues.name)}`;
    }
    return 'https://www.google.com/maps';
  }

  getStatusLabel(status?: EventStatus): string {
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
        return 'Desconocido';
    }
  }

  getStatusBadgeVariant(status?: EventStatus): 'default' | 'primary' | 'accent' | 'danger' {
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

  async onPublish(): Promise<void> {
    const ev = this.event();
    if (!ev) return;

    if (!confirm(`¿Deseas publicar el evento "${ev.name}" para que esté disponible en venta?`)) {
      return;
    }

    this.isActionLoading.set(true);
    try {
      const userId = this.authService.user()?.id;
      await this.eventsService.publishEvent(ev.id, userId);
      await this.loadEvent(ev.id);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al publicar evento');
    } finally {
      this.isActionLoading.set(false);
    }
  }

  async onCancelEvent(): Promise<void> {
    const ev = this.event();
    if (!ev) return;

    if (!confirm(`¿Estás seguro de cancelar el evento "${ev.name}"? Esta acción notificará a los compradores.`)) {
      return;
    }

    this.isActionLoading.set(true);
    try {
      const userId = this.authService.user()?.id;
      await this.eventsService.cancelEvent(ev.id, userId);
      await this.loadEvent(ev.id);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al cancelar evento');
    } finally {
      this.isActionLoading.set(false);
    }
  }

  async onDelete(): Promise<void> {
    const ev = this.event();
    if (!ev) return;

    if (!confirm(`¿Estás seguro de eliminar el borrador "${ev.name}"?`)) {
      return;
    }

    this.isActionLoading.set(true);
    try {
      await this.eventsService.deleteEvent(ev.id);
      this.router.navigate(['/events']);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al eliminar el borrador');
    } finally {
      this.isActionLoading.set(false);
    }
  }
}
