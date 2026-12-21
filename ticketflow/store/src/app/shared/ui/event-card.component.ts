import { Component, input, output } from '@angular/core';
import { NgClass, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import type { EventWithRelations, TicketType, Artist } from '@ticketflow/models';
import { BrandLogoComponent } from '@ticketflow/shared-ui';

export type StoreEventItem = EventWithRelations & {
  ticket_types?: TicketType[];
};

@Component({
  selector: 'store-event-card',
  standalone: true,
  imports: [RouterModule, BrandLogoComponent, DatePipe, NgClass],
  template: `
    @let ev = event();
    <article
      data-event-card
      class="group h-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:border-light-secondary dark:hover:border-dark-secondary hover:shadow-lg transition-all duration-card-hover ease-card-hover overflow-hidden flex flex-col justify-between"
      >
      <div>
        <!-- Flyer Image Banner with Date / Status Badge -->
        <a [routerLink]="['/events', ev.id]" class="block relative h-48 overflow-hidden bg-light-surface-variant dark:bg-dark-surface-variant">
          @if (ev.flyer_url) {
            <img
              [src]="ev.flyer_url"
              [alt]="ev.name"
              [attr.loading]="priority() ? 'eager' : 'lazy'"
              [attr.fetchpriority]="priority() ? 'high' : null"
              width="640"
              height="360"
              decoding="async"
              class="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
              />
          }
          @if (!ev.flyer_url) {
            <div class="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-light-inverse-surface via-light-primary/80 to-light-secondary/60 p-4">
              <tf-brand-logo variant="stacked" size="sm" theme="dark" badge="LIVE" />
            </div>
          }
    
          <!-- Status / Date Overlay Pill -->
          @if (isSoldOut) {
            <div
              class="absolute top-3 left-3 px-3 py-1 rounded-full bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error shadow-sm flex items-center gap-1.5 font-label text-label-sm font-bold"
              >
              <span>AGOTADO</span>
            </div>
          }
          @if (!isSoldOut && ev.event_date) {
            <div
              class="absolute top-3 left-3 px-3 py-1 rounded-full bg-light-tertiary-container text-light-on-tertiary-container shadow-sm flex items-center gap-1.5 font-label text-label-sm"
              >
              <i class="fa-regular fa-calendar text-xs" aria-hidden="true"></i>
              <span>{{ ev.event_date | date:'d MMM · HH:mm' }} hrs</span>
            </div>
          }
    
          <!-- Category Chip -->
          @if (ev.event_types) {
            <div class="absolute top-3 right-3">
              <span class="px-2.5 py-1 rounded-full bg-light-inverse-surface/85 backdrop-blur-md text-light-inverse-on-surface text-label-sm font-label shadow">
                {{ ev.event_types.name }}
              </span>
            </div>
          }
    
          <!-- Low Stock Honest Pill -->
          @if (isLowStock) {
            <div
              class="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-light-tertiary text-light-on-tertiary shadow-sm flex items-center gap-1.5 font-label text-label-sm font-bold"
              >
              <i class="fa-solid fa-fire-flame-curved text-xs" aria-hidden="true"></i>
              <span>Últimos boletos</span>
            </div>
          }
        </a>
    
        <!-- Card Body -->
        <div class="p-4 flex flex-col gap-gutter-sm">
          <!-- Artist -->
          <div class="flex items-center justify-between text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            @if (ev.artists) {
              <button
                type="button"
                (click)="$event.stopPropagation(); artistClick.emit(ev.artists)"
                class="flex items-center gap-1.5 hover:text-light-primary dark:hover:text-dark-primary transition-colors text-left truncate group/artist"
                title="Ver eventos del artista"
                >
                <span class="w-2 h-2 rounded-full bg-light-secondary inline-block shrink-0"></span>
                <span class="truncate font-semibold text-light-on-surface/80 dark:text-dark-on-surface/80 group-hover/artist:text-light-primary dark:group-hover/artist:text-dark-primary">
                  {{ ev.artists.name }}
                </span>
                <span class="text-[11px] opacity-60 group-hover/artist:opacity-100 shrink-0">· Ver shows</span>
              </button>
            }
            @if (!ev.artists) {
              <span class="text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60">Evento Oficial</span>
            }
          </div>
    
          <!-- Event Title -->
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-2 leading-snug">
            <a [routerLink]="['/events', ev.id]" class="hover:text-light-primary dark:hover:text-dark-primary transition-colors">{{ ev.name }}</a>
          </h2>
    
          <!-- Venue & Address -->
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            <i class="fa-solid fa-location-dot mr-1.5 text-light-outline dark:text-dark-outline" aria-hidden="true"></i>
            <span>{{ ev.venues?.name || 'Recinto por confirmar' }}</span>
            @if (ev.venues?.verified) {
              <i
                class="fa-solid fa-circle-check ml-1 text-xs text-light-primary dark:text-dark-primary"
                title="Recinto verificado"
                aria-label="Recinto verificado"
              ></i>
            }
            @if (ev.venues?.address || ev.address) {
              <span> · {{ ev.venues?.address || ev.address }}</span>
            }
          </p>
        </div>
      </div>
    
      <!-- Card Footer -->
      <footer class="px-4 pb-4 pt-2 flex items-center justify-between gap-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
            {{ isSoldOut ? 'Disponibilidad' : 'Desde' }}
          </span>
          @if (!isSoldOut) {
            <span
              class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums"
              >
              {{ minPriceText }}
            </span>
          }
          @if (isSoldOut) {
            <span
              class="font-label text-label-sm font-semibold text-light-error dark:text-dark-error"
              >
              Sin stock
            </span>
          }
        </div>
    
        <a
          [routerLink]="['/events', ev.id]"
          [ngClass]="isSoldOut
            ? 'inline-flex items-center justify-center gap-2 border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary px-4 py-2.5 rounded-md font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change'
            : 'inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary transition-colors duration-state-change shadow-sm'"
          >
          <span>{{ isSoldOut ? 'Lista de Espera' : 'Comprar Boletos' }}</span>
        </a>
      </footer>
    </article>
    `,
})
export class EventCardComponent {
  readonly event = input.required<StoreEventItem>();
  readonly priority = input(false);
  readonly artistClick = output<Pick<Artist, 'id' | 'name' | 'photo_url' | 'description' | 'gallery_urls'>>();

  get totalAvailable(): number | null {
    const ev = this.event();
    if (ev.status === 'cancelled') return 0;
    const active = (ev.ticket_types || []).filter((t) => t.is_active);
    if (active.length === 0) return null;
    return active.reduce(
      (sum, t) => sum + Math.max(0, (t.stock || 0) - (t.sold || 0) - (t.reserved || 0)),
      0
    );
  }

  get isSoldOut(): boolean {
    const available = this.totalAvailable;
    return available !== null && available <= 0;
  }

  get isLowStock(): boolean {
    const available = this.totalAvailable;
    return available !== null && available > 0 && available <= 10;
  }

  get minPriceText(): string {
    const ev = this.event();
    if (!ev.ticket_types || ev.ticket_types.length === 0) {
      return 'Próximamente';
    }
    const prices = ev.ticket_types
      .filter((t) => t.is_active)
      .map((t) => Number(t.price));

    if (prices.length === 0) return 'Próximamente';
    const min = Math.min(...prices);
    return min === 0 ? 'Entrada Libre' : `$${min.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`;
  }
}
