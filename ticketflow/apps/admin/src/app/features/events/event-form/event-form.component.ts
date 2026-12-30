import {
  Component,
  OnInit,
  inject,
  signal,
  ElementRef,
  viewChild
} from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { EventsService, UpsertEventDto } from '../events.service';
import { ArtistsService } from '../../artists/artists.service';
import { VenuesService } from '../../venues/venues.service';
import { TicketsService } from '../../tickets/tickets.service';
import { AuthService } from '@ticketflow/data-access';
import { EventAddressPickerComponent, EventCoordinates } from '../event-address-picker/event-address-picker.component';
import type {
  EventType,
  EventStatus,
  LineupRole,
  VenueWithConfigurations,
  CouponType,
} from '@ticketflow/models';
import { DateTimeInputComponent, SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

export interface SkuTierRow {
  id?: string;
  name: string;
  sku: string;
  stock: number;
  price: number;
  sold?: number;
}

export interface CouponRow {
  id?: string;
  code: string;
  type: CouponType;
  value: number | null;
  ticket_sku: string | null;
  max_uses: number | null;
  uses_count: number;
  is_active: boolean;
}

export interface LineupRow {
  id?: string;
  artist_id?: string | null;
  artist_name: string;
  role: LineupRole;
  stage_name: string;
  starts_at: string;
  ends_at: string;
}

export interface RecurringDateRow {
  dateInput: string;
}

export interface VenueSelectOption {
  key: string;
  venueId: string;
  configId: string;
  label: string;
  capacity: number;
  venue: VenueWithConfigurations;
}

@Component({
  selector: 'app-event-form',
  standalone: true,
  imports: [
    FormsModule,
    RouterModule,
    SpinnerComponent,
    DateTimeInputComponent,
    EventAddressPickerComponent,
    NgClass
],
  template: `
    <div class="flex flex-col gap-gutter-xl">
    
      <!-- Page Header & Publish Controls -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2.5">
            <span
              role="status"
              class="inline-flex items-center px-3 py-0.5 rounded-full font-label text-label-sm"
              [ngClass]="currentStatus() === 'published'
                ? 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'
                : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
              >
              <span>{{ currentStatus() === 'published' ? 'Publicado' : 'Borrador' }}</span>
            </span>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <a routerLink="/events" class="hover:underline">Eventos</a> / {{ isEditMode() ? 'Editar Evento' : 'Nuevo Evento' }}
            </span>
          </div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {{ isEditMode() ? 'Editar Evento y Boletos' : 'Configurar Evento y Boletos' }}
          </h1>
        </div>
    
        <div class="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <a
            [routerLink]="isEditMode() && eventId ? ['/events', eventId] : ['/events']"
            class="inline-flex items-center justify-center px-4 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
            >
            Cancelar
          </a>
    
          <button
            type="button"
            [disabled]="isSubmitting() || isLoading()"
            (click)="saveEvent('draft')"
            class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/50 transition-colors disabled:opacity-50"
            >
            @if (isSubmitting() && savingTarget() === 'draft') {
              <tf-spinner size="sm" />
            }
            <span>Guardar Borrador</span>
          </button>
    
          <button
            id="publish-event-btn"
            type="button"
            [disabled]="isSubmitting() || isLoading()"
            (click)="saveEvent('published')"
            class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity disabled:opacity-50"
            >
            @if (isSubmitting() && savingTarget() === 'published') {
              <tf-spinner size="sm" />
            }
            <span>Publicar Evento</span>
          </button>
        </div>
      </div>
    
      <!-- Missing Artist Profile Alert -->
      @if (!isLoading() && !artistId) {
        <div
          class="p-5 rounded-xl bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
          <div>
            <p class="font-label text-label-lg flex items-center gap-2">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              <span>Completa tu perfil de artista para crear eventos</span>
            </p>
            <p class="font-body text-body-sm mt-0.5">
              Necesitas un perfil de artista activo antes de poder guardar o publicar un evento.
            </p>
          </div>
          <a
            routerLink="/artist/profile"
            class="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
            >
            Ir a Mi Perfil
          </a>
        </div>
      }
    
      <!-- Error Banner -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center justify-between gap-3"
          >
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
            <span>{{ errorMessage() }}</span>
          </div>
          <button type="button" (click)="errorMessage.set(null)" class="font-label text-label-sm underline">
            Cerrar
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando configuración del evento...
          </p>
        </div>
      }
    
      @if (!isLoading()) {
        <!-- 1. Event Details & Flyer -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              1. Información del Evento y Recinto
            </h2>
            <button
              type="button"
              (click)="showAdvancedLocation.set(!showAdvancedLocation())"
              class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1.5"
              >
              <i class="fa-solid fa-map-location-dot text-xs" aria-hidden="true"></i>
              <span>{{ showAdvancedLocation() ? 'Ocultar mapa y dirección' : 'Mapa y geolocalización' }}</span>
            </button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div class="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label class="sm:col-span-2 flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre del evento *</span>
                <input
                  type="text"
                  [(ngModel)]="eventName"
                  name="eventName"
                  required
                  maxlength="200"
                  placeholder="Ej. Concierto de lanzamiento o show en vivo"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                  />
              </label>
              <div class="flex flex-col gap-1.5">
                <label for="eventDateInput" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Fecha y hora del show * <span class="font-normal text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">(dd/MM/aaaa · 24h)</span>
                </label>
                <tf-date-time-input inputId="eventDateInput"
                  [(ngModel)]="eventDateInput"
                  name="eventDateInput"
                  [includeTime]="true"
                  [required]="true"
                  [showPreview]="true"
                  ariaLabel="Fecha del evento en formato dd/MM/aaaa"
                 />
              </div>
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Apertura de puertas (opcional)</span>
                <input
                  type="time"
                  [(ngModel)]="doorsOpenTime"
                  name="doorsOpenTime"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                  />
              </label>
              <!-- Duration Minutes + Presets -->
              <div class="flex flex-col gap-1.5">
                <label for="eventDurationMinutes" class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Duración estimada (min)</label>
                <input
                  id="eventDurationMinutes"
                  type="number"
                  [(ngModel)]="eventDurationMinutes"
                  name="eventDurationMinutes"
                  min="15"
                  max="1440"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-mono text-mono-md"
                  />
                <div class="flex flex-wrap gap-1.5">
                  @for (preset of durationPresets; track preset) {
                    <button
                      type="button"
                      (click)="eventDurationMinutes = preset"
                      class="px-2 py-0.5 rounded text-[11px] font-mono border transition-colors"
                    [ngClass]="eventDurationMinutes === preset
                      ? 'bg-light-primary text-light-on-primary border-light-primary dark:bg-dark-primary dark:text-dark-on-primary dark:border-dark-primary'
                      : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'"
                      >
                      {{ preset }}m
                    </button>
                  }
                </div>
              </div>
              <!-- Category -->
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Categoría *</span>
                <select
                  [(ngModel)]="selectedEventTypeId"
                  name="eventTypeId"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                  >
                  <option value="">Selecciona una categoría</option>
                  @for (t of eventTypes(); track t) {
                    <option [value]="t.id">
                      {{ t.name }}
                    </option>
                  }
                </select>
              </label>
              <!-- Venue & Configuration -->
              <div class="sm:col-span-2 flex flex-col gap-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Recinto y configuración de aforo *</span>
                  <a routerLink="/venues/new" class="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline">
                    + Registrar nuevo recinto
                  </a>
                </div>
                @if (venueOptions().length > 0) {
                  <select
                    [ngModel]="selectedVenueOptionKey()"
                    (ngModelChange)="onVenueOptionChange($event)"
                    name="venueOption"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                    >
                    <option value="">Selecciona un recinto y configuración</option>
                    @for (opt of venueOptions(); track opt) {
                      <option [value]="opt.key">
                        {{ opt.label }}
                      </option>
                    }
                  </select>
                }
                @if (venueOptions().length === 0) {
                  <div
                    class="p-3.5 rounded-md border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-between gap-3"
                    >
                    <span>No hay recintos con configuraciones de aforo registrados aún.</span>
                    <a routerLink="/venues/new" class="font-bold text-light-primary dark:text-dark-primary underline shrink-0">
                      Crear recinto
                    </a>
                  </div>
                }
              </div>
              <!-- Description -->
              <label class="sm:col-span-2 flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Descripción / Sinopsis del show
                </span>
                <textarea
                  rows="3"
                  [(ngModel)]="eventDescription"
                  name="eventDescription"
                  placeholder="Describe el show, artistas invitados, horarios y recomendaciones..."
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                ></textarea>
              </label>
              <!-- Co-production checkbox -->
              <label class="sm:col-span-2 inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  [(ngModel)]="eventShared"
                  name="eventShared"
                  class="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  Evento en co-producción / compartido con otros artistas
                </span>
              </label>
            </div>
            <!-- Flyer Upload & Preview -->
            <div class="lg:col-span-4 flex flex-col gap-2">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Flyer del evento</span>
              <input
                #flyerInput
                type="file"
                accept="image/*"
                class="hidden"
                (change)="onFlyerFilePicked($event)"
                />
              @if (previewFlyerUrl()) {
                <div
                  class="relative rounded-lg overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                  <img
                    [src]="previewFlyerUrl()!"
                    alt="Vista previa del flyer"
                    class="w-full h-48 object-cover"
                    />
                  <div class="absolute bottom-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      (click)="triggerFlyerPicker()"
                      class="px-3 py-1.5 rounded-md bg-light-inverse-surface/85 text-light-inverse-on-surface font-label text-label-sm hover:bg-light-inverse-surface transition-colors"
                      >
                      <i class="fa-solid fa-camera mr-1" aria-hidden="true"></i>
                      <span>Cambiar</span>
                    </button>
                    <button
                      type="button"
                      (click)="removeFlyer()"
                      aria-label="Eliminar flyer"
                      class="px-2.5 py-1.5 rounded-md bg-light-error/90 text-light-on-error font-label text-label-sm hover:opacity-90 transition-opacity"
                      >
                      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
              @if (!previewFlyerUrl()) {
                <button
                  type="button"
                  (click)="triggerFlyerPicker()"
                  class="h-48 rounded-lg border-2 border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low flex flex-col items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors p-4"
                  >
                  <i class="fa-solid fa-cloud-arrow-up text-2xl text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                  <span class="font-label text-label-sm font-semibold">Subir imagen de flyer</span>
                  <span class="font-body text-xs opacity-75">JPG, PNG o WebP recomendado 16:9</span>
                </button>
              }
            </div>
          </div>
          <!-- Optional Collapsible Drawer: Interactive Map & Address -->
          @if (showAdvancedLocation()) {
            <div
              class="pt-4 mt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-gutter-md"
              >
              <div>
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface block mb-2">
                  Dirección física y geolocalización en mapa
                </span>
                <app-event-address-picker [initialAddress]="eventAddress"
                  [initialLat]="eventLat"
                  [initialLng]="eventLng"
                  [selectedVenue]="selectedVenueData()"
                  (addressChange)="onAddressChanged($event)"
                  (coordinatesChange)="onCoordinatesChanged($event)"
                 />
              </div>
            </div>
          }
        </section>
        <!-- 2. Ticket Types (SKU, Stock, Price MXN, Commission & Net Payout) -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                2. Localidades y Precios (MXN)
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                El comprador paga el precio exacto en MXN; la comisión del {{ Math.round(commissionRate() * 100) }}% se descuenta de tu liquidación neta.
              </p>
            </div>
            <button
              id="add-tier-btn"
              type="button"
              (click)="addSkuRow()"
              class="shrink-0 inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 transition-opacity"
              >
              <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
              <span>Agregar Localidad</span>
            </button>
          </div>
          @if (skuRows().length === 0) {
            <div
              class="p-6 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
              Aún no has agregado localidades de boletos. Haz clic en <strong>"Agregar Localidad"</strong> para definir precios y stock.
            </div>
          }
          @if (skuRows().length > 0) {
            <div id="sku-list" class="flex flex-col gap-gutter-md">
              @for (row of skuRows(); track row; let idx = $index) {
                <div
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end"
                  >
                  <label class="md:col-span-3 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Localidad *</span>
                    <input
                      type="text"
                      [(ngModel)]="row.name"
                      [name]="'skuName_' + idx"
                      (blur)="autoFillSkuIfEmpty(row, idx)"
                      placeholder="Ej. Acceso General"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SKU *</span>
                    <input
                      type="text"
                      [(ngModel)]="row.sku"
                      [name]="'skuCode_' + idx"
                      placeholder="SKU-GEN-01"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Stock</span>
                    <input
                      type="number"
                      [(ngModel)]="row.stock"
                      [name]="'skuStock_' + idx"
                      min="1"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Precio (MXN)</span>
                    <input
                      type="number"
                      [(ngModel)]="row.price"
                      [name]="'skuPrice_' + idx"
                      min="0"
                      step="1"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                      />
                  </label>
                  <div class="md:col-span-3 flex items-center gap-2">
                    <div class="flex-1 bg-light-primary-container/60 dark:bg-dark-primary-container/50 rounded-md px-3.5 py-2 flex items-center justify-between gap-2">
                      <div>
                        <span class="font-label text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container block">
                          Neto artista ({{ Math.round((1 - commissionRate()) * 100) }}%)
                        </span>
                        <span class="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Comisión: -\${{ calcCommission(row.price).toFixed(2) }}
                        </span>
                      </div>
                      <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                        \${{ calcNet(row.price).toFixed(2) }}
                      </span>
                    </div>
                    @if (!(row.sold && row.sold > 0)) {
                      <button
                        type="button"
                        (click)="removeSkuRow(idx, row)"
                        aria-label="Eliminar localidad"
                        class="w-9 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/50 transition-colors shrink-0"
                        >
                        <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </section>
        <!-- 3. Discount Coupons -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                3. Cupones de Descuento (Opcional)
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Crea códigos de cortesía, porcentaje o monto fijo en MXN limitados por SKU y usos máximos.
              </p>
            </div>
            <button
              type="button"
              (click)="showNewCouponForm.set(!showNewCouponForm())"
              class="self-start sm:self-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/50 transition-colors"
              >
              <i class="fa-solid text-xs" [ngClass]="showNewCouponForm() ? 'fa-xmark' : 'fa-plus'" aria-hidden="true"></i>
              <span>{{ showNewCouponForm() ? 'Cancelar' : 'Nuevo Cupón' }}</span>
            </button>
          </div>
          <!-- Inline New Coupon Creator -->
          @if (showNewCouponForm()) {
            <div
              class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-gutter-md items-end"
              >
              <label class="lg:col-span-3 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Código</span>
                <input
                  type="text"
                  [(ngModel)]="newCoupon.code"
                  name="newCouponCode"
                  placeholder="Ej. PROMO15"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase"
                  />
              </label>
              <label class="lg:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Tipo</span>
                <select
                  [(ngModel)]="newCoupon.type"
                  name="newCouponType"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm"
                  >
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="courtesy">Cortesía (100%)</option>
                  <option value="fixed">Monto fijo (MXN)</option>
                  <option value="bogo">2x1 (BOGO)</option>
                </select>
              </label>
              <label class="lg:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Valor</span>
                <input
                  type="number"
                  [(ngModel)]="newCoupon.value"
                  name="newCouponValue"
                  [disabled]="newCoupon.type === 'courtesy' || newCoupon.type === 'bogo'"
                  min="1"
                  placeholder="15"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md disabled:opacity-50"
                  />
              </label>
              <label class="lg:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SKU (opcional)</span>
                <select
                  [(ngModel)]="newCoupon.ticket_sku"
                  name="newCouponSku"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm"
                  >
                  <option [ngValue]="null">Todas las localidades</option>
                  @for (r of skuRows(); track r) {
                    <option [ngValue]="r.sku">{{ r.sku }}</option>
                  }
                </select>
              </label>
              <label class="lg:col-span-1 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Usos</span>
                <input
                  type="number"
                  [(ngModel)]="newCoupon.max_uses"
                  name="newCouponUses"
                  min="1"
                  placeholder="50"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md"
                  />
              </label>
              <div class="lg:col-span-2 flex items-center justify-end">
                <button
                  type="button"
                  (click)="addCouponRow()"
                  class="w-full inline-flex items-center justify-center px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                  >
                  Agregar
                </button>
              </div>
            </div>
          }
          @if (couponRows().length === 0 && !showNewCouponForm()) {
            <div
              class="p-6 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
              Sin cupones configurados para este evento.
            </div>
          }
          @if (couponRows().length > 0) {
            <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              @for (c of couponRows(); track c; let cIdx = $index) {
                <div
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center justify-between gap-3"
                  >
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary">
                        {{ c.code }}
                      </span>
                      <span
                        class="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm"
                    [ngClass]="c.type === 'courtesy'
                      ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                      : 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'"
                        >
                        <span>{{ formatCouponBadge(c) }}</span>
                      </span>
                    </div>
                    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {{ c.ticket_sku ? ('Aplica a ' + c.ticket_sku) : 'Todas las localidades' }} · {{ c.uses_count }} / {{ c.max_uses ?? '∞' }} usos
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="toggleCouponActive(c)"
                      class="px-2.5 py-1 rounded-full font-label text-xs font-semibold border transition-colors"
                  [ngClass]="c.is_active
                    ? 'bg-light-primary-container text-light-on-primary-container border-light-primary/30 dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                    : 'bg-light-surface-variant text-light-on-surface-variant border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
                      >
                      {{ c.is_active ? 'Activo' : 'Inactivo' }}
                    </button>
                    <button
                      type="button"
                      (click)="removeCouponRow(cIdx, c)"
                      aria-label="Eliminar cupón"
                      class="w-7 h-7 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error transition-colors"
                      >
                      <i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </section>
        <!-- 4. Multi-Artist Line-up & Set Times -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                4. Line-up / Artistas Invitados (Opcional)
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Configura co-headliners, artistas invitados, teloneros, escenario y horarios de presentación.
              </p>
            </div>
            <button
              id="add-lineup-btn"
              type="button"
              (click)="addLineupRow()"
              class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
              >
              <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
              <span>Agregar Artista</span>
            </button>
          </div>
          @if (lineupRows().length === 0) {
            <div
              class="p-6 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
              Sin artistas adicionales en el line-up. Haz clic en <strong>"Agregar Artista"</strong> para añadir el cartel y horarios.
            </div>
          }
          @if (lineupRows().length > 0) {
            <div id="lineup-list" class="flex flex-col gap-gutter-sm">
              @for (item of lineupRows(); track item; let lIdx = $index) {
                <div
                  class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end"
                  >
                  <label class="md:col-span-3 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Artista *</span>
                    <input
                      type="text"
                      [(ngModel)]="item.artist_name"
                      [name]="'lineupArtist_' + lIdx"
                      maxlength="120"
                      placeholder="Ej. Los Bunkers"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Rol</span>
                    <select
                      [(ngModel)]="item.role"
                      [name]="'lineupRole_' + lIdx"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                      >
                      <option value="headliner">Headliner</option>
                      <option value="co-headliner">Co-Headliner</option>
                      <option value="support">Invitado</option>
                      <option value="opener">Telonero</option>
                    </select>
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Escenario</span>
                    <input
                      type="text"
                      [(ngModel)]="item.stage_name"
                      [name]="'lineupStage_' + lIdx"
                      maxlength="80"
                      placeholder="Ej. Principal"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Hora inicio</span>
                    <input
                      type="time"
                      [(ngModel)]="item.starts_at"
                      [name]="'lineupStarts_' + lIdx"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                      />
                  </label>
                  <label class="md:col-span-2 flex flex-col gap-1">
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Hora fin</span>
                    <input
                      type="time"
                      [(ngModel)]="item.ends_at"
                      [name]="'lineupEnds_' + lIdx"
                      class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                      />
                  </label>
                  <div class="md:col-span-1 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      [disabled]="lIdx === 0"
                      (click)="moveLineupRow(lIdx, -1)"
                      aria-label="Subir artista"
                      class="w-8 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-30"
                      >
                      <i class="fa-solid fa-arrow-up text-xs" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      [disabled]="lIdx === lineupRows().length - 1"
                      (click)="moveLineupRow(lIdx, 1)"
                      aria-label="Bajar artista"
                      class="w-8 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-30"
                      >
                      <i class="fa-solid fa-arrow-down text-xs" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      (click)="removeLineupRow(lIdx)"
                      aria-label="Eliminar artista del line-up"
                      class="w-8 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/50 transition-colors shrink-0"
                      >
                      <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </section>
        <!-- 5. Recurring Series / Additional Dates (Creation Mode Only) -->
        @if (!isEditMode()) {
          <section
            class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md"
            >
            <button
              id="toggle-recurring-btn"
              type="button"
              (click)="showRecurringSection.set(!showRecurringSection())"
              class="w-full flex items-center justify-between gap-gutter-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus:ring-dark-primary rounded-md"
              >
              <div class="flex flex-col gap-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    5. Serie / Fechas Recurrentes (Opcional)
                  </h2>
                  @if (recurringDateRows().length > 0) {
                    <span
                      class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                      >
                      +{{ recurringDateRows().length }} fecha{{ recurringDateRows().length === 1 ? '' : 's' }}
                    </span>
                  }
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Genera automáticamente varias fechas en serie clonando las localidades (MXN) y el line-up al guardar.
                </p>
              </div>
              <span class="w-9 h-9 rounded-md border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <i
                  class="fa-solid text-xs"
                  [ngClass]="showRecurringSection() ? 'fa-chevron-up' : 'fa-chevron-down'"
                  aria-hidden="true"
                ></i>
              </span>
            </button>
            @if (showRecurringSection()) {
              <div
                class="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-gutter-md"
                >
                <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
                  <label class="md:col-span-8 flex flex-col gap-1.5">
                    <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Título de la serie (opcional)
                    </span>
                    <input
                      type="text"
                      [(ngModel)]="seriesTitle"
                      name="seriesTitle"
                      maxlength="200"
                      placeholder="Ej. Temporada Acústica 2026 (si queda vacío usa el nombre del evento)"
                      class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                      />
                  </label>
                  <div class="md:col-span-4 flex justify-end">
                    <button
                      id="add-recurring-date-btn"
                      type="button"
                      (click)="addRecurringDateRow()"
                      class="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                      >
                      <i class="fa-solid fa-calendar-plus text-xs" aria-hidden="true"></i>
                      <span>Agregar Fecha</span>
                    </button>
                  </div>
                </div>
                @if (recurringDateRows().length === 0) {
                  <div
                    class="p-5 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                    Aún no hay fechas adicionales. Haz clic en <strong>"Agregar Fecha"</strong> para crear funciones recurrentes en esta serie.
                  </div>
                }
                @if (recurringDateRows().length > 0) {
                  <div id="recurring-dates-list" class="flex flex-col gap-gutter-sm">
                    @for (dRow of recurringDateRows(); track dRow; let dIdx = $index) {
                      <div
                        class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                        >
                        <div class="flex flex-col sm:flex-row sm:items-center gap-gutter-sm flex-1">
                          <label [for]="'recurringDate_' + dIdx" class="font-label text-label-sm text-light-primary dark:text-dark-primary shrink-0">
                            Fecha #{{ dIdx + 2 }}
                          </label>
                          <tf-date-time-input [inputId]="'recurringDate_' + dIdx"
                            [(ngModel)]="dRow.dateInput"
                            [name]="'recurringDate_' + dIdx"
                            [includeTime]="true"
                            [ariaLabel]="'Fecha adicional #' + (dIdx + 2) + ' en formato dd/MM/aaaa'"
                            class="w-full sm:max-w-sm"
                           />
                          @if (dRow.dateInput) {
                            <span
                              class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                              >
                              {{ formatRecurringDatePreview(dRow.dateInput) }}
                            </span>
                          }
                        </div>
                        <button
                          type="button"
                          (click)="removeRecurringDateRow(dIdx)"
                          aria-label="Eliminar fecha adicional"
                          class="self-end sm:self-auto w-9 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/50 transition-colors shrink-0"
                          >
                          <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                        </button>
                      </div>
                    }
                  </div>
                }
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2">
                  <i class="fa-solid fa-circle-info text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true"></i>
                  <span>Cada fecha adicional heredará el recinto, descripción, flyer, localidades y line-up configurados arriba.</span>
                </p>
              </div>
            }
          </section>
        }
      }
    </div>
    `,
})
export class EventFormComponent implements OnInit {
  readonly flyerInput = viewChild<ElementRef<HTMLInputElement>>('flyerInput');

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventsService = inject(EventsService);
  private readonly artistsService = inject(ArtistsService);
  private readonly venuesService = inject(VenuesService);
  private readonly ticketsService = inject(TicketsService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly Math = Math;
  readonly durationPresets = [60, 90, 120, 180, 240];

  readonly isLoading = signal(true);
  readonly isSubmitting = signal(false);
  readonly savingTarget = signal<EventStatus>('draft');
  readonly errorMessage = signal<string | null>(null);
  readonly isEditMode = signal(false);
  readonly currentStatus = signal<EventStatus>('draft');
  readonly previewFlyerUrl = signal<string | null>(null);
  readonly selectedVenueData = signal<VenueWithConfigurations | null>(null);
  readonly showAdvancedLocation = signal(false);
  readonly showNewCouponForm = signal(false);
  readonly showRecurringSection = signal(false);
  readonly commissionRate = signal(0.12);

  readonly eventTypes = signal<EventType[]>([]);
  readonly venueOptions = signal<VenueSelectOption[]>([]);
  readonly selectedVenueOptionKey = signal<string>('');

  eventName = '';
  eventDateInput = '';
  doorsOpenTime = '';
  selectedEventTypeId = '';
  selectedVenueId = '';
  selectedConfigId = '';
  eventDescription = '';
  eventAddress = '';
  eventLat: number | null = null;
  eventLng: number | null = null;
  eventDurationMinutes = 120;
  eventShared = false;
  seriesTitle = '';

  artistId: string | null = null;
  eventId: string | null = null;
  selectedFlyerFile: File | null = null;
  private existingFlyerUrl: string | null = null;
  private deletedTierIds: string[] = [];
  private deletedCouponIds: string[] = [];

  readonly skuRows = signal<SkuTierRow[]>([]);
  readonly couponRows = signal<CouponRow[]>([]);
  readonly lineupRows = signal<LineupRow[]>([]);
  readonly recurringDateRows = signal<RecurringDateRow[]>([]);

  newCoupon: {
    code: string;
    type: CouponType;
    value: number | null;
    ticket_sku: string | null;
    max_uses: number | null;
  } = {
    code: '',
    type: 'percentage',
    value: 15,
    ticket_sku: null,
    max_uses: null,
  };

  async ngOnInit(): Promise<void> {
    await this.authService.waitForAuthReady();
    await this.initData();
  }

  private async initData(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.authService.user();
      const [profile, types, venues, rate] = await Promise.all([
        user ? this.artistsService.getMyArtistProfile(user.id) : Promise.resolve(null),
        this.eventsService.getEventTypes(),
        this.venuesService.getVenues(),
        this.ticketsService.getCommissionRate().catch(() => 0.12),
      ]);

      if (profile) {
        this.artistId = profile.id;
      }
      this.commissionRate.set(rate || 0.12);
      this.eventTypes.set(types);

      const options: VenueSelectOption[] = [];
      for (const v of venues) {
        const configs = v.venue_configurations || [];
        for (const cfg of configs) {
          const capLabel = cfg.capacity ? ` (${cfg.capacity} aforo)` : '';
          const cfgSuffix = configs.length > 1 ? ` · ${cfg.name}` : '';
          options.push({
            key: `${v.id}::${cfg.id}`,
            venueId: v.id,
            configId: cfg.id,
            label: `${v.name}${cfgSuffix}${capLabel}`,
            capacity: cfg.capacity || 0,
            venue: v,
          });
        }
      }
      this.venueOptions.set(options);

      const id = this.route.snapshot.paramMap.get('id');
      if (id && id !== 'new') {
        this.eventId = id;
        this.isEditMode.set(true);
        await this.loadEvent(id);
      } else {
        if (types.length > 0) {
          this.selectedEventTypeId = types[0].id;
        }
        if (options.length > 0) {
          this.applyVenueOption(options[0]);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al inicializar formulario';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  private async loadEvent(id: string): Promise<void> {
    const event = await this.eventsService.getEvent(id);
    if (!event) {
      this.errorMessage.set('El evento no fue encontrado.');
      return;
    }

    this.artistId = event.artist_id;
    this.currentStatus.set(event.status);
    this.eventName = event.name;
    this.eventDescription = event.description || '';
    this.selectedEventTypeId = event.event_type_id || '';
    this.selectedVenueId = event.venue_id || '';
    this.selectedConfigId = event.venue_configuration_id || '';
    this.eventAddress =
      event.address ||
      (event.venues ? (event.venues as unknown as { address?: string }).address : '') ||
      '';
    this.eventLat = event.latitude ?? (event.venues ? event.venues.latitude : null);
    this.eventLng = event.longitude ?? (event.venues ? event.venues.longitude : null);
    this.eventDurationMinutes = event.duration_minutes || 120;
    this.eventShared = Boolean(event.shared);

    this.eventDateInput = event.event_date ? this.formatDatetimeForInput(event.event_date) : '';

    if (event.doors_open) {
      const d = new Date(event.doors_open);
      if (!isNaN(d.getTime())) {
        const pad = (n: number) => String(n).padStart(2, '0');
        this.doorsOpenTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } else if (/^\d{2}:\d{2}/.test(event.doors_open)) {
        this.doorsOpenTime = event.doors_open.substring(0, 5);
      }
    }

    const matchingKey = `${event.venue_id}::${event.venue_configuration_id}`;
    const matchingOpt = this.venueOptions().find((o) => o.key === matchingKey);
    if (matchingOpt) {
      this.selectedVenueOptionKey.set(matchingOpt.key);
      this.selectedVenueData.set(matchingOpt.venue);
    } else if (event.venues) {
      this.selectedVenueData.set(event.venues as unknown as VenueWithConfigurations);
    }

    this.existingFlyerUrl = event.flyer_url || null;
    this.previewFlyerUrl.set(this.existingFlyerUrl);

    this.skuRows.set(
      (event.ticket_types || []).map((t) => ({
        id: t.id,
        name: t.name,
        sku: t.sku,
        stock: t.stock,
        price: Number(t.price),
        sold: t.sold,
      }))
    );

    this.couponRows.set(
      (event.coupons || []).map((c) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value ?? null,
        ticket_sku: c.ticket_sku ?? null,
        max_uses: c.max_uses ?? null,
        uses_count: c.uses_count ?? 0,
        is_active: c.is_active,
      }))
    );

    this.seriesTitle = event.series_title || '';

    this.lineupRows.set(
      (event.event_lineup || [])
        .slice()
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((item) => ({
          id: item.id,
          artist_id: item.artist_id ?? null,
          artist_name: item.artist_name,
          role: item.role,
          stage_name: item.stage_name || '',
          starts_at: item.starts_at ? item.starts_at.substring(0, 5) : '',
          ends_at: item.ends_at ? item.ends_at.substring(0, 5) : '',
        }))
    );
  }

  private formatDatetimeForInput(dateStr: string): string {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  onVenueOptionChange(optionKey: string): void {
    const found = this.venueOptions().find((o) => o.key === optionKey);
    if (found) {
      this.applyVenueOption(found);
    } else {
      this.selectedVenueOptionKey.set('');
      this.selectedVenueId = '';
      this.selectedConfigId = '';
      this.selectedVenueData.set(null);
    }
  }

  private applyVenueOption(opt: VenueSelectOption): void {
    this.selectedVenueOptionKey.set(opt.key);
    this.selectedVenueId = opt.venueId;
    this.selectedConfigId = opt.configId;
    this.selectedVenueData.set(opt.venue);

    if (!this.eventAddress || !this.eventAddress.trim()) {
      this.eventAddress = opt.venue.address || opt.venue.name;
    }
    if (this.eventLat === null && opt.venue.latitude && opt.venue.longitude) {
      this.eventLat = opt.venue.latitude;
      this.eventLng = opt.venue.longitude;
    }
  }

  onAddressChanged(addr: string): void {
    this.eventAddress = addr;
  }

  onCoordinatesChanged(coords: EventCoordinates | null): void {
    this.eventLat = coords ? coords.lat : null;
    this.eventLng = coords ? coords.lng : null;
  }

  triggerFlyerPicker(): void {
    this.flyerInput()?.nativeElement.click();
  }

  onFlyerFilePicked(event: globalThis.Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.selectedFlyerFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.previewFlyerUrl.set(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  removeFlyer(): void {
    this.selectedFlyerFile = null;
    this.existingFlyerUrl = null;
    this.previewFlyerUrl.set(null);
    const flyerInput = this.flyerInput();
    if (flyerInput?.nativeElement) {
      flyerInput.nativeElement.value = '';
    }
  }

  calcCommission(price: number): number {
    const p = Math.max(0, Number(price) || 0);
    return Math.round(p * this.commissionRate() * 100) / 100;
  }

  calcNet(price: number): number {
    const p = Math.max(0, Number(price) || 0);
    const comm = this.calcCommission(p);
    return Math.round((p - comm) * 100) / 100;
  }

  addSkuRow(): void {
    const nextIdx = this.skuRows().length + 1;
    const numStr = String(nextIdx).padStart(2, '0');
    this.skuRows.update((rows) => [
      ...rows,
      {
        name: nextIdx === 1 ? 'Acceso General' : `Localidad ${nextIdx}`,
        sku: `SKU-LOC-${numStr}`,
        stock: 50,
        price: 0,
      },
    ]);
  }

  removeSkuRow(index: number, row: SkuTierRow): void {
    if (row.id) {
      this.deletedTierIds.push(row.id);
    }
    this.skuRows.update((rows) => rows.filter((_, i) => i !== index));
  }

  autoFillSkuIfEmpty(row: SkuTierRow, index: number): void {
    if (!row.sku || !row.sku.trim()) {
      const clean = (row.name || 'LOC')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .substring(0, 4);
      row.sku = `SKU-${clean || 'LOC'}-${String(index + 1).padStart(2, '0')}`;
    }
  }

  formatCouponBadge(c: CouponRow): string {
    if (c.type === 'courtesy') return 'Cortesía';
    if (c.type === 'bogo') return '2x1';
    if (c.type === 'fixed') return `$${c.value ?? 0} MXN OFF`;
    return `${c.value ?? 0}% OFF`;
  }

  toggleCouponActive(c: CouponRow): void {
    c.is_active = !c.is_active;
  }

  addCouponRow(): void {
    const code = (this.newCoupon.code || '').trim().toUpperCase();
    if (!code) {
      this.toast.error('Código requerido', 'Ingresa un código para el cupón.');
      return;
    }
    if (this.couponRows().some((c) => c.code.toUpperCase() === code)) {
      this.toast.error('Código duplicado', 'Ya existe un cupón con ese código.');
      return;
    }

    this.couponRows.update((list) => [
      ...list,
      {
        code,
        type: this.newCoupon.type,
        value:
          this.newCoupon.type === 'courtesy' || this.newCoupon.type === 'bogo'
            ? null
            : Number(this.newCoupon.value || 10),
        ticket_sku: this.newCoupon.ticket_sku || null,
        max_uses: this.newCoupon.max_uses ? Number(this.newCoupon.max_uses) : null,
        uses_count: 0,
        is_active: true,
      },
    ]);

    this.newCoupon = {
      code: '',
      type: 'percentage',
      value: 15,
      ticket_sku: null,
      max_uses: null,
    };
    this.showNewCouponForm.set(false);
  }

  removeCouponRow(index: number, c: CouponRow): void {
    if (c.id) {
      this.deletedCouponIds.push(c.id);
    }
    this.couponRows.update((list) => list.filter((_, i) => i !== index));
  }

  addLineupRow(): void {
    const isFirst = this.lineupRows().length === 0;
    this.lineupRows.update((list) => [
      ...list,
      {
        artist_name: '',
        role: isFirst ? 'headliner' : 'support',
        stage_name: '',
        starts_at: '',
        ends_at: '',
      },
    ]);
  }

  removeLineupRow(index: number): void {
    this.lineupRows.update((list) => list.filter((_, i) => i !== index));
  }

  moveLineupRow(index: number, direction: -1 | 1): void {
    const target = index + direction;
    const current = this.lineupRows();
    if (target < 0 || target >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    this.lineupRows.set(next);
  }

  addRecurringDateRow(): void {
    const existing = this.recurringDateRows();
    const anchorStr =
      existing.length > 0 && existing[existing.length - 1].dateInput
        ? existing[existing.length - 1].dateInput
        : this.eventDateInput;

    let nextDefault = '';
    if (anchorStr) {
      const anchorDate = new Date(anchorStr);
      if (!isNaN(anchorDate.getTime())) {
        anchorDate.setDate(anchorDate.getDate() + 7);
        nextDefault = this.formatDatetimeForInput(anchorDate.toISOString());
      }
    }

    this.recurringDateRows.update((list) => [...list, { dateInput: nextDefault }]);
  }

  removeRecurringDateRow(index: number): void {
    this.recurringDateRows.update((list) => list.filter((_, i) => i !== index));
  }

  formatRecurringDatePreview(dateInput: string): string {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '';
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

  private buildDoorsOpenIso(eventDateIso: string, timeStr: string): string | null {
    if (!timeStr) return null;
    try {
      const base = new Date(eventDateIso);
      if (isNaN(base.getTime())) return null;
      const [hh, mm] = timeStr.split(':').map((n) => parseInt(n, 10));
      if (!isNaN(hh) && !isNaN(mm)) {
        base.setHours(hh, mm, 0, 0);
        return base.toISOString();
      }
    } catch {
      // ignore
    }
    return null;
  }

  async saveEvent(targetStatus: EventStatus): Promise<void> {
    if (this.isSubmitting()) return;
    this.errorMessage.set(null);

    if (!this.artistId) {
      this.toast.info(
        'Perfil de Artista Requerido',
        'Configura primero tu perfil de artista para guardar el evento en tu cuenta.'
      );
      return;
    }

    const cleanName = this.eventName.trim();
    if (cleanName.length < 2 || cleanName.length > 200) {
      this.errorMessage.set('El nombre del evento debe tener entre 2 y 200 caracteres.');
      return;
    }

    if (!this.eventDateInput) {
      this.errorMessage.set('Selecciona la fecha y hora del evento.');
      return;
    }

    const parsedDate = new Date(this.eventDateInput);
    if (isNaN(parsedDate.getTime())) {
      this.errorMessage.set('La fecha del evento no es válida.');
      return;
    }

    if (!this.selectedVenueId || !this.selectedConfigId) {
      this.errorMessage.set('Selecciona un recinto y configuración de aforo.');
      return;
    }

    if (!this.selectedEventTypeId) {
      this.errorMessage.set('Selecciona una categoría para el evento.');
      return;
    }

    this.isSubmitting.set(true);
    this.savingTarget.set(targetStatus);

    const userId = this.authService.user()?.id;
    const eventDateIso = parsedDate.toISOString();
    const doorsOpenIso = this.buildDoorsOpenIso(eventDateIso, this.doorsOpenTime);

    const dto: UpsertEventDto = {
      artist_id: this.artistId,
      name: cleanName,
      description: this.eventDescription.trim() || null,
      event_type_id: this.selectedEventTypeId,
      venue_id: this.selectedVenueId,
      venue_configuration_id: this.selectedConfigId,
      address: this.eventAddress?.trim() || null,
      latitude: this.eventLat,
      longitude: this.eventLng,
      event_date: eventDateIso,
      doors_open: doorsOpenIso,
      duration_minutes: Math.max(15, Number(this.eventDurationMinutes) || 120),
      shared: this.eventShared,
      status: targetStatus,
      flyer_url: this.selectedFlyerFile ? this.existingFlyerUrl : this.previewFlyerUrl(),
    };

    try {
      let savedEventId = this.eventId;

      if (this.isEditMode() && this.eventId) {
        const updated = await this.eventsService.updateEvent(
          this.eventId,
          dto,
          this.selectedFlyerFile || undefined,
          userId
        );
        savedEventId = updated.id;
      } else {
        const created = await this.eventsService.createEvent(
          dto,
          this.selectedFlyerFile || undefined,
          userId
        );
        savedEventId = created.id;
      }

      let extraSeriesCount = 0;

      if (savedEventId) {
        await this.syncTicketTypesAndCoupons(savedEventId, userId);

        const lineupInputs = this.lineupRows()
          .filter((row) => row.artist_name.trim().length > 0)
          .map((row, idx) => ({
            artist_id: row.artist_id ?? null,
            artist_name: row.artist_name.trim(),
            role: row.role,
            stage_name: row.stage_name.trim() || null,
            starts_at: row.starts_at || null,
            ends_at: row.ends_at || null,
            sort_order: idx,
          }));
        await this.eventsService.syncEventLineup(savedEventId, lineupInputs);

        if (!this.isEditMode()) {
          const extraDatesIso = this.recurringDateRows()
            .map((r) => r.dateInput?.trim())
            .filter((d): d is string => Boolean(d))
            .map((d) => new Date(d))
            .filter((d) => !isNaN(d.getTime()))
            .map((d) => d.toISOString());

          if (extraDatesIso.length > 0) {
            const createdClones = await this.eventsService.createRecurringEvents(
              savedEventId,
              extraDatesIso,
              this.seriesTitle.trim() || cleanName,
              userId
            );
            extraSeriesCount = createdClones.length;
          }
        }
      }

      this.currentStatus.set(targetStatus);
      const seriesNotice =
        extraSeriesCount > 0
          ? ` Se generaron ${extraSeriesCount} fecha(s) adicional(es) en la serie.`
          : '';
      this.toast.success(
        targetStatus === 'published' ? 'Evento publicado' : 'Borrador guardado',
        (targetStatus === 'published'
          ? 'El evento, sus localidades y line-up ya están publicados.'
          : 'El borrador del evento, sus localidades y line-up fueron guardados.') + seriesNotice
      );

      this.router.navigate(['/events', savedEventId]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el evento';
      this.errorMessage.set(msg);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async syncTicketTypesAndCoupons(eventId: string, userId?: string): Promise<void> {
    for (const delId of this.deletedTierIds) {
      try {
        await this.ticketsService.deleteTicketType(delId);
      } catch (err) {
        console.warn('Could not delete ticket type:', delId, err);
      }
    }
    this.deletedTierIds = [];

    for (const row of this.skuRows()) {
      if (!row.name.trim() || !row.sku.trim()) continue;
      if (row.id) {
        await this.ticketsService.updateTicketType(
          row.id,
          {
            event_id: eventId,
            name: row.name.trim(),
            sku: row.sku.trim().toUpperCase(),
            stock: Math.max(1, Number(row.stock) || 1),
            price: Math.max(0, Number(row.price) || 0),
          },
          userId
        );
      } else {
        await this.ticketsService.createTicketType(
          {
            event_id: eventId,
            name: row.name.trim(),
            sku: row.sku.trim().toUpperCase(),
            stock: Math.max(1, Number(row.stock) || 1),
            price: Math.max(0, Number(row.price) || 0),
            is_active: true,
          },
          userId
        );
      }
    }

    for (const delCouponId of this.deletedCouponIds) {
      try {
        await this.ticketsService.deleteCoupon(delCouponId);
      } catch (err) {
        console.warn('Could not delete coupon:', delCouponId, err);
      }
    }
    this.deletedCouponIds = [];

    for (const c of this.couponRows()) {
      if (!c.code.trim()) continue;
      if (c.id) {
        await this.ticketsService.updateCoupon(
          c.id,
          {
            code: c.code.trim().toUpperCase(),
            type: c.type,
            value: c.value,
            ticket_sku: c.ticket_sku || null,
            max_uses: c.max_uses,
            is_active: c.is_active,
          },
          userId
        );
      } else {
        try {
          await this.ticketsService.createCoupon(
            {
              event_id: eventId,
              code: c.code.trim().toUpperCase(),
              type: c.type,
              value: c.value,
              ticket_sku: c.ticket_sku || null,
              max_uses: c.max_uses,
              is_active: c.is_active,
            },
            userId
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : `No se pudo crear el cupón ${c.code}`;
          this.toast.warning('Aviso de cupón', msg);
        }
      }
    }
  }
}
