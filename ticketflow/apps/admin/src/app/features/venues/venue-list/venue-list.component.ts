import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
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
  address: string;
  coordsLabel: string;
  mapUrl: string | null;
  verified: boolean;
  configs: Array<{ label: string }>;
  isSample?: boolean;
}

interface DisplayStaffRow {
  id: string;
  type: 'staff' | 'invite' | 'sample';
  name: string;
  emailOrSubtitle: string;
  eventName: string;
  status: 'active' | 'pending';
}

const SAMPLE_VENUES: DisplayVenueCard[] = [
  {
    id: 'sample-venue-1',
    name: 'Foro Indie Rocks!',
    address: 'Zacatecas 39, Roma Norte, CDMX',
    coordsLabel: '19.4195, -99.1628',
    mapUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrDgUiWDrVcDMdaZPUeZbct3hZBXIsOQuSVBvt-Q5wSKbu4p17KNP4LnCgl3Vw7no5o8uQ7OzRpB2wPUgZn-iPUWeVMHQPvwACAGQO1zL4PqD36wI6WvlWVB7taR2jBexwDA086u6MNbTh1HqUaU7Dqsz1EpCHLVDipvUlnqhrruumZpuThiCrdIzHiGwns6FJHy-Lj0Dm27HfXBxwD8hJPk_FeMuKStdfCzPYCbLPG1msTXelLFEAqt',
    verified: true,
    configs: [{ label: 'Pie · 650' }, { label: 'Sillas · 320' }],
    isSample: true,
  },
  {
    id: 'sample-venue-2',
    name: 'Bajo Circuito',
    address: 'Circuito Interior, Condesa, CDMX',
    coordsLabel: '19.4132, -99.1764',
    mapUrl: null,
    verified: false,
    configs: [{ label: 'Foro Íntimo · 120' }],
    isSample: true,
  },
];

const SAMPLE_STAFF: DisplayStaffRow[] = [
  {
    id: 'sample-staff-1',
    type: 'sample',
    name: 'Carlos Ramírez',
    emailOrSubtitle: 'carlos.puerta@boletocoqueto.com',
    eventName: 'Los Blenders — Gira Nocturna',
    status: 'active',
  },
  {
    id: 'sample-staff-2',
    type: 'sample',
    name: 'Mariana López',
    emailOrSubtitle: 'mariana.staff@boletocoqueto.com',
    eventName: 'Los Blenders — Gira Nocturna',
    status: 'pending',
  },
];

@Component({
  selector: 'app-venue-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, SpinnerComponent],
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
          class="hidden lg:inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
        >
          <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
          <span>Nuevo Recinto</span>
        </a>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-20 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Cargando recintos y personal...
        </p>
      </div>

      <ng-container *ngIf="!isLoading()">
        <!-- Venues Grid -->
        <section aria-label="Recintos configurados" class="flex flex-col gap-gutter-md">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Recintos y Configuraciones de Aforo
          </h2>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
            <article
              *ngFor="let v of displayVenues()"
              class="h-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <!-- Map Image or Placeholder -->
                <div
                  class="relative h-40 overflow-hidden"
                  [ngClass]="!v.mapUrl ? 'bg-light-inverse-surface flex items-center justify-center' : ''"
                >
                  <img
                    *ngIf="v.mapUrl"
                    [src]="v.mapUrl"
                    [alt]="'Mapa de ' + v.name"
                    class="w-full h-full object-cover"
                  />
                  <i
                    *ngIf="!v.mapUrl"
                    class="fa-solid fa-map-location-dot text-4xl text-light-tertiary/80"
                    aria-hidden="true"
                  ></i>

                  <!-- Verified / In Review Badge -->
                  <span
                    *ngIf="v.verified"
                    class="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm"
                  >
                    <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                    <span>Verificado</span>
                  </span>

                  <span
                    *ngIf="!v.verified"
                    class="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-3 py-1 rounded-full font-label text-label-sm shadow-sm"
                  >
                    <span>En revisión</span>
                  </span>
                </div>

                <!-- Card Body -->
                <div class="p-5 flex flex-col gap-gutter-sm">
                  <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    {{ v.name }}
                  </h3>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <i class="fa-solid fa-location-dot mr-1.5" aria-hidden="true"></i>{{ v.address }}
                  </p>
                  <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                    {{ v.coordsLabel }}
                  </span>

                  <div class="flex flex-wrap gap-2 pt-1">
                    <span
                      *ngFor="let cfg of v.configs"
                      class="px-2.5 py-1 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                    >
                      <span>{{ cfg.label }}</span>
                    </span>
                  </div>
                </div>
              </div>

              <footer class="px-5 pb-4 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-end">
                <a
                  *ngIf="!v.isSample"
                  [routerLink]="v.verified ? ['/venues', v.id] : ['/venues', v.id, 'edit']"
                  class="px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors"
                >
                  <span>{{ v.verified ? 'Editar Aforos' : 'Editar Sede' }}</span>
                </a>
                <a
                  *ngIf="v.isSample"
                  routerLink="/venues/new"
                  class="px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors"
                >
                  <span>{{ v.verified ? 'Editar Aforos' : 'Editar Sede' }}</span>
                </a>
              </footer>
            </article>
          </div>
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

          <!-- Invite Form -->
          <form id="invite-form" (submit)="onInviteSubmit($event)" class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
            <label class="md:col-span-5 flex flex-col gap-1">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Correo del portero</span>
              <input
                id="staff-email"
                name="staffEmail"
                type="email"
                [(ngModel)]="inviteEmail"
                placeholder="portero@correo.mx"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>

            <label class="md:col-span-4 flex flex-col gap-1">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Evento asignado</span>
              <select
                *ngIf="artistEvents().length > 0"
                id="staff-event"
                name="staffEvent"
                [(ngModel)]="selectedEventId"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option *ngFor="let ev of artistEvents()" [value]="ev.id">
                  {{ ev.name }}
                </option>
              </select>
              <select
                *ngIf="artistEvents().length === 0"
                id="staff-event"
                name="staffEventFallback"
                [(ngModel)]="sampleEventName"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option value="Los Blenders — Gira Nocturna">Los Blenders — Gira Nocturna</option>
                <option value="Noche Acústica Roma">Noche Acústica Roma</option>
              </select>
            </label>

            <div class="md:col-span-3">
              <button
                type="submit"
                [disabled]="isInviting()"
                class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-colors disabled:opacity-60"
              >
                <tf-spinner *ngIf="isInviting()" size="sm" color="white"></tf-spinner>
                <i *ngIf="!isInviting()" class="fa-solid fa-user-plus text-sm" aria-hidden="true"></i>
                <span>Invitar</span>
              </button>
            </div>
          </form>

          <!-- Staff List -->
          <div id="staff-list" class="flex flex-col gap-gutter-sm">
            <div
              *ngFor="let row of displayStaff()"
              class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {{ row.name }}
                  </span>
                  <span
                    *ngIf="row.status === 'active'"
                    class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                  >
                    <span>Activo</span>
                  </span>
                  <span
                    *ngIf="row.status === 'pending'"
                    class="inline-flex items-center bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant px-2.5 py-0.5 rounded-full font-label text-label-sm"
                  >
                    <span>Pendiente</span>
                  </span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ row.emailOrSubtitle }} · {{ row.eventName }}
                </p>
              </div>

              <button
                type="button"
                (click)="onRemoveStaffRow(row)"
                class="self-start sm:self-center px-3.5 py-1.5 rounded-md bg-light-error-container text-light-on-error-container font-label text-label-sm hover:opacity-90 transition-colors"
              >
                <span>{{ row.status === 'active' ? 'Revocar' : 'Cancelar' }}</span>
              </button>
            </div>
          </div>
        </section>
      </ng-container>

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
  readonly venues = signal<VenueWithConfigurations[]>([]);
  readonly artistEvents = signal<EventWithRelations[]>([]);
  readonly realStaffRows = signal<DisplayStaffRow[]>([]);
  readonly localSampleStaff = signal<DisplayStaffRow[]>([...SAMPLE_STAFF]);

  inviteEmail = '';
  selectedEventId = '';
  sampleEventName = 'Los Blenders — Gira Nocturna';

  readonly displayVenues = computed<DisplayVenueCard[]>(() => {
    const list = this.venues();
    if (list.length > 0) {
      return list.map((v): DisplayVenueCard => {
        const lat = v.latitude !== null && v.latitude !== undefined ? Number(v.latitude).toFixed(4) : '19.4195';
        const lng = v.longitude !== null && v.longitude !== undefined ? Number(v.longitude).toFixed(4) : '-99.1628';
        const configs =
          v.venue_configurations && v.venue_configurations.length > 0
            ? v.venue_configurations.map((c) => ({
                label: c.capacity ? `${c.name} · ${c.capacity}` : c.name,
              }))
            : [{ label: 'General · 200' }];

        return {
          id: v.id,
          name: v.name,
          address: v.address || 'Ciudad de México, CDMX',
          coordsLabel: `${lat}, ${lng}`,
          mapUrl: v.map_url || null,
          verified: Boolean(v.verified),
          configs,
        };
      });
    }

    return SAMPLE_VENUES;
  });

  readonly displayStaff = computed<DisplayStaffRow[]>(() => {
    const real = this.realStaffRows();
    if (real.length > 0) {
      return real;
    }
    return this.localSampleStaff();
  });

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.isLoading.set(true);
    try {
      const user = this.auth.user();
      let artistId: string | undefined;
      if (user) {
        const profile = await this.artistsService.getMyArtistProfile(user.id).catch(() => null);
        artistId = profile?.id;
      }

      const [venuesData, eventsData] = await Promise.all([
        this.venuesService.getVenues().catch(() => []),
        this.eventsService.getMyEvents(artistId).catch(() => []),
      ]);

      this.venues.set(venuesData);
      this.artistEvents.set(eventsData);

      if (eventsData.length > 0 && !this.selectedEventId) {
        this.selectedEventId = eventsData[0].id;
      }

      await this.loadStaffAcrossEvents(eventsData);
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
    const targetEvents = events.slice(0, 6);

    for (const ev of targetEvents) {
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
    }

    this.realStaffRows.set(rows);
  }

  async onInviteSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const email = (this.inviteEmail || '').trim().toLowerCase();
    if (!email) return;

    // If there are real events in DB, persist invitation via EventStaffService
    if (this.artistEvents().length > 0 && this.selectedEventId) {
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
      return;
    }

    // Prototype fallback when no real events exist yet
    this.localSampleStaff.update((list) => [
      {
        id: `sample-${Date.now()}`,
        type: 'sample',
        name: email,
        emailOrSubtitle: email,
        eventName: this.sampleEventName,
        status: 'pending',
      },
      ...list,
    ]);
    this.inviteEmail = '';
  }

  async onRemoveStaffRow(row: DisplayStaffRow): Promise<void> {
    if (row.type === 'sample') {
      this.localSampleStaff.update((list) => list.filter((r) => r.id !== row.id));
      return;
    }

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
