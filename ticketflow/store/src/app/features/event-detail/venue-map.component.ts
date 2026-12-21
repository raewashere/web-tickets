// store/src/app/features/event-detail/venue-map.component.ts
// Embeds an interactive OpenStreetMap map at the event's venue location.
// Uses Leaflet (loaded dynamically, no API key required).
// Shows a pin at the venue coordinates with a popup, and a link to Google Maps.

import {
  Component,
  OnDestroy,
  AfterViewInit,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  viewChild
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { reportWarn } from '@ticketflow/data-access';

// Minimal Leaflet typings
interface LeafletMap {
  setView: (c: [number, number], z: number) => LeafletMap;
  remove: () => void;
}
interface LeafletStatic {
  map: (el: HTMLElement, opts?: object) => LeafletMap;
  tileLayer: (url: string, opts?: object) => { addTo: (m: LeafletMap) => void };
  marker: (latlng: [number, number], opts?: object) => {
    addTo: (m: LeafletMap) => { bindPopup: (html: string) => { openPopup: () => void } };
  };
}
declare global { interface Window { L?: LeafletStatic; } }

@Component({
  selector: 'store-venue-map',
  standalone: true,
  imports: [],
  template: `
    <div class="flex flex-col gap-gutter-sm">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
          <i class="fa-solid fa-map-location-dot text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Ubicación del Recinto
        </h3>
        @if (lat() && lng()) {
          <a
            [href]="'https://www.google.com/maps/dir/?api=1&destination=' + lat() + ',' + lng()"
            target="_blank"
            rel="noopener noreferrer"
            class="font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1.5"
            >
            Cómo llegar <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
          </a>
        }
      </div>
    
      <!-- Map -->
      <div
        #mapEl
        class="w-full h-56 rounded-lg overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant shadow-sm bg-light-surface dark:bg-dark-surface-container-low"
      ></div>
    
      <!-- Venue name -->
      @if (venueName(); as name) {
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5">
          <i class="fa-solid fa-location-dot text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
          <span>{{ name }}</span>
        </p>
      }
    </div>
    `,
})
export class VenueMapComponent implements AfterViewInit, OnDestroy {
  readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('mapEl');

  readonly lat = input.required<number>();
  readonly lng = input.required<number>();
  readonly venueName = input<string>();

  private readonly platformId = inject(PLATFORM_ID);
  private map: LeafletMap | null = null;

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId) && this.lat() && this.lng()) {
      this.loadAndInit();
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private async loadAndInit(): Promise<void> {
    await this.loadLeaflet();
    this.initMap();
  }

  private loadLeaflet(): Promise<void> {
    const TIMEOUT_MS = 12_000;
    return new Promise((resolve) => {
      if (window.L) { resolve(); return; }
      // CSS
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
      // JS
      const existing = document.getElementById('leaflet-js') as HTMLScriptElement | null;
      if (existing) {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          reportWarn('Existing Leaflet script load timed out', {
            operation: 'venueMap.loadLeaflet',
            timeoutMs: TIMEOUT_MS,
          });
          resolve();
        }, TIMEOUT_MS);
        existing.addEventListener('load', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve();
        }, { once: true });
        existing.addEventListener('error', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reportWarn('Existing Leaflet script failed to load', {
            operation: 'venueMap.loadLeaflet',
          });
          resolve();
        }, { once: true });
        return;
      }

      const s = document.createElement('script');
      s.id = 'leaflet-js';
      s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      let settled = false;
      const cleanup = (removeNode: boolean) => {
        clearTimeout(timer);
        s.onload = null;
        s.onerror = null;
        if (removeNode) s.remove();
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reportWarn('Leaflet script load timed out', {
          operation: 'venueMap.loadLeaflet',
          timeoutMs: TIMEOUT_MS,
        });
        resolve();
      }, TIMEOUT_MS);
      s.onload = () => {
        if (settled) return;
        settled = true;
        cleanup(false);
        resolve();
      };
      s.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reportWarn('Leaflet script failed to load', {
          operation: 'venueMap.loadLeaflet',
        });
        resolve();
      };
      document.head.appendChild(s);
    });
  }

  private initMap(): void {
    const L = window.L;
    const mapEl = this.mapEl();
    if (!L || !mapEl?.nativeElement) return;

    const lat = this.lat();
    const lng = this.lng();
    this.map = L.map(mapEl.nativeElement).setView([lat, lng], 15);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(this.map);

    // Fix default Leaflet icon paths
    try {
      const LAny = L as any;
      if (LAny.Icon?.Default?.mergeOptions) {
        LAny.Icon.Default.mergeOptions({
          iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
          iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
          shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
        });
      }
    } catch (err) {
      reportWarn('Failed to override Leaflet default icon paths', {
        operation: 'venueMap.initMap',
      }, err);
    }

    const markerOptions: Record<string, unknown> = {};
    try {
      const LAny = L as any;
      if (typeof LAny.divIcon === 'function') {
        markerOptions['icon'] = LAny.divIcon({
          className: 'tf-store-marker-pin',
          html: `
            <div style="
              width: 32px;
              height: 32px;
              background-color: #210B2C;
              border: 2.5px solid #FFFFFF;
              border-radius: 50% 50% 50% 0;
              transform: rotate(-45deg);
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
            ">
              <i class="fa-solid fa-location-dot" style="transform: rotate(45deg); color: #FFFFFF; font-size: 14px;"></i>
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 32],
          popupAnchor: [0, -32],
        });
      }
    } catch (err) {
      reportWarn('Failed to create custom Leaflet marker pin; using default', {
        operation: 'venueMap.initMap',
      }, err);
    }

    L.marker([lat, lng], markerOptions)
      .addTo(this.map)
      .bindPopup(`<strong>${this.venueName() ?? 'Recinto'}</strong>`)
      .openPopup();
  }
}
