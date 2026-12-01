import {
  Component,
  OnInit,
  inject,
  signal,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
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
  VenueWithConfigurations,
  CouponType,
} from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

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

export interface VenueSelectOption {
  key: string;
  venueId: string;
  configId: string;
  label: string;
  capacity: number;
  venue: VenueWithConfigurations;
}

const DEFAULT_FLYER_PREVIEW =
  'https://lh3.googleusercontent.com/aida/ALJJyrAYyM9noYSfd43JFLqIr_t9BgygAppvMU9ZFJxAVmaO-HQrH0nyAJNvm911xBQ8sVWN5xnWFLKdKbzINZ8Aw_DcRlFMvtNN2SFXnrNzeeNWVV9F2UOM14x4m6x_r-8j5YAHmYsRD84Uj9NdJbYLtx4li_1biZzHQXdsovuFQfWZqsjariN3KH8fhQwP17UNKY0_1FIebS5zyOp1AYFvGaaVdwS0QsPMIn0p9TzxDsthKZjTAfb-2rQVjg';

@Component({
  selector: 'app-event-form',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    SpinnerComponent,
    EventAddressPickerComponent,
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
                ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'"
            >
              <span>{{ currentStatus() === 'published' ? 'Publicado' : 'Borrador' }}</span>
            </span>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <a routerLink="/events" class="hover:underline">Eventos</a> / {{ isEditMode() ? 'Editar Evento' : 'Nuevo Evento' }}
            </span>
          </div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Configurar Evento y Boletos
          </h1>
        </div>

        <div class="flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            [disabled]="isSubmitting()"
            (click)="saveEvent('draft')"
            class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors disabled:opacity-50"
          >
            <tf-spinner *ngIf="isSubmitting() && savingTarget() === 'draft'" size="sm"></tf-spinner>
            <span>Guardar Borrador</span>
          </button>

          <button
            id="publish-event-btn"
            type="button"
            [disabled]="isSubmitting()"
            (click)="saveEvent('published')"
            class="hidden lg:inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-50"
          >
            <tf-spinner *ngIf="isSubmitting() && savingTarget() === 'published'" size="sm"></tf-spinner>
            <span>Publicar Evento</span>
          </button>
        </div>
      </div>

      <!-- Missing Artist Profile Alert -->
      <div
        *ngIf="!isLoading() && !artistId"
        class="p-5 rounded-xl bg-light-tertiary-container text-light-on-tertiary-container border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <p class="font-label text-label-lg flex items-center gap-2">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span>Completa tu perfil de artista para publicar</span>
          </p>
          <p class="font-body text-body-sm mt-0.5">
            Puedes explorar y preconfigurar las localidades aquí, pero necesitas un perfil de artista activo para guardar en base de datos.
          </p>
        </div>
        <a
          routerLink="/artist/profile"
          class="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
        >
          Ir a Mi Perfil
        </a>
      </div>

      <!-- Error Banner -->
      <div
        *ngIf="errorMessage()"
        class="p-4 rounded-xl bg-light-error-container text-light-on-error-container border border-light-error/30 font-body text-body-sm flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5">
          <i class="fa-solid fa-circle-exclamation"></i>
          <span>{{ errorMessage() }}</span>
        </div>
        <button type="button" (click)="errorMessage.set(null)" class="font-label text-label-sm underline">
          Cerrar
        </button>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-20 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Cargando configuración del evento...
        </p>
      </div>

      <ng-container *ngIf="!isLoading()">
        <!-- 1. Event Details & Flyer -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              1. Información del Evento y Recinto
            </h2>
            <button
              type="button"
              (click)="showAdvancedLocation.set(!showAdvancedLocation())"
              class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1.5"
            >
              <i class="fa-solid fa-map-location-dot text-xs"></i>
              <span>{{ showAdvancedLocation() ? 'Ocultar mapa y sinopsis' : 'Dirección, mapa y sinopsis' }}</span>
            </button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div class="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label class="sm:col-span-2 flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre del evento</span>
                <input
                  type="text"
                  [(ngModel)]="eventName"
                  name="eventName"
                  placeholder="Noche Acústica Roma"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Fecha y hora del show</span>
                <input
                  type="datetime-local"
                  [(ngModel)]="eventDateInput"
                  name="eventDateInput"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Apertura de puertas</span>
                <input
                  type="time"
                  [(ngModel)]="doorsOpenTime"
                  name="doorsOpenTime"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Recinto (Sede)</span>
                <select
                  *ngIf="venueOptions().length > 0"
                  [ngModel]="selectedVenueOptionKey()"
                  (ngModelChange)="onVenueOptionChange($event)"
                  name="venueOption"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                >
                  <option *ngFor="let opt of venueOptions()" [value]="opt.key">
                    {{ opt.label }}
                  </option>
                </select>
                <select
                  *ngIf="venueOptions().length === 0"
                  name="venueFallback"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                >
                  <option>Bajo Circuito · CDMX (120 aforo)</option>
                  <option>Foro Indie Rocks! · CDMX (650 aforo)</option>
                  <option>Café Iguana · Monterrey (300 aforo)</option>
                </select>
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Categoría</span>
                <select
                  *ngIf="eventTypes().length > 0"
                  [(ngModel)]="selectedEventTypeId"
                  name="eventTypeId"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                >
                  <option *ngFor="let t of eventTypes()" [value]="t.id">
                    {{ t.name }}
                  </option>
                </select>
                <select
                  *ngIf="eventTypes().length === 0"
                  name="categoryFallback"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary font-body text-body-sm"
                >
                  <option>Música</option>
                  <option>Stand Up</option>
                  <option>Teatro</option>
                  <option>Charlas</option>
                </select>
              </label>
            </div>

            <!-- Flyer Preview & Hidden File Input -->
            <div class="lg:col-span-4 flex flex-col gap-2">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Flyer del evento</span>
              <div class="relative rounded-lg overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
                <img
                  [src]="previewFlyerUrl() || defaultFlyerUrl"
                  alt="Vista previa del flyer"
                  class="w-full h-44 object-cover"
                />
                <input
                  #flyerInput
                  type="file"
                  accept="image/*"
                  class="hidden"
                  (change)="onFlyerFilePicked($event)"
                />
                <button
                  type="button"
                  (click)="triggerFlyerPicker()"
                  class="absolute bottom-3 right-3 px-3 py-1.5 rounded-md bg-light-inverse-surface/85 text-light-inverse-on-surface font-label text-label-sm hover:bg-light-inverse-surface transition-colors"
                >
                  <i class="fa-solid fa-camera mr-1" aria-hidden="true"></i>
                  <span>Cambiar flyer</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Optional Collapsible Drawer: Description + Interactive Map & Address -->
          <div
            *ngIf="showAdvancedLocation()"
            class="pt-4 mt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-gutter-md"
          >
            <label class="flex flex-col gap-1.5">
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

            <div>
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface block mb-2">
                Dirección física y geolocalización en mapa
              </span>
              <app-event-address-picker
                [initialAddress]="eventAddress"
                [initialLat]="eventLat"
                [initialLng]="eventLng"
                [selectedVenue]="selectedVenueData()"
                (addressChange)="onAddressChanged($event)"
                (coordinatesChange)="onCoordinatesChanged($event)"
              ></app-event-address-picker>
            </div>
          </div>
        </section>

        <!-- 2. Ticket Types (SKU, Stock, Price, 20% Commission & Net Payout) -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                2. Localidades y Precios (SKU)
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                El comprador paga el precio exacto; la comisión del {{ Math.round(commissionRate() * 100) }}% se descuenta de tu liquidación neta.
              </p>
            </div>

            <button
              id="add-tier-btn"
              type="button"
              (click)="addSkuRow()"
              class="shrink-0 inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary px-5 py-2.5 rounded-md font-label text-label-lg hover:opacity-90 transition-colors"
            >
              <i class="fa-solid fa-plus text-sm" aria-hidden="true"></i>
              <span>Agregar Localidad</span>
            </button>
          </div>

          <div id="sku-list" class="flex flex-col gap-gutter-md">
            <div
              *ngFor="let row of skuRows(); let idx = index"
              class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end"
            >
              <label class="md:col-span-3 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Localidad</span>
                <input
                  type="text"
                  [(ngModel)]="row.name"
                  [name]="'skuName_' + idx"
                  (blur)="autoFillSkuIfEmpty(row, idx)"
                  placeholder="Acceso General"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm"
                />
              </label>

              <label class="md:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SKU</span>
                <input
                  type="text"
                  [(ngModel)]="row.sku"
                  [name]="'skuCode_' + idx"
                  placeholder="SKU-GEN-01"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md uppercase"
                />
              </label>

              <label class="md:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Stock</span>
                <input
                  type="number"
                  [(ngModel)]="row.stock"
                  [name]="'skuStock_' + idx"
                  min="1"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md tabular-nums"
                />
              </label>

              <label class="md:col-span-2 flex flex-col gap-1">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Precio (USD)</span>
                <input
                  type="number"
                  [(ngModel)]="row.price"
                  [name]="'skuPrice_' + idx"
                  min="0"
                  step="1"
                  class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md tabular-nums"
                />
              </label>

              <div class="md:col-span-3 flex items-center gap-2">
                <div class="flex-1 bg-light-primary-container/60 dark:bg-dark-primary-container/50 rounded-md px-3.5 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span class="font-label text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container block">
                      Neto artista ({{ Math.round((1 - commissionRate()) * 100) }}%)
                    </span>
                    <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Comisión: -\${{ calcCommission(row.price).toFixed(2) }}
                    </span>
                  </div>
                  <span class="font-mono text-mono-md font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                    \${{ calcNet(row.price).toFixed(2) }}
                  </span>
                </div>

                <button
                  *ngIf="skuRows().length > 1 && !(row.sold && row.sold > 0)"
                  type="button"
                  (click)="removeSkuRow(idx, row)"
                  aria-label="Eliminar localidad"
                  class="w-9 h-9 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors shrink-0"
                >
                  <i class="fa-solid fa-trash-can text-xs"></i>
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. Discount Coupons -->
        <section class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                3. Cupones de Descuento
              </h2>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Crea códigos de cortesía, porcentaje o monto fijo limitados por SKU y usos máximos.
              </p>
            </div>

            <button
              type="button"
              (click)="showNewCouponForm.set(!showNewCouponForm())"
              class="self-start sm:self-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors"
            >
              <i class="fa-solid text-xs" [ngClass]="showNewCouponForm() ? 'fa-xmark' : 'fa-plus'"></i>
              <span>{{ showNewCouponForm() ? 'Cancelar' : 'Nuevo Cupón' }}</span>
            </button>
          </div>

          <!-- Inline New Coupon Creator -->
          <div
            *ngIf="showNewCouponForm()"
            class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-gutter-md items-end"
          >
            <label class="lg:col-span-3 flex flex-col gap-1">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Código</span>
              <input
                type="text"
                [(ngModel)]="newCoupon.code"
                name="newCouponCode"
                placeholder="ACUSTICO15"
                class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md uppercase"
              />
            </label>

            <label class="lg:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Tipo</span>
              <select
                [(ngModel)]="newCoupon.type"
                name="newCouponType"
                class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm"
              >
                <option value="percentage">Porcentaje (%)</option>
                <option value="courtesy">Cortesía (100%)</option>
                <option value="fixed">Monto fijo ($)</option>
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
                class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md disabled:opacity-50"
              />
            </label>

            <label class="lg:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SKU (opcional)</span>
              <select
                [(ngModel)]="newCoupon.ticket_sku"
                name="newCouponSku"
                class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm"
              >
                <option [ngValue]="null">Todas las localidades</option>
                <option *ngFor="let r of skuRows()" [ngValue]="r.sku">{{ r.sku }}</option>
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
                class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md"
              />
            </label>

            <div class="lg:col-span-2 flex items-center justify-end">
              <button
                type="button"
                (click)="addCouponRow()"
                class="w-full inline-flex items-center justify-center px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-colors"
              >
                Agregar
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div
              *ngFor="let c of couponRows(); let cIdx = index"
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
                      : 'bg-light-tertiary-container text-light-on-tertiary-container'"
                  >
                    <span>{{ formatCouponBadge(c) }}</span>
                  </span>
                </div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ c.ticket_sku ? ('Aplica a ' + c.ticket_sku) : 'Todas las localidades' }} · {{ c.uses_count }} / {{ c.max_uses ?? '∞' }} usos
                </p>
              </div>
              <div class="flex items-center gap-2">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ c.is_active ? 'Activo' : 'Inactivo' }}
                </span>
                <button
                  type="button"
                  (click)="removeCouponRow(cIdx, c)"
                  aria-label="Eliminar cupón"
                  class="w-7 h-7 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error transition-colors"
                >
                  <i class="fa-solid fa-xmark text-xs"></i>
                </button>
              </div>
            </div>
          </div>
        </section>
      </ng-container>
    </div>
  `,
})
export class EventFormComponent implements OnInit {
  @ViewChild('flyerInput') flyerInput?: ElementRef<HTMLInputElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly eventsService = inject(EventsService);
  private readonly artistsService = inject(ArtistsService);
  private readonly venuesService = inject(VenuesService);
  private readonly ticketsService = inject(TicketsService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly Math = Math;
  readonly defaultFlyerUrl = DEFAULT_FLYER_PREVIEW;

  readonly isLoading = signal(true);
  readonly isSubmitting = signal(false);
  readonly savingTarget = signal<EventStatus>('draft');
  readonly errorMessage = signal<string | null>(null);
  readonly isEditMode = signal(false);
  readonly currentStatus = signal<EventStatus>('draft');
  readonly previewFlyerUrl = signal<string | null>(DEFAULT_FLYER_PREVIEW);
  readonly selectedVenueData = signal<VenueWithConfigurations | null>(null);
  readonly showAdvancedLocation = signal(false);
  readonly showNewCouponForm = signal(false);
  readonly commissionRate = signal(0.20);

  readonly eventTypes = signal<EventType[]>([]);
  readonly venueOptions = signal<VenueSelectOption[]>([]);
  readonly selectedVenueOptionKey = signal<string>('');

  // Form model fields (initialized with prototype defaults for instant creation)
  eventName = 'Noche Acústica Roma';
  eventDateInput = '2026-12-26T21:00';
  doorsOpenTime = '20:00';
  selectedEventTypeId = '';
  selectedVenueId = '';
  selectedConfigId = '';
  eventDescription = '';
  eventAddress = '';
  eventLat: number | null = null;
  eventLng: number | null = null;
  eventDurationMinutes = 120;
  eventShared = false;

  artistId: string | null = null;
  eventId: string | null = null;
  selectedFlyerFile: File | null = null;
  private deletedTierIds: string[] = [];
  private deletedCouponIds: string[] = [];

  // 2. Ticket Types (SKU Rows)
  readonly skuRows = signal<SkuTierRow[]>([
    {
      name: 'Acceso General',
      sku: 'SKU-GEN-01',
      stock: 80,
      price: 25,
    },
    {
      name: 'Mesa Acústica VIP',
      sku: 'SKU-VIP-02',
      stock: 40,
      price: 45,
    },
  ]);

  // 3. Coupons
  readonly couponRows = signal<CouponRow[]>([
    {
      code: 'ACUSTICO15',
      type: 'percentage',
      value: 15,
      ticket_sku: 'SKU-GEN-01',
      max_uses: 50,
      uses_count: 0,
      is_active: true,
    },
    {
      code: 'PRENSA100',
      type: 'courtesy',
      value: null,
      ticket_sku: null,
      max_uses: 10,
      uses_count: 2,
      is_active: true,
    },
  ]);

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
    ticket_sku: 'SKU-GEN-01',
    max_uses: 50,
  };

  async ngOnInit(): Promise<void> {
    await this.initData();
  }

  private async initData(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.authService.user();
      const [profile, types, venues, rate] = await Promise.all([
        user ? this.artistsService.getMyArtistProfile(user.id).catch(() => null) : Promise.resolve(null),
        this.eventsService.getEventTypes().catch(() => []),
        this.venuesService.getVenues().catch(() => []),
        this.ticketsService.getCommissionRate().catch(() => 0.20),
      ]);

      if (profile) {
        this.artistId = profile.id;
      }
      this.commissionRate.set(rate || 0.20);
      this.eventTypes.set(types);
      if (types.length > 0) {
        this.selectedEventTypeId = types[0].id;
      }

      // Build venue options list combining venue + configurations
      const options: VenueSelectOption[] = [];
      for (const v of venues) {
        const configs = v.venue_configurations || [];
        if (configs.length > 0) {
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
      }
      this.venueOptions.set(options);

      if (options.length > 0) {
        this.applyVenueOption(options[0]);
      }

      const id = this.route.snapshot.paramMap.get('id');
      if (id && id !== 'new') {
        this.eventId = id;
        this.isEditMode.set(true);
        await this.loadEvent(id);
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

    if (event.event_date) {
      this.eventDateInput = this.formatDatetimeForInput(event.event_date);
    }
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

    if (event.flyer_url) {
      this.previewFlyerUrl.set(event.flyer_url);
    }

    if (event.ticket_types && event.ticket_types.length > 0) {
      this.skuRows.set(
        event.ticket_types.map((t) => ({
          id: t.id,
          name: t.name,
          sku: t.sku,
          stock: t.stock,
          price: Number(t.price),
          sold: t.sold,
        }))
      );
    }

    if (event.coupons && event.coupons.length > 0) {
      this.couponRows.set(
        event.coupons.map((c) => ({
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
    }
  }

  private formatDatetimeForInput(dateStr: string): string {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '2026-12-26T21:00';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  onVenueOptionChange(optionKey: string): void {
    const found = this.venueOptions().find((o) => o.key === optionKey);
    if (found) {
      this.applyVenueOption(found);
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
    this.flyerInput?.nativeElement.click();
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

  // ---------------------------------------------------------------------------
  // 2. SKU Rows & Live 20% Commission Calculation
  // ---------------------------------------------------------------------------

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
        name: `Localidad ${nextIdx}`,
        sku: `SKU-LOC-${numStr}`,
        stock: 50,
        price: 30,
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

  // ---------------------------------------------------------------------------
  // 3. Coupons Management
  // ---------------------------------------------------------------------------

  formatCouponBadge(c: CouponRow): string {
    if (c.type === 'courtesy') return 'Cortesía';
    if (c.type === 'bogo') return '2x1';
    if (c.type === 'fixed') return `$${c.value ?? 0} OFF`;
    return `${c.value ?? 0}% OFF`;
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
      ticket_sku: this.skuRows()[0]?.sku || null,
      max_uses: 50,
    };
    this.showNewCouponForm.set(false);
  }

  removeCouponRow(index: number, c: CouponRow): void {
    if (c.id) {
      this.deletedCouponIds.push(c.id);
    }
    this.couponRows.update((list) => list.filter((_, i) => i !== index));
  }

  // ---------------------------------------------------------------------------
  // Save Event + Ticket Types + Coupons
  // ---------------------------------------------------------------------------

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

    if (!this.artistId) {
      this.toast.info(
        'Perfil de Artista Requerido',
        'Configura primero tu perfil de artista para guardar el evento en tu cuenta.'
      );
      return;
    }

    if (!this.eventName.trim()) {
      this.errorMessage.set('El nombre del evento es obligatorio.');
      return;
    }

    if (!this.selectedVenueId || !this.selectedConfigId || !this.selectedEventTypeId) {
      this.errorMessage.set('Verifica que exista un recinto y una categoría seleccionados.');
      return;
    }

    this.isSubmitting.set(true);
    this.savingTarget.set(targetStatus);
    this.errorMessage.set(null);

    const userId = this.authService.user()?.id;
    const parsedDate = new Date(this.eventDateInput);
    const eventDateIso = !isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date('2026-12-26T21:00:00').toISOString();
    const doorsOpenIso = this.buildDoorsOpenIso(eventDateIso, this.doorsOpenTime);

    const dto: UpsertEventDto = {
      artist_id: this.artistId,
      name: this.eventName.trim(),
      description: this.eventDescription.trim() || null,
      event_type_id: this.selectedEventTypeId,
      venue_id: this.selectedVenueId,
      venue_configuration_id: this.selectedConfigId,
      address: this.eventAddress?.trim() || null,
      latitude: this.eventLat,
      longitude: this.eventLng,
      event_date: eventDateIso,
      doors_open: doorsOpenIso,
      duration_minutes: this.eventDurationMinutes || 120,
      shared: this.eventShared,
      status: targetStatus,
      flyer_url: this.previewFlyerUrl(),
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

      if (savedEventId) {
        await this.syncTicketTypesAndCoupons(savedEventId, userId);
      }

      this.currentStatus.set(targetStatus);
      this.toast.success(
        targetStatus === 'published' ? 'Evento publicado' : 'Borrador guardado',
        targetStatus === 'published'
          ? 'El evento, sus localidades y cupones ya están publicados.'
          : 'El borrador del evento y sus localidades fueron guardados.'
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
    // 1. Delete removed ticket types
    for (const delId of this.deletedTierIds) {
      try {
        await this.ticketsService.deleteTicketType(delId);
      } catch {
        // ignore if tickets were already sold
      }
    }
    this.deletedTierIds = [];

    // 2. Upsert current SKU rows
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

    // 3. Delete removed coupons
    for (const delCouponId of this.deletedCouponIds) {
      try {
        await this.ticketsService.deleteCoupon(delCouponId);
      } catch {
        // ignore
      }
    }
    this.deletedCouponIds = [];

    // 4. Upsert coupons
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
        } catch {
          // ignore duplicate coupon code error if already existed
        }
      }
    }
  }
}
