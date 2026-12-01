import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import type { EventWithRelations, TicketType, Artist } from '@ticketflow/models';
import { BrandLogoComponent } from '@ticketflow/shared-ui';

export type StoreEventItem = EventWithRelations & {
  ticket_types?: TicketType[];
};

@Component({
  selector: 'store-event-card',
  standalone: true,
  imports: [CommonModule, RouterModule, BrandLogoComponent],
  template: `
    <article
      data-event-card
      class="group h-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:border-light-secondary dark:hover:border-dark-secondary hover:shadow-lg transition-all duration-card-hover ease-card-hover overflow-hidden flex flex-col justify-between"
    >
      <div>
        <!-- Flyer Image Banner with Date Badge -->
        <div class="relative h-48 overflow-hidden bg-light-surface-variant dark:bg-dark-surface-variant">
          <img
            *ngIf="event.flyer_url"
            [src]="event.flyer_url"
            [alt]="event.name"
            class="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          />
          <div *ngIf="!event.flyer_url" class="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-light-inverse-surface via-light-primary/80 to-light-secondary/60 p-4">
            <tf-brand-logo variant="stacked" size="sm" theme="dark" badge="LIVE"></tf-brand-logo>
          </div>

          <!-- Date Overlay Box -->
          <div
            *ngIf="event.event_date"
            class="absolute top-3 left-3 px-3 py-1 rounded-full bg-light-tertiary-container text-light-on-tertiary-container shadow-sm flex items-center gap-1.5 font-label text-label-sm"
          >
            <i class="fa-regular fa-calendar text-xs" aria-hidden="true"></i>
            <span>{{ event.event_date | date:'d MMM' }}</span>
          </div>

          <!-- Category Chip -->
          <div *ngIf="event.event_types" class="absolute top-3 right-3">
            <span class="px-2.5 py-1 rounded-full bg-light-inverse-surface/85 backdrop-blur-md text-light-inverse-on-surface text-label-sm font-label shadow">
              {{ event.event_types.name }}
            </span>
          </div>
        </div>

        <!-- Card Body -->
        <div class="p-4 flex flex-col gap-gutter-sm">
          <!-- Artist / Co-artist -->
          <div class="flex items-center justify-between text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <button
              *ngIf="event.artists"
              type="button"
              (click)="$event.stopPropagation(); artistClick.emit(event.artists)"
              class="flex items-center gap-1.5 hover:text-light-primary dark:hover:text-dark-primary transition-colors text-left truncate group/artist"
              title="Ver perfil del artista"
            >
              <span class="w-2 h-2 rounded-full bg-light-secondary inline-block shrink-0"></span>
              <span class="truncate font-semibold text-light-on-surface/80 dark:text-dark-on-surface/80 group-hover/artist:text-light-primary dark:group-hover/artist:text-dark-primary">{{ event.artists.name }}</span>
            </button>
            <span *ngIf="!event.artists" class="text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60">Artista Invitado</span>
          </div>

          <!-- Event Title -->
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-2 leading-snug">
            <a [routerLink]="['/events', event.id]" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors">{{ event.name }}</a>
          </h2>

          <!-- Venue & Time -->
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            <i class="fa-solid fa-location-dot mr-1.5 text-light-outline dark:text-dark-outline"></i>
            <span>{{ event.venues?.name || 'Recinto por confirmar' }}</span>
            <span *ngIf="event.venues?.address"> · {{ event.venues?.address }}</span>
          </p>
        </div>
      </div>

      <!-- Card Footer -->
      <footer class="px-4 pb-4 pt-2 flex items-center justify-between gap-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">Desde</span>
          <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
            {{ minPriceText }}
          </span>
        </div>

        <a [routerLink]="['/events', event.id]">
          <button
            data-component-id="button-primary"
            data-component-type="button"
            data-component-variant="primary"
            type="button"
            class="inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change"
          >
            <span data-design-text-token="label-lg">Comprar Boletos</span>
          </button>
        </a>
      </footer>
    </article>
  `,
})
export class EventCardComponent {
  @Input({ required: true }) event!: StoreEventItem;
  @Output() artistClick = new EventEmitter<Pick<Artist, 'id' | 'name' | 'photo_url' | 'description' | 'gallery_urls'>>();

  get minPriceText(): string {
    if (!this.event.ticket_types || this.event.ticket_types.length === 0) {
      return 'Próximamente';
    }
    const prices = this.event.ticket_types
      .filter((t) => t.is_active)
      .map((t) => Number(t.price));

    if (prices.length === 0) return 'Próximamente';
    const min = Math.min(...prices);
    return min === 0 ? 'Entrada Libre' : `$${min.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`;
  }
}
