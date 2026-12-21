import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  effect,
  ElementRef,
  PLATFORM_ID,
  viewChild
} from '@angular/core';
import { isPlatformBrowser, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  AccessControlService,
  ValidationResponse,
  CheckInStats,
  ValidationLog,
} from './access-control.service';
import {
  OfflineAccessCacheService,
  OfflineCacheSummary,
} from './offline-access-cache.service';
import type { Event } from '@ticketflow/models';
import { AuthService, SupabaseService } from '@ticketflow/data-access';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
    };
  }
}

type EventWithVenue = Event & { venues?: { name?: string } | null };

interface DisplayLogEntry {
  id: string;
  state: 'valid' | 'used' | 'invalid';
  title: string;
  subtitle: string;
  relativeTime: string;
  offline: boolean;
}

@Component({
  selector: 'app-access-control',
  standalone: true,
  imports: [FormsModule, RouterModule, SpinnerComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Top Header & Event Selector -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div>
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Control de Acceso QR
            </h1>
            <span
              id="network-status-badge"
              role="status"
              aria-live="polite"
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm border transition-colors duration-state-change"
              [ngClass]="
                offlineCache.isOnline()
                  ? 'bg-light-tertiary-container text-light-on-tertiary-container border-light-tertiary/40 dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container dark:border-dark-tertiary/40'
                  : 'bg-light-error-container text-light-on-error-container border-light-error/40 dark:bg-dark-error-container dark:text-dark-on-error-container dark:border-dark-error/40'
              "
              >
              <i
                class="fa-solid text-xs"
                [ngClass]="offlineCache.isOnline() ? 'fa-wifi' : 'fa-plug-circle-xmark'"
                aria-hidden="true"
              ></i>
              <span>{{ offlineCache.isOnline() ? 'En línea' : 'Sin conexión' }}</span>
            </span>
          </div>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Valida boletos en puerta en tiempo real o en modo offline.
          </p>
        </div>
    
        @if (!isLoading() && events().length > 0) {
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <!-- Selector (Admin/Artist, or Doorman assigned to multiple events) -->
            @if (!isDoormanMode() || events().length > 1) {
              <select
                aria-label="Seleccionar evento activo"
                [ngModel]="selectedEventId()"
                (ngModelChange)="onEventChanged($event)"
                class="px-3.5 py-2.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant font-label text-label-lg focus:outline-none focus:ring-2 focus:ring-light-primary"
                >
                @for (ev of events(); track ev) {
                  <option [value]="ev.id">
                    {{ formatEventOption(ev) }}
                  </option>
                }
              </select>
            }
            <!-- Assigned Event Pill (Doorman with a single assigned event) -->
            @if (isDoormanMode() && events().length === 1 && selectedEvent(); as assignedEv) {
              <div
                class="px-3.5 py-2.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant font-label text-label-lg"
                >
                {{ formatEventOption(assignedEv) }}
              </div>
            }
            <button
              type="button"
              (click)="refreshStatsAndLogs()"
              aria-label="Actualizar estadísticas"
              class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
              >
              <i class="fa-solid fa-rotate text-sm" aria-hidden="true"></i>
            </button>
          </div>
        }
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando eventos disponibles para control de acceso...
          </p>
        </div>
      }
    
      <!-- Empty State: No Published Events -->
      @if (!isLoading() && events().length === 0) {
        <div
          class="py-16 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center gap-4"
          >
          <div class="w-16 h-16 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center text-2xl">
            <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
          </div>
          <div class="space-y-1 max-w-md">
            <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {{ isDoormanMode() ? 'Sin evento asignado' : 'No tienes eventos activos' }}
            </h2>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ isDoormanMode()
              ? 'Solicita al organizador que te asigne como portero de un evento publicado.'
              : 'Publica un evento primero para habilitar el escáner QR en puerta.' }}
            </p>
          </div>
          @if (!isDoormanMode()) {
            <a
              routerLink="/events/new"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
              >
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
              <span>Crear Evento</span>
            </a>
          }
        </div>
      }
    
      <!-- Active Event Scanner & Stats -->
      @if (!isLoading() && selectedEventId()) {
        <!-- Offline Mode Control Bar -->
        <section
          aria-label="Modo offline y sincronización"
          class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
          >
          <div class="flex items-start gap-3 min-w-0">
            <span
              class="inline-flex items-center justify-center w-10 h-10 rounded-lg shrink-0"
              [ngClass]="
                !offlineCache.isOnline()
                  ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container'
                  : cacheSummary()
                  ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container'
                  : 'bg-light-surface-variant text-light-on-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'
              "
              >
              <i
                class="fa-solid"
                [ngClass]="!offlineCache.isOnline() ? 'fa-cloud-arrow-down' : 'fa-shield-halved'"
                aria-hidden="true"
              ></i>
            </span>
            <div class="min-w-0">
              <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                {{
                !offlineCache.isOnline()
                ? 'Modo Offline Activo'
                : cacheSummary()
                ? 'Respaldo Offline Listo'
                : 'Modo Offline (PWA)'
                }}
              </p>
              <p
                id="offline-cache-meta"
                class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                @if (cacheSummary(); as summary) {
                  <span class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {{ summary.totalOrders }}
                  </span>
                  {{ summary.totalOrders === 1 ? 'orden en caché' : 'órdenes en caché' }}
                  · Última descarga:
                  <span class="font-mono text-mono-md tabular-nums">{{ formatCacheTime(summary.cachedAt) }}</span>
                } @else {
                  Sin caché local para este evento. Descarga las órdenes confirmadas antes de perder conexión.
                }
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-sm shrink-0">
            @if (pendingSyncCount() > 0) {
              <button
                id="sync-offline-btn"
                type="button"
                (click)="syncPendingOfflineScans()"
                [disabled]="!offlineCache.isOnline() || isSyncingOffline()"
                class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                @if (isSyncingOffline()) {
                  <tf-spinner size="sm" />
                }
                @if (!isSyncingOffline()) {
                  <i class="fa-solid fa-cloud-arrow-up text-xs" aria-hidden="true"></i>
                }
                <span>Sincronizar ({{ pendingSyncCount() }})</span>
              </button>
            }
            <button
              id="prepare-offline-btn"
              type="button"
              (click)="prepareOfflineCache()"
              [disabled]="!offlineCache.isOnline() || isPreparingOffline()"
              class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-50"
              >
              @if (isPreparingOffline()) {
                <tf-spinner size="sm" color="white" />
              }
              @if (!isPreparingOffline()) {
                <i class="fa-solid fa-download text-xs" aria-hidden="true"></i>
              }
              <span>{{ isPreparingOffline() ? 'Descargando...' : 'Preparar modo offline' }}</span>
            </button>
          </div>
        </section>
        <!-- 4 Real Attendance KPIs -->
        <section aria-label="Resumen de asistencia" class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col gap-1">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Boletos vendidos</span>
            <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {{ stats().totalSoldTickets }}
            </p>
          </article>
          <article class="bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-light-primary/30 dark:border-dark-primary/30 rounded-xl p-4 flex flex-col gap-1">
            <span class="font-label text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container">Ingresados en puerta</span>
            <p id="checkin-counter" class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ stats().totalCheckedIn }}
            </p>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col gap-1">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Por ingresar</span>
            <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {{ pendingTickets() }}
            </p>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col gap-1">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Afluencia</span>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ attendancePct() }}%
            </p>
          </article>
        </section>
        <!-- Two-Column Scanner + Check-in Log -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <!-- Left Column: Camera Viewfinder & Validation Result -->
          <section class="lg:col-span-6 flex flex-col gap-gutter-md">
            <!-- Camera Viewfinder -->
            <div class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-6 flex flex-col items-center gap-gutter-md shadow-lg">
              <div class="w-full flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-2 font-label text-label-sm text-light-tertiary">
                  <i class="fa-solid fa-camera" aria-hidden="true"></i>
                  <span>
                    {{ isCameraActive() ? 'Cámara activa' : 'Visor listo' }}
                    @if (doorsOpenLabel()) {
                      · Puertas {{ doorsOpenLabel() }}
                    }
                  </span>
                </span>
                <button
                  type="button"
                  (click)="toggleCamera()"
                  class="font-label text-label-sm text-light-inverse-on-surface/85 hover:text-light-tertiary transition-colors inline-flex items-center gap-1.5"
                  >
                  <i class="fa-solid text-xs" [ngClass]="isCameraActive() ? 'fa-stop' : 'fa-video'" aria-hidden="true"></i>
                  <span>{{ isCameraActive() ? 'Detener cámara' : 'Activar cámara' }}</span>
                </button>
              </div>
              <!-- Viewfinder Frame -->
              <div
                role="button"
                tabindex="0"
                aria-label="Activar cámara para escanear códigos QR"
                (click)="!isCameraActive() && startCamera()"
                (keydown.enter)="!isCameraActive() && startCamera()"
                (keydown.space)="$event.preventDefault(); !isCameraActive() && startCamera()"
                class="relative w-full max-w-xs aspect-square rounded-xl border-2 border-light-tertiary/60 bg-light-inverse-on-surface/5 flex flex-col items-center justify-center gap-3 p-6 overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-light-tertiary"
                >
                <video
                  #videoEl
                  playsinline
                  muted
                  autoplay
                  class="absolute inset-0 w-full h-full object-cover"
                  [class.hidden]="!isCameraActive()"
                ></video>
                <!-- Active camera scanning reticle -->
                @if (isCameraActive()) {
                  <div
                    class="relative z-10 w-48 h-48 border-2 border-light-tertiary/80 rounded-lg pointer-events-none shadow-[0_0_0_9999px_rgba(33,11,44,0.45)]"
                  ></div>
                }
                <!-- Placeholder when camera is off -->
                @if (!isCameraActive()) {
                  <i class="fa-solid fa-qrcode text-6xl text-light-tertiary/80" aria-hidden="true"></i>
                  <p class="font-body text-body-sm text-light-inverse-on-surface/80 text-center">
                    Toca aquí o pulsa "Activar cámara" para escanear códigos QR
                  </p>
                }
              </div>
            </div>
            <!-- Validation Result Card (Idle or Real Result) -->
            @if (displayBanner(); as banner) {
              <div
                id="scan-result"
                role="status"
                aria-live="polite"
                class="border border-light-outline-variant/40 dark:border-dark-outline-variant/40 rounded-xl p-5 flex items-start gap-4 transition-colors duration-state-change"
                [ngClass]="resultCardClasses()"
                >
                <span
                  id="scan-icon-wrap"
                  class="inline-flex items-center justify-center w-11 h-11 rounded-full shrink-0"
                  [ngClass]="resultIconWrapClasses()"
                  >
                  <i id="scan-icon" class="text-xl" [ngClass]="resultIconClass()" aria-hidden="true"></i>
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 id="scan-title" class="font-title text-title-lg">{{ banner.title }}</h2>
                    @if (banner.code) {
                      <span id="scan-code" class="font-mono text-mono-md font-semibold">{{ banner.code }}</span>
                    }
                    @if (lastResultWasOffline()) {
                      <span
                        id="offline-validated-badge"
                        class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
                        >
                        <i class="fa-solid fa-shield-halved text-xs" aria-hidden="true"></i>
                        <span>Validado Offline</span>
                      </span>
                    }
                  </div>
                  <p id="scan-detail" class="font-body text-body-sm">
                    {{ banner.detail }}
                  </p>
                  <!-- Full order items breakdown -->
                  @if (lastResult()?.items?.length) {
                    <div class="mt-2 flex flex-wrap gap-1.5">
                      @for (item of lastResult()!.items; track item) {
                        <span
                          class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/10 text-xs font-mono font-semibold"
                          >
                          {{ item.quantity }}× {{ item.ticket_type_name }}
                          @if (item.sku) {
                            <span class="opacity-75">({{ item.sku }})</span>
                          }
                        </span>
                      }
                    </div>
                  }
                </div>
              </div>
            }
            <!-- Manual Code Lookup -->
            <form
              id="manual-form"
              (submit)="onManualSubmit($event)"
              class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
              >
              <input
                id="manual-input"
                name="manualCode"
                type="text"
                [(ngModel)]="manualCodeInput"
                aria-label="Código manual de boleto"
                placeholder="Ingreso manual: TICKETFLOW-AUTH-..."
                class="flex-1 px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              <button
                type="submit"
                [disabled]="isValidating() || !manualCodeInput.trim()"
                class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                @if (isValidating()) {
                  <tf-spinner size="sm" color="white" />
                }
                <span>Validar QR</span>
              </button>
            </form>
          </section>
          <!-- Right Column: Recent Check-in Log -->
          <section class="lg:col-span-6 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Registros Recientes en Puerta
              </h2>
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {{ displayLogs().length }} escaneos
              </span>
            </div>
            @if (displayLogs().length === 0) {
              <div
                class="py-12 px-4 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                <i class="fa-solid fa-clipboard-list text-3xl opacity-40 mb-2 block" aria-hidden="true"></i>
                <p class="font-body text-body-sm">Aún no se han escaneado boletos para este evento.</p>
              </div>
            }
            @if (displayLogs().length > 0) {
              <div id="checkin-log" class="flex flex-col gap-gutter-sm">
                @for (entry of displayLogs(); track entry) {
                  <div
                    class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5 flex items-center justify-between gap-3"
                    >
                    <div class="flex items-center gap-3 min-w-0">
                      @if (entry.state === 'valid') {
                        <i
                          class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary shrink-0"
                          aria-hidden="true"
                        ></i>
                      }
                      @if (entry.state === 'used') {
                        <i
                          class="fa-solid fa-triangle-exclamation text-light-tertiary shrink-0"
                          aria-hidden="true"
                        ></i>
                      }
                      @if (entry.state === 'invalid') {
                        <i
                          class="fa-solid fa-circle-xmark text-light-error dark:text-dark-error shrink-0"
                          aria-hidden="true"
                        ></i>
                      }
                      <div class="min-w-0">
                        <div class="flex items-center gap-2 min-w-0">
                          <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                            {{ entry.title }}
                          </p>
                          @if (entry.offline) {
                            <span
                              class="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                              >
                              Validado Offline
                            </span>
                          }
                        </div>
                        <p
                          class="font-body text-body-sm truncate"
                          [ngClass]="entry.state === 'invalid' ? 'text-light-error dark:text-dark-error' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'"
                          >
                          {{ entry.subtitle }}
                        </p>
                      </div>
                    </div>
                    <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      {{ entry.relativeTime }}
                    </span>
                  </div>
                }
              </div>
            }
          </section>
        </div>
      }
    </div>
    `,
})
export class AccessControlComponent implements OnInit, OnDestroy {
  readonly videoEl = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  private readonly accessControl = inject(AccessControlService);
  private readonly supabase = inject(SupabaseService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toast = inject(ToastService);
  readonly offlineCache = inject(OfflineAccessCacheService);
  readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly events = signal<EventWithVenue[]>([]);
  readonly selectedEventId = signal<string>('');
  readonly stats = signal<CheckInStats>({
    totalSoldTickets: 0,
    totalCheckedIn: 0,
    totalOrders: 0,
    checkedInOrders: 0,
  });
  readonly recentLogs = signal<ValidationLog[]>([]);
  private readonly offlineRecentLogs = signal<ValidationLog[]>([]);
  readonly lastResult = signal<ValidationResponse | null>(null);
  readonly lastResultWasOffline = signal(false);
  readonly lastScannedDisplayCode = signal<string>('');

  readonly cacheSummary = signal<OfflineCacheSummary | null>(null);
  readonly pendingSyncCount = signal<number>(0);
  readonly isPreparingOffline = signal(false);
  readonly isSyncingOffline = signal(false);

  readonly isCameraActive = signal(false);
  readonly isValidating = signal(false);
  readonly isDoormanMode = signal(false);

  manualCodeInput = '';
  private mediaStream: MediaStream | null = null;
  private scanIntervalId: ReturnType<typeof setInterval> | null = null;
  private lastScannedCode = '';
  private lastScannedTimestamp = 0;

  constructor() {
    let wasOnline = this.offlineCache.isOnline();
    effect(() => {
      const online = this.offlineCache.isOnline();
      const evId = this.selectedEventId();

      if (online && !wasOnline && evId) {
        if (this.offlineCache.getPendingQueueCount(evId) > 0) {
          this.toast.info(
            'Conexión restablecida',
            'Sincronizando automáticamente los escaneos realizados sin conexión...'
          );
          void this.syncPendingOfflineScans(true);
        } else {
          this.toast.info(
            'Conexión restablecida',
            'Volviste a estar en línea. Actualizando estadísticas...'
          );
          void this.refreshStatsAndLogs();
        }
      } else if (!online && wasOnline) {
        this.toast.info(
          'Sin conexión',
          this.cacheSummary()
            ? 'Modo offline activo. Los escaneos se validarán contra el caché local.'
            : 'Sin conexión. Prepara el caché offline cuando recuperes internet.'
        );
      }

      wasOnline = online;
    });
  }

  readonly selectedEvent = computed<EventWithVenue | null>(() => {
    const id = this.selectedEventId();
    return this.events().find((e) => e.id === id) || null;
  });

  readonly doorsOpenLabel = computed<string | null>(() => {
    const ev = this.selectedEvent();
    if (!ev?.doors_open) return null;
    const d = new Date(ev.doors_open);
    if (!isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm} hrs`;
    }
    if (/^\d{2}:\d{2}/.test(ev.doors_open)) {
      return `${ev.doors_open.substring(0, 5)} hrs`;
    }
    return null;
  });

  readonly pendingTickets = computed(() =>
    Math.max(0, this.stats().totalSoldTickets - this.stats().totalCheckedIn)
  );

  readonly attendancePct = computed(() => {
    const sold = this.stats().totalSoldTickets;
    if (sold <= 0) return 0;
    return Math.min(100, Math.round((this.stats().totalCheckedIn / sold) * 100));
  });

  readonly currentBannerState = computed<'idle' | 'valid' | 'used' | 'ended' | 'invalid'>(() => {
    const res = this.lastResult();
    if (!res) return 'idle';
    if (res.result === 'valid') return 'valid';
    if (res.result === 'already_used') return 'used';
    if (res.result === 'event_ended' || res.result === 'doors_not_open') return 'ended';
    return 'invalid';
  });

  readonly displayBanner = computed(() => {
    const res = this.lastResult();
    const code = this.lastScannedDisplayCode();

    if (!res) {
      return {
        title: 'Listo para escanear',
        code: '',
        detail: 'Escanea un código QR con la cámara o ingrésalo manualmente para validar el acceso.',
      };
    }

    const holder = res.customer_name || 'Asistente';

    if (res.result === 'valid') {
      return {
        title: 'Acceso Concedido',
        code,
        detail: `${holder} · ${res.message || 'Boleto validado correctamente'}`,
      };
    }
    if (res.result === 'already_used') {
      return {
        title: 'Boleto Ya Usado',
        code,
        detail: `${holder} · ${res.message || 'Este código ya fue registrado previamente.'}`,
      };
    }
    if (res.result === 'doors_not_open') {
      return {
        title: 'Puertas Cerradas',
        code,
        detail: res.message || 'Aún no es la hora de apertura de puertas.',
      };
    }
    if (res.result === 'event_ended') {
      return {
        title: 'Evento Finalizado',
        code,
        detail: res.message || 'Este evento ya ha concluido.',
      };
    }
    return {
      title: 'Código Inválido',
      code,
      detail: res.message || 'Este boleto no existe o corresponde a otro evento.',
    };
  });

  readonly resultCardClasses = computed(() => {
    const st = this.currentBannerState();
    if (st === 'idle') {
      return 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface';
    }
    if (st === 'valid') {
      return 'bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container';
    }
    if (st === 'used' || st === 'ended') {
      return 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container';
    }
    return 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
  });

  readonly resultIconWrapClasses = computed(() => {
    const st = this.currentBannerState();
    if (st === 'idle') {
      return 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary';
    }
    if (st === 'valid') {
      return 'bg-light-tertiary text-light-on-tertiary dark:bg-dark-tertiary dark:text-dark-on-tertiary';
    }
    if (st === 'used' || st === 'ended') {
      return 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary';
    }
    return 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error';
  });

  readonly resultIconClass = computed(() => {
    const st = this.currentBannerState();
    if (st === 'idle') return 'fa-solid fa-qrcode';
    if (st === 'valid') return 'fa-solid fa-circle-check';
    if (st === 'ended') return 'fa-solid fa-hourglass-end';
    if (st === 'used') return 'fa-solid fa-triangle-exclamation';
    return 'fa-solid fa-circle-xmark';
  });

  readonly displayLogs = computed<DisplayLogEntry[]>(() => {
    const combined = [...this.offlineRecentLogs(), ...this.recentLogs()];
    return combined.map((l) => {
      const isOfflineLog = l.id.startsWith('offline-');
      const state: 'valid' | 'used' | 'invalid' =
        l.result === 'valid'
          ? 'valid'
          : l.result === 'already_used'
          ? 'used'
          : 'invalid';
      const shortCode = l.scanned_code
        .replace('TICKETFLOW-AUTH-', 'BC-')
        .substring(0, 16)
        .toUpperCase();
      const statusText =
        state === 'valid'
          ? isOfflineLog
            ? 'Validado Offline'
            : 'Validado'
          : state === 'used'
          ? 'Ya usado'
          : 'Inválido';
      return {
        id: l.id,
        state,
        title: l.message || (state === 'invalid' ? 'Código inválido' : 'Acceso registrado'),
        subtitle: `${shortCode} · ${statusText}`,
        relativeTime: this.formatRelativeTime(l.created_at),
        offline: isOfflineLog,
      };
    });
  });

  private readonly router = inject(Router);

  async ngOnInit(): Promise<void> {
    this.isLoading.set(true);
    try {
      await this.auth.waitForAuthReady();
      const isDoormanOnly = this.auth.isDoormanOnly();

      const list = (await this.accessControl.getEvents()) as EventWithVenue[];
      this.events.set(list);

      if (isDoormanOnly) {
        this.isDoormanMode.set(true);
      }

      const unauthorizedFlag = this.route.snapshot.queryParamMap.get('unauthorizedEvent') === '1';
      const routeId = this.route.snapshot.paramMap.get('id');

      if (unauthorizedFlag || (routeId && !list.some((e) => e.id === routeId))) {
        this.toast.warning(
          'Acceso restringido',
          'Solo puedes validar boletos de los eventos a los que fuiste invitado.',
        );
        if (routeId || unauthorizedFlag) {
          void this.router.navigate(['/access-control'], { replaceUrl: true });
        }
      }

      if (routeId && list.some((e) => e.id === routeId)) {
        await this.onEventChanged(routeId);
      } else if (list.length > 0) {
        await this.onEventChanged(list[0].id);
      }
    } catch (err) {
      console.error('Error initializing access control:', err);
      this.toast.error('Error', 'No se pudieron cargar los eventos para control de acceso.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private isDestroyed = false;
  private cameraInitTimerId: ReturnType<typeof setTimeout> | null = null;

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.stopCamera();
  }

  formatEventOption(ev: EventWithVenue): string {
    const venueName = ev.venues?.name;
    return venueName ? `${ev.name} — ${venueName}` : ev.name;
  }

  async onEventChanged(eventId: string): Promise<void> {
    if (eventId && !this.events().some((e) => e.id === eventId)) {
      this.toast.warning(
        'Acceso restringido',
        'No tienes permiso para validar accesos en este evento.',
      );
      return;
    }
    this.selectedEventId.set(eventId);
    this.lastResult.set(null);
    this.lastResultWasOffline.set(false);
    this.lastScannedDisplayCode.set('');
    this.offlineRecentLogs.set([]);
    if (!eventId) {
      this.cacheSummary.set(null);
      this.pendingSyncCount.set(0);
      return;
    }

    this.refreshOfflineState(eventId);

    if (this.offlineCache.isOnline()) {
      if (this.pendingSyncCount() > 0) {
        await this.syncPendingOfflineScans(true);
      } else {
        await this.refreshStatsAndLogs();
      }
    } else {
      const offlineStats = this.offlineCache.computeOfflineStats(eventId);
      if (offlineStats) {
        this.stats.set(offlineStats);
      }
    }
  }

  async refreshStatsAndLogs(): Promise<void> {
    const evId = this.selectedEventId();
    if (!evId) return;

    this.refreshOfflineState(evId);

    if (!this.offlineCache.isOnline()) {
      const offlineStats = this.offlineCache.computeOfflineStats(evId);
      if (offlineStats) {
        this.stats.set(offlineStats);
      }
      return;
    }

    const [stats, logs] = await Promise.all([
      this.accessControl.getStats(evId),
      this.accessControl.getRecentLogs(evId),
    ]);

    this.stats.set(stats);
    this.recentLogs.set(logs);
  }

  async prepareOfflineCache(): Promise<void> {
    const evId = this.selectedEventId();
    if (!evId || !this.offlineCache.isOnline() || this.isPreparingOffline()) return;

    this.isPreparingOffline.set(true);
    try {
      const ev = this.selectedEvent();
      const cache = await this.offlineCache.downloadEventCache(
        evId,
        this.supabase.client,
        {
          eventName: ev?.name,
          doorsOpen: ev?.doors_open ?? null,
        }
      );
      this.refreshOfflineState(evId);
      this.toast.success(
        'Modo Offline Preparado',
        `Se guardaron ${cache.tickets.length} órdenes en caché local para "${cache.eventName}".`
      );
    } catch (err) {
      console.error('Error preparing offline cache:', err);
      this.toast.error(
        'Error al Preparar Caché',
        'No se pudo descargar el respaldo offline de órdenes para este evento.'
      );
    } finally {
      this.isPreparingOffline.set(false);
    }
  }

  async syncPendingOfflineScans(isAuto = false): Promise<void> {
    const evId = this.selectedEventId();
    if (!evId || !this.offlineCache.isOnline() || this.isSyncingOffline()) return;

    if (this.offlineCache.getPendingQueueCount(evId) === 0) {
      this.pendingSyncCount.set(0);
      return;
    }

    this.isSyncingOffline.set(true);
    try {
      const { synced, failed } = await this.offlineCache.syncPendingScans(
        evId,
        (code, eventId) => this.accessControl.validateTicket(code, eventId)
      );

      this.refreshOfflineState(evId);

      if (synced > 0) {
        this.offlineRecentLogs.set([]);
        await this.refreshStatsAndLogs();
      }

      if (synced > 0 && failed === 0) {
        this.toast.success(
          'Sincronización Completada',
          `Se sincronizaron ${synced} ${synced === 1 ? 'escaneo offline' : 'escaneos offline'} con el servidor.`
        );
      } else if (synced > 0 && failed > 0) {
        this.toast.info(
          'Sincronización Parcial',
          `${synced} sincronizados y ${failed} pendientes por reintentar.`
        );
      } else if (failed > 0 && !isAuto) {
        this.toast.error(
          'Error de Sincronización',
          `No se pudieron sincronizar ${failed} escaneos. Verifica tu conexión e intenta nuevamente.`
        );
      }
    } catch (err) {
      console.error('Error syncing offline scans:', err);
      if (!isAuto) {
        this.toast.error(
          'Error de Sincronización',
          'Ocurrió un error inesperado al sincronizar la cola offline.'
        );
      }
    } finally {
      this.isSyncingOffline.set(false);
    }
  }

  formatCacheTime(isoDate: string): string {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm} hrs`;
  }

  private refreshOfflineState(eventId: string): void {
    this.cacheSummary.set(this.offlineCache.getCacheSummary(eventId));
    this.pendingSyncCount.set(this.offlineCache.getPendingQueueCount(eventId));
  }

  onManualSubmit(event: SubmitEvent): void {
    event.preventDefault();
    const val = (this.manualCodeInput || '').trim();
    if (!val || !this.selectedEventId()) return;
    this.manualCodeInput = '';
    this.processValidation(val);
  }

  toggleCamera(): void {
    if (this.isCameraActive()) {
      this.stopCamera();
    } else {
      this.startCamera();
    }
  }

  async startCamera(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.isDestroyed) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });

      // Guard against unmount while getUserMedia was pending (Rule 10)
      if (this.isDestroyed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      this.mediaStream = stream;
      this.isCameraActive.set(true);

      this.cameraInitTimerId = setTimeout(() => {
        this.cameraInitTimerId = null;
        const videoEl = this.videoEl();
        if (this.isDestroyed || !videoEl?.nativeElement || !this.mediaStream) return;
        videoEl.nativeElement.srcObject = this.mediaStream;
        videoEl.nativeElement.play().catch((playErr) => {
          console.warn('[access-control] Video play interrupted:', playErr);
        });
        this.startScanLoop();
      }, 100);
    } catch (err) {
      console.error('Camera access error:', err);
      this.toast.error(
        'Permiso de Cámara Requerido',
        'No se pudo acceder a la cámara. Permite los permisos en tu navegador o ingresa el código manual.'
      );
    }
  }

  stopCamera(): void {
    if (this.cameraInitTimerId !== null) {
      clearTimeout(this.cameraInitTimerId);
      this.cameraInitTimerId = null;
    }
    if (this.scanIntervalId) {
      clearInterval(this.scanIntervalId);
      this.scanIntervalId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    this.isCameraActive.set(false);
  }

  private startScanLoop(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    let detector: { detect: (s: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } | null = null;

    if (hasBarcodeDetector && window.BarcodeDetector) {
      try {
        detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch (e) {
        console.warn('BarcodeDetector initialization warning:', e);
      }
    } else {
      this.toast.info(
        'Lector Nativo no Disponible',
        'Tu navegador no soporta BarcodeDetector nativo. Usa Chrome en Android/Desktop o ingresa el código manualmente.'
      );
    }

    if (!detector) {
      return;
    }

    this.scanIntervalId = setInterval(async () => {
      const videoEl = this.videoEl();
      if (!videoEl?.nativeElement || this.isValidating() || !detector) return;
      const video = videoEl.nativeElement;
      if (video.readyState < video.HAVE_CURRENT_DATA) return;

      try {
        const barcodes = await detector.detect(video);
        if (barcodes.length > 0) {
          this.handleDetectedCode(barcodes[0].rawValue);
        }
      } catch {
        // ignore single frame decode errors
      }
    }, 400);
  }

  private async handleDetectedCode(code: string): Promise<void> {
    const now = Date.now();
    if (code === this.lastScannedCode && now - this.lastScannedTimestamp < 3000) {
      return;
    }

    this.lastScannedCode = code;
    this.lastScannedTimestamp = now;

    await this.processValidation(code);
  }

  private async processValidation(code: string): Promise<void> {
    const evId = this.selectedEventId();
    if (!evId) return;

    this.isValidating.set(true);
    this.lastScannedDisplayCode.set(
      code.replace('TICKETFLOW-AUTH-', 'BC-').substring(0, 16).toUpperCase()
    );

    try {
      if (!this.offlineCache.isOnline()) {
        const res = await this.offlineCache.validateOffline(evId, code);
        this.lastResult.set(res);
        this.lastResultWasOffline.set(true);

        if (res.result === 'valid') {
          this.playSuccessBeep();
        } else {
          this.playErrorBeep();
        }

        const offlineLog: ValidationLog = {
          id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          scanned_code: code.trim(),
          result: res.result,
          message: res.customer_name
            ? `${res.customer_name} · ${res.message}`
            : res.message,
          created_at: res.checked_in_at || new Date().toISOString(),
        };
        this.offlineRecentLogs.update((prev) => [offlineLog, ...prev].slice(0, 20));

        this.refreshOfflineState(evId);
        const offlineStats = this.offlineCache.computeOfflineStats(evId);
        if (offlineStats) {
          this.stats.set(offlineStats);
        }
        return;
      }

      this.lastResultWasOffline.set(false);
      const res = await this.accessControl.validateTicket(code, evId);
      this.lastResult.set(res);

      if (res.result === 'valid') {
        this.playSuccessBeep();
      } else {
        this.playErrorBeep();
      }

      await this.refreshStatsAndLogs();
    } finally {
      this.isValidating.set(false);
    }
  }

  private formatRelativeTime(isoDate: string): string {
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
    if (diffSec < 60) return `Hace ${diffSec} seg`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `Hace ${diffMin} min`;
    const diffHr = Math.floor(diffMin / 60);
    return `Hace ${diffHr} h`;
  }

  private playSuccessBeep(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const ctx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Audio not permitted
    }
  }

  private playErrorBeep(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const ctx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(160, ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {
      // Audio not permitted
    }
  }
}
