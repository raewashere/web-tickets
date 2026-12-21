import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { VenuesService } from '../venues.service';
import { EventsService } from '../../events/events.service';
import { EventStaffService } from '../../events/event-staff/event-staff.service';
import { ArtistsService } from '../../artists/artists.service';
import { AuthService } from '@ticketflow/data-access';
import type {
  VenueWithConfigurations,
  EventWithRelations,
} from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

interface DisplayVenueCard {
  id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  coordsLabel: string | null;
  mapUrl: string | null;
  verified: boolean;
  configs: Array<{ label: string }>;
}

interface DisplayStaffRow {
  id: string;
  type: 'staff' | 'invite';
  name: string;
  emailOrSubtitle: string;
  eventName: string;
  status: 'active' | 'pending';
}

@Component({
  selector: 'app-venue-list',
  standalone: true,
  imports: [RouterModule, FormsModule, SpinnerComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
    
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Recintos y Staff
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Configura sedes georreferenciadas, aforos e invita porteros para el escaneo QR en puerta.
          </p>
        </div>
    
        <a
          routerLink="/venues/new"
          class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity self-start sm:self-auto"
          >
          <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
          <span>Nuevo Recinto</span>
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
          <button type="button" (click)="loadAll()" class="text-xs font-bold underline shrink-0">
            Reintentar
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando recintos y personal...
          </p>
        </div>
      }
    
      @if (!isLoading()) {
        <!-- Venues Grid -->
        <section aria-label="Recintos configurados" class="flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Recintos y Configuraciones de Aforo ({{ filteredVenues().length }})
            </h2>
            <div class="relative w-full sm:w-72">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
                <i class="fa-solid fa-magnifying-glass"></i>
              </span>
              <input
                type="search"
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)"
                name="venueSearch"
                placeholder="Buscar recinto o dirección..."
                aria-label="Buscar recinto"
                class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
            </div>
          </div>
          @if (filteredVenues().length === 0) {
            <div
              class="py-12 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-3"
              >
              <i class="fa-solid fa-location-dot text-3xl text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {{ venues().length === 0
                ? 'Aún no hay recintos registrados.'
                : 'Ningún recinto coincide con tu búsqueda.' }}
              </p>
              @if (venues().length === 0) {
                <a
                  routerLink="/venues/new"
                  class="px-4 py-2 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm font-bold"
                  >
                  Registrar Primer Recinto
                </a>
              }
            </div>
          }
          @if (filteredVenues().length > 0) {
            <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
              @for (v of filteredVenues(); track v) {
                <article
                  class="h-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                  <div>
                    <!-- Map Image or Placeholder -->
                    <div
                      class="relative h-40 overflow-hidden"
                      [ngClass]="!v.mapUrl ? 'bg-light-inverse-surface flex items-center justify-center' : ''"
                      >
                      @if (v.mapUrl) {
                        <img
                          [src]="v.mapUrl"
                          [alt]="'Mapa de ' + v.name"
                          loading="lazy"
                          decoding="async"
                          class="w-full h-full object-cover"
                          />
                      }
                      @if (!v.mapUrl) {
                        <i
                          class="fa-solid fa-map-location-dot text-4xl text-light-tertiary/80"
                          aria-hidden="true"
                        ></i>
                      }
                      <!-- Verified / In Review Badge -->
                      @if (v.verified) {
                        <span
                          class="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm"
                          >
                          <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                          <span>Verificado</span>
                        </span>
                      }
                      @if (!v.verified) {
                        <span
                          class="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm"
                          >
                          <span>En revisión</span>
                        </span>
                      }
                    </div>
                    <!-- Card Body -->
                    <div class="p-5 flex flex-col gap-gutter-sm">
                      <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        {{ v.name }}
                      </h3>
                      @if (v.address) {
                        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <i class="fa-solid fa-location-dot mr-1.5" aria-hidden="true"></i>{{ v.address }}
                        </p>
                      }
                      @if (v.coordsLabel && v.lat !== null && v.lng !== null) {
                        <a
                          [href]="'https://www.google.com/maps/search/?api=1&query=' + v.lat + ',' + v.lng"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="font-mono text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline tabular-nums inline-flex items-center gap-1 self-start"
                          >
                          <span>{{ v.coordsLabel }}</span>
                          <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                        </a>
                      }
                      @if (v.configs.length > 0) {
                        <div class="flex flex-wrap gap-2 pt-1">
                          @for (cfg of v.configs; track cfg) {
                            <span
                              class="px-2.5 py-1 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                              >
                              {{ cfg.label }}
                            </span>
                          }
                        </div>
                      }
                      @if (v.configs.length === 0) {
                        <p class="text-xs italic text-light-on-surface-variant dark:text-dark-on-surface-variant pt-1">
                          Sin configuraciones de aforo definidas aún.
                        </p>
                      }
                    </div>
                  </div>
                  <footer class="px-5 pb-4 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-end gap-2">
                    <a
                      [routerLink]="['/venues', v.id]"
                      class="px-3.5 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm font-semibold hover:bg-light-primary-container/50 transition-colors"
                      >
                      Ver / Aforos
                    </a>
                    <a
                      [routerLink]="['/venues', v.id, 'edit']"
                      class="px-3.5 py-2 rounded-md bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-semibold hover:opacity-90 transition-opacity"
                      >
                      Editar Sede
                    </a>
                  </footer>
                </article>
              }
            </div>
          }
        </section>
        <!-- Staff / Doormen Management -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-lg">
          <div>
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Gestión de Staff (Porteros)
            </h2>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Invita personal por correo electrónico para habilitarles el escáner QR en eventos específicos.
            </p>
          </div>
          <!-- Notice if no events yet -->
          @if (artistEvents().length === 0) {
            <div
              class="p-4 rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
              <span>Crea al menos un evento para poder invitar y asignar porteros.</span>
              <a routerLink="/events/new" class="font-label font-bold text-light-primary dark:text-dark-primary hover:underline shrink-0">
                Crear Evento
              </a>
            </div>
          }
          <!-- Invite Form (only when real events exist) -->
          @if (artistEvents().length > 0) {
            <form
              id="invite-form"
              (submit)="onInviteSubmit($event)"
              class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
              >
              <label class="md:col-span-5 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Correo del portero</span>
                <input
                  id="staff-email"
                  name="staffEmail"
                  type="email"
                  required
                  [(ngModel)]="inviteEmail"
                  placeholder="portero@correo.mx"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <label class="md:col-span-4 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Evento asignado</span>
                <select
                  id="staff-event"
                  name="staffEvent"
                  [(ngModel)]="selectedEventId"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  >
                  @for (ev of artistEvents(); track ev) {
                    <option [value]="ev.id">
                      {{ ev.name }}
                    </option>
                  }
                </select>
              </label>
              <div class="md:col-span-3">
                <button
                  type="submit"
                  [disabled]="isInviting() || !inviteEmail.trim() || !selectedEventId"
                  class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                  @if (isInviting()) {
                    <tf-spinner size="sm" color="white" />
                  }
                  @if (!isInviting()) {
                    <i class="fa-solid fa-user-plus text-sm" aria-hidden="true"></i>
                  }
                  <span>Invitar</span>
                </button>
              </div>
            </form>
          }
          <!-- Empty Staff State -->
          @if (artistEvents().length > 0 && realStaffRows().length === 0) {
            <div
              class="py-8 px-4 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
              Aún no has asignado ni invitado porteros a tus eventos.
            </div>
          }
          <!-- Staff List -->
          @if (realStaffRows().length > 0) {
            <div id="staff-list" class="flex flex-col gap-gutter-sm">
              @for (row of realStaffRows(); track row) {
                <div
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                  <div class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {{ row.name }}
                      </span>
                      @if (row.status === 'active') {
                        <span
                          class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                          >
                          <span>Activo</span>
                        </span>
                      }
                      @if (row.status === 'pending') {
                        <span
                          class="inline-flex items-center bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant px-2.5 py-0.5 rounded-full font-label text-label-sm"
                          >
                          <span>Pendiente</span>
                        </span>
                      }
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ row.emailOrSubtitle }} · {{ row.eventName }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="onRemoveStaffRow(row)"
                    class="self-start sm:self-center px-3.5 py-1.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
                    >
                    <span>{{ row.status === 'active' ? 'Revocar' : 'Cancelar' }}</span>
                  </button>
                </div>
              }
            </div>
          }
        </section>
      }
    
    </div>
    `,
})
export class VenueListComponent implements OnInit {
  private readonly venuesService = inject(VenuesService);
  private readonly eventsService = inject(EventsService);
  private readonly staffService = inject(EventStaffService);
  private readonly artistsService = inject(ArtistsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isInviting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly searchQuery = signal('');
  readonly venues = signal<VenueWithConfigurations[]>([]);
  readonly artistEvents = signal<EventWithRelations[]>([]);
  readonly realStaffRows = signal<DisplayStaffRow[]>([]);

  inviteEmail = '';
  selectedEventId = '';

  readonly displayVenues = computed<DisplayVenueCard[]>(() => {
    return this.venues().map((v): DisplayVenueCard => {
      const hasCoords =
        v.latitude !== null &&
        v.latitude !== undefined &&
        v.longitude !== null &&
        v.longitude !== undefined;
      const configs = (v.venue_configurations || []).map((c) => ({
        label: c.capacity ? `${c.name} · ${c.capacity}` : c.name,
      }));

      return {
        id: v.id,
        name: v.name,
        address: v.address || null,
        lat: hasCoords ? Number(v.latitude) : null,
        lng: hasCoords ? Number(v.longitude) : null,
        coordsLabel: hasCoords
          ? `${Number(v.latitude).toFixed(4)}, ${Number(v.longitude).toFixed(4)}`
          : null,
        mapUrl: v.map_url || null,
        verified: Boolean(v.verified),
        configs,
      };
    });
  });

  readonly filteredVenues = computed<DisplayVenueCard[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.displayVenues();
    return this.displayVenues().filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.address && v.address.toLowerCase().includes(q))
    );
  });

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.auth.user();
      let artistId: string | undefined;
      if (user) {
        const profile = await this.artistsService.getMyArtistProfile(user.id);
        artistId = profile?.id;
      }

      const [venuesData, eventsData] = await Promise.all([
        this.venuesService.getVenues(),
        artistId || this.auth.isAdmin()
          ? this.eventsService.getMyEvents(artistId)
          : Promise.resolve([]),
      ]);

      this.venues.set(venuesData);
      this.artistEvents.set(eventsData);

      if (eventsData.length > 0 && !this.selectedEventId) {
        this.selectedEventId = eventsData[0].id;
      }

      await this.loadStaffAcrossEvents(eventsData);
    } catch (err: unknown) {
      console.error('Error loading venues/staff:', err);
      const msg = err instanceof Error ? err.message : 'No se pudieron cargar los recintos y el personal.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  private async loadStaffAcrossEvents(events: EventWithRelations[]): Promise<void> {
    if (!events.length) {
      this.realStaffRows.set([]);
      return;
    }

    const rows: DisplayStaffRow[] = [];
    await Promise.all(
      events.map(async (ev) => {
        try {
          const [staffMembers, invitations] = await Promise.all([
            this.staffService.getEventStaff(ev.id).catch(() => []),
            this.staffService.getEventInvitations(ev.id).catch(() => []),
          ]);

          for (const m of staffMembers) {
            if (m.status === 'accepted') {
              rows.push({
                id: m.id,
                type: 'staff',
                name: m.profiles?.display_name || 'Portero Asignado',
                emailOrSubtitle: `ID ${m.user_id.substring(0, 8)}`,
                eventName: ev.name,
                status: 'active',
              });
            }
          }

          for (const inv of invitations) {
            if (inv.status === 'pending') {
              rows.push({
                id: inv.id,
                type: 'invite',
                name: inv.email.split('@')[0],
                emailOrSubtitle: inv.email,
                eventName: ev.name,
                status: 'pending',
              });
            }
          }
        } catch {
          // ignore individual event errors
        }
      })
    );

    this.realStaffRows.set(rows);
  }

  async onInviteSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const email = (this.inviteEmail || '').trim().toLowerCase();
    if (!email || !this.selectedEventId) return;

    this.isInviting.set(true);
    try {
      const userId = this.auth.user()?.id;
      await this.staffService.inviteStaff(this.selectedEventId, email, userId);
      this.inviteEmail = '';
      this.toast.success('Invitación enviada', `Se envió acceso de portero a ${email}.`);
      await this.loadStaffAcrossEvents(this.artistEvents());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar la invitación.';
      this.toast.error('Error al invitar', msg);
    } finally {
      this.isInviting.set(false);
    }
  }

  async onRemoveStaffRow(row: DisplayStaffRow): Promise<void> {
    try {
      if (row.type === 'staff') {
        await this.staffService.revokeStaff(row.id);
        this.toast.success('Acceso revocado', `Se revocó el permiso de ${row.name}.`);
      } else {
        await this.staffService.revokeInvitation(row.id);
        this.toast.success('Invitación cancelada', `Se canceló la invitación de ${row.emailOrSubtitle}.`);
      }
      await this.loadStaffAcrossEvents(this.artistEvents());
    } catch {
      this.toast.error('Error', 'No se pudo actualizar el registro de staff.');
    }
  }
}
