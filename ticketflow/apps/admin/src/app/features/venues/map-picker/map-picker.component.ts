// apps/admin/src/app/features/venues/map-picker/map-picker.component.ts
// Interactive map picker using OpenStreetMap + Leaflet (no API key required).
// The user can click anywhere on the map to set latitude/longitude,
// or drag the marker to fine-tune the position.
// Outputs: { lat: number, lng: number } via (coordinatesChanged) EventEmitter.

import {
  Component,
  OnInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  ElementRef,
  AfterViewInit,
  PLATFORM_ID,
  inject,
  input,
  output,
  viewChild
} from '@angular/core';
import { isPlatformBrowser, DecimalPipe } from '@angular/common';

export interface MapCoordinates {
  lat: number;
  lng: number;
}

// Minimal Leaflet type declarations (avoid full @types/leaflet dependency)
interface LeafletMap {
  setView: (center: [number, number], zoom: number) => LeafletMap;
  on: (event: string, handler: (e: LeafletEvent) => void) => void;
  remove: () => void;
}
interface LeafletMarker {
  setLatLng: (latlng: [number, number]) => LeafletMarker;
  addTo: (map: LeafletMap) => LeafletMarker;
  on: (event: string, handler: (e: LeafletEvent) => void) => void;
  getLatLng: () => { lat: number; lng: number };
}
interface LeafletEvent {
  latlng: { lat: number; lng: number };
  target: LeafletMarker;
}
interface LeafletStatic {
  map: (el: HTMLElement, opts?: object) => LeafletMap;
  tileLayer: (url: string, opts?: object) => { addTo: (m: LeafletMap) => void };
  marker: (latlng: [number, number], opts?: object) => LeafletMarker;
  icon: (opts: object) => unknown;
}

declare global {
  interface Window { L?: LeafletStatic; }
}

@Component({
  selector: 'admin-map-picker',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="space-y-3">
      <!-- Instructions -->
      <p class="text-xs text-dark/60">
        Haz clic en el mapa para colocar el marcador, o arrástralo para ajustar la posición.
      </p>
    
      <!-- Map container -->
      <div
        #mapContainer
        class="w-full h-72 rounded-2xl overflow-hidden border border-dark/20 shadow-inner bg-dark/5"
        [class.opacity-50]="!mapReady()"
      ></div>
    
      <!-- Coordinates display -->
      @if (currentLat !== null && currentLng !== null) {
        <div
          class="flex items-center gap-3 p-3 rounded-xl bg-accent/10 border border-accent/30 text-xs text-dark"
          >
          <i class="fa-solid fa-location-dot text-primary text-sm"></i>
          <span>
            Lat: <strong class="font-mono">{{ currentLat | number:'1.5-6' }}</strong>
            &nbsp;·&nbsp;
            Lng: <strong class="font-mono">{{ currentLng | number:'1.5-6' }}</strong>
          </span>
          <a
            [href]="'https://www.google.com/maps?q=' + currentLat + ',' + currentLng"
            target="_blank"
            rel="noopener noreferrer"
            class="ml-auto font-bold text-dark hover:underline"
            >
            Ver en Google Maps ↗
          </a>
        </div>
      }
    
      <!-- Loading state -->
      @if (!mapReady()) {
        <p class="text-xs text-dark/50 text-center">Cargando mapa...</p>
      }
    </div>
    `,
})
export class MapPickerComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {
  readonly mapContainer = viewChild.required<ElementRef<HTMLElement>>('mapContainer');

  /** Initial coordinates (e.g. from existing venue) */
  readonly lat = input<number | null>(null);
  readonly lng = input<number | null>(null);

  /** Emits whenever the user changes the marker position */
  readonly coordinatesChanged = output<MapCoordinates>();

  private readonly platformId = inject(PLATFORM_ID);

  private map: LeafletMap | null = null;
  private marker: LeafletMarker | null = null;
  private leafletLoaded = false;

  currentLat: number | null = null;
  currentLng: number | null = null;

  // Simple signal-like pattern without Angular signals for compat
  private _mapReady = false;
  mapReady(): boolean { return this._mapReady; }

  private readonly DEFAULT_LAT = 19.4326; // CDMX
  private readonly DEFAULT_LNG = -99.1332;
  private readonly DEFAULT_ZOOM = 10;

  ngOnInit(): void {
    this.currentLat = this.lat();
    this.currentLng = this.lng();
  }

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadLeafletAndInit();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['lat'] || changes['lng']) && this.map && this.marker) {
      const newLat = this.lat() ?? this.DEFAULT_LAT;
      const newLng = this.lng() ?? this.DEFAULT_LNG;
      this.marker.setLatLng([newLat, newLng]);
      this.currentLat = newLat;
      this.currentLng = newLng;
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  // ---------------------------------------------------------------------------
  // Leaflet setup
  // ---------------------------------------------------------------------------

  private async loadLeafletAndInit(): Promise<void> {
    if (!this.leafletLoaded) {
      await this.loadLeafletScript();
      this.loadLeafletCss();
      this.leafletLoaded = true;
    }
    this.initMap();
  }

  private loadLeafletScript(): Promise<void> {
    const TIMEOUT_MS = 12_000;
    return new Promise((resolve, reject) => {
      if (window.L) { resolve(); return; }
      const existing = document.getElementById('leaflet-js');
      if (existing) {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error('Leaflet script load timed out'));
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
          reject(new Error('Failed to load Leaflet'));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      let settled = false;
      const cleanup = (removeNode: boolean) => {
        clearTimeout(timer);
        script.onload = null;
        script.onerror = null;
        if (removeNode) script.remove();
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reject(new Error('Leaflet script load timed out'));
      }, TIMEOUT_MS);
      script.onload = () => {
        if (settled) return;
        settled = true;
        cleanup(false);
        resolve();
      };
      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reject(new Error('Failed to load Leaflet'));
      };
      document.head.appendChild(script);
    });
  }

  private loadLeafletCss(): void {
    if (document.getElementById('leaflet-css')) return;
    const link  = document.createElement('link');
    link.id     = 'leaflet-css';
    link.rel    = 'stylesheet';
    link.href   = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }

  private initMap(): void {
    const mapContainer = this.mapContainer();
    if (!window.L || !mapContainer?.nativeElement) return;
    const L = window.L;

    const centerLat = this.lat() ?? this.DEFAULT_LAT;
    const centerLng = this.lng() ?? this.DEFAULT_LNG;
    const zoom      = this.lat() ? 15 : this.DEFAULT_ZOOM;

    // Create map
    this.map = L.map(mapContainer.nativeElement, {
      center: [centerLat, centerLng] as unknown as undefined,
      zoom: zoom as unknown as undefined,
    });
    this.map.setView([centerLat, centerLng], zoom);

    // OpenStreetMap official tile URL (no {s} subdomain, no API key required)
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
    } catch {
      // ignore
    }

    // Draggable custom pin marker
    const markerOptions: Record<string, unknown> = { draggable: true };
    try {
      const LAny = L as any;
      if (typeof LAny.divIcon === 'function') {
        markerOptions['icon'] = LAny.divIcon({
          className: 'tf-leaflet-marker-pin',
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
              cursor: pointer;
            ">
              <i class="fa-solid fa-location-dot" style="transform: rotate(45deg); color: #FFFFFF; font-size: 14px;"></i>
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 32],
          popupAnchor: [0, -32],
        });
      }
    } catch {
      // fallback to default
    }

    // Draggable marker
    this.marker = L.marker([centerLat, centerLng], markerOptions).addTo(this.map);

    // Click on map → move marker
    this.map.on('click', (e: LeafletEvent) => {
      const { lat, lng } = e.latlng;
      this.marker!.setLatLng([lat, lng]);
      this.emitChange(lat, lng);
    });

    // Drag marker → update
    this.marker.on('dragend', (e: LeafletEvent) => {
      const { lat, lng } = e.target.getLatLng();
      this.emitChange(lat, lng);
    });

    // Emit initial coords if provided
    const latValue = this.lat();
    const lngValue = this.lng();
    if (latValue && lngValue) {
      this.emitChange(latValue, lngValue);
    }

    this._mapReady = true;
  }

  private emitChange(lat: number, lng: number): void {
    this.currentLat = Math.round(lat * 1_000_000) / 1_000_000;
    this.currentLng = Math.round(lng * 1_000_000) / 1_000_000;
    this.coordinatesChanged.emit({ lat: this.currentLat, lng: this.currentLng });
  }
}
