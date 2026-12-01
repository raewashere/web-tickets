import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  ViewChild,
  ElementRef,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser, CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import {
  AccessControlService,
  ValidationResponse,
  CheckInStats,
  ValidationLog,
} from './access-control.service';
import type { Event } from '@ticketflow/models';
import { AuthService } from '@ticketflow/data-access';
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
}

@Component({
  selector: 'app-access-control',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SpinnerComponent],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Top Header & Event Selector -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Control de Acceso QR
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Valida boletos en puerta en menos de 2 segundos.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-gutter-sm">
          <!-- Selector (Admin/Artist) or Assigned Event Pill (Doorman) -->
          <select
            *ngIf="!isDoormanMode() && events().length > 0"
            aria-label="Seleccionar evento activo"
            [ngModel]="selectedEventId()"
            (ngModelChange)="onEventChanged($event)"
            class="px-3.5 py-2.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant font-label text-label-lg focus:outline-none focus:ring-2 focus:ring-light-primary"
          >
            <option *ngFor="let ev of events()" [value]="ev.id">
              {{ formatEventOption(ev) }}
            </option>
          </select>

          <select
            *ngIf="!isDoormanMode() && events().length === 0"
            aria-label="Seleccionar evento activo"
            class="px-3.5 py-2.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant font-label text-label-lg"
          >
            <option>Los Blenders — Foro Indie Rocks!</option>
            <option>Festival Pulso Indie — Trasloma</option>
          </select>

          <div
            *ngIf="isDoormanMode()"
            class="px-3.5 py-2.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant font-label text-label-lg"
          >
            {{ events()[0] ? formatEventOption(events()[0]) : 'Los Blenders — Foro Indie Rocks!' }}
          </div>

          <div class="bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-4 py-2.5 rounded-md flex items-center gap-2">
            <i class="fa-solid fa-users text-sm" aria-hidden="true"></i>
            <span id="checkin-counter" class="font-mono text-mono-md font-semibold tabular-nums">
              {{ displayCheckedIn() }} / {{ displaySoldTickets() }}
            </span>
          </div>
        </div>
      </div>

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
                  {{ isCameraActive() ? 'Cámara activa' : 'Visor listo' }} · Puertas {{ doorsOpenLabel() }}
                </span>
              </span>
              <button
                type="button"
                (click)="toggleCamera()"
                class="font-label text-label-sm text-light-inverse-on-surface/80 hover:text-light-tertiary transition-colors inline-flex items-center gap-1.5"
              >
                <i class="fa-solid text-xs" [ngClass]="isCameraActive() ? 'fa-stop' : 'fa-video'"></i>
                <span>{{ isCameraActive() ? 'Detener cámara' : 'Auto-enfoque (Activar)' }}</span>
              </button>
            </div>

            <!-- Viewfinder Frame -->
            <div
              (click)="!isCameraActive() && startCamera()"
              class="relative w-full max-w-xs aspect-square rounded-xl border-2 border-light-tertiary/60 bg-light-inverse-on-surface/5 flex flex-col items-center justify-center gap-3 p-6 overflow-hidden cursor-pointer"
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
              <div
                *ngIf="isCameraActive()"
                class="relative z-10 w-48 h-48 border-2 border-light-tertiary/80 rounded-lg pointer-events-none shadow-[0_0_0_9999px_rgba(33,11,44,0.45)]"
              ></div>

              <!-- Placeholder when camera is off -->
              <ng-container *ngIf="!isCameraActive()">
                <i class="fa-solid fa-qrcode text-6xl text-light-tertiary/80" aria-hidden="true"></i>
                <p class="font-body text-body-sm text-light-inverse-on-surface/80 text-center">
                  Apunta la cámara al código QR del asistente
                </p>
              </ng-container>
            </div>

            <!-- Demo / Simulation Scan State Triggers -->
            <div class="w-full flex flex-wrap items-center justify-center gap-gutter-sm pt-2">
              <button
                type="button"
                (click)="simulateScan('valid')"
                class="px-3.5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm hover:opacity-90 transition-colors"
              >
                <span>Simular Válido</span>
              </button>
              <button
                type="button"
                (click)="simulateScan('used')"
                class="px-3.5 py-2 rounded-md bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 transition-colors"
              >
                <span>Simular Ya Usado</span>
              </button>
              <button
                type="button"
                (click)="simulateScan('invalid')"
                class="px-3.5 py-2 rounded-md bg-light-error text-light-on-error font-label text-label-sm hover:opacity-90 transition-colors"
              >
                <span>Simular Inválido</span>
              </button>
            </div>
          </div>

          <!-- Validation Result Card -->
          <div
            id="scan-result"
            role="status"
            aria-live="polite"
            class="border border-light-outline-variant/40 rounded-xl p-5 flex items-start gap-4 transition-colors duration-state-change"
            [ngClass]="resultCardClasses()"
          >
            <span
              id="scan-icon-wrap"
              class="inline-flex items-center justify-center w-11 h-11 rounded-full shrink-0"
              [ngClass]="resultIconWrapClasses()"
            >
              <i id="scan-icon" class="text-xl" [ngClass]="resultIconClass()" aria-hidden="true"></i>
            </span>
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 id="scan-title" class="font-title text-title-lg">{{ displayBanner().title }}</h2>
                <span id="scan-code" class="font-mono text-mono-md font-semibold">{{ displayBanner().code }}</span>
              </div>
              <p id="scan-detail" class="font-body text-body-sm">
                {{ displayBanner().detail }}
              </p>
            </div>
          </div>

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
              placeholder="Ingreso manual: BC-9042-GEN-02"
              class="flex-1 px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <button
              type="submit"
              [disabled]="isValidating()"
              class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-colors disabled:opacity-60"
            >
              <tf-spinner *ngIf="isValidating()" size="sm" color="white"></tf-spinner>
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
              Tiempo real
            </span>
          </div>

          <div id="checkin-log" class="flex flex-col gap-gutter-sm">
            <div
              *ngFor="let entry of displayLogs()"
              class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5 flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <i
                  *ngIf="entry.state === 'valid'"
                  class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary shrink-0"
                  aria-hidden="true"
                ></i>
                <i
                  *ngIf="entry.state === 'used'"
                  class="fa-solid fa-triangle-exclamation text-light-primary dark:text-dark-primary shrink-0"
                  aria-hidden="true"
                ></i>
                <i
                  *ngIf="entry.state === 'invalid'"
                  class="fa-solid fa-circle-xmark text-light-error dark:text-dark-error shrink-0"
                  aria-hidden="true"
                ></i>
                <div class="min-w-0">
                  <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {{ entry.title }}
                  </p>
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
          </div>
        </section>

      </div>
    </div>
  `,
})
export class AccessControlComponent implements OnInit, OnDestroy {
  @ViewChild('videoEl') videoEl?: ElementRef<HTMLVideoElement>;

  private readonly accessControl = inject(AccessControlService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly events = signal<EventWithVenue[]>([]);
  readonly selectedEventId = signal<string>('');
  readonly stats = signal<CheckInStats>({
    totalSoldTickets: 0,
    totalCheckedIn: 0,
    totalOrders: 0,
    checkedInOrders: 0,
  });
  readonly recentLogs = signal<ValidationLog[]>([]);
  readonly lastResult = signal<ValidationResponse | null>(null);
  readonly lastScannedDisplayCode = signal<string>('BC-9042-GEN-01');
  readonly simulatedState = signal<'valid' | 'used' | 'invalid' | null>(null);
  readonly simulatedCheckedInOffset = signal(0);

  readonly isCameraActive = signal(false);
  readonly isScanning = signal(false);
  readonly isValidating = signal(false);
  readonly isDoormanMode = signal(false);

  manualCodeInput = '';
  private mediaStream: MediaStream | null = null;
  private scanIntervalId: unknown = null;
  private lastScannedCode = '';
  private lastScannedTimestamp = 0;

  readonly selectedEvent = computed<EventWithVenue | null>(() => {
    const id = this.selectedEventId();
    return this.events().find((e) => e.id === id) || this.events()[0] || null;
  });

  readonly doorsOpenLabel = computed(() => {
    const ev = this.selectedEvent();
    if (ev?.doors_open) {
      return `${ev.doors_open.substring(0, 5)} hrs`;
    }
    return '20:00 hrs';
  });

  readonly displayCheckedIn = computed(() => {
    const s = this.stats();
    const base = s.totalSoldTickets > 0 ? s.totalCheckedIn : 142;
    return base + this.simulatedCheckedInOffset();
  });

  readonly displaySoldTickets = computed(() => {
    const s = this.stats();
    return s.totalSoldTickets > 0 ? s.totalSoldTickets : 186;
  });

  readonly currentBannerState = computed<'valid' | 'used' | 'invalid'>(() => {
    const sim = this.simulatedState();
    if (sim) return sim;

    const res = this.lastResult();
    if (!res) return 'valid';
    if (res.result === 'valid') return 'valid';
    if (res.result === 'already_used') return 'used';
    return 'invalid';
  });

  readonly displayBanner = computed(() => {
    const sim = this.simulatedState();
    const code = this.lastScannedDisplayCode();

    if (sim === 'valid') {
      return {
        title: 'Acceso Concedido',
        code: code || 'BC-9042-GEN-02',
        detail: 'Sofía Hernández · Acceso General · Validado ahora',
      };
    }
    if (sim === 'used') {
      return {
        title: 'Boleto Ya Usado',
        code: code || 'BC-8910-GEN-02',
        detail: 'Diego Morales · Registrado previamente a las 20:14 hrs',
      };
    }
    if (sim === 'invalid') {
      return {
        title: 'Código Inválido',
        code: code || 'BC-0000-FAKE',
        detail: 'Este boleto no existe o corresponde a otro evento.',
      };
    }

    const res = this.lastResult();
    if (res) {
      const itemLabel = res.items?.[0]?.ticket_type_name || 'Acceso General';
      const holder = res.customer_name || 'Asistente';

      if (res.result === 'valid') {
        return {
          title: 'Acceso Concedido',
          code,
          detail: `${holder} · ${itemLabel} · Validado ahora`,
        };
      }
      if (res.result === 'already_used') {
        return {
          title: 'Boleto Ya Usado',
          code,
          detail: `${holder} · ${res.message}`,
        };
      }
      if (res.result === 'doors_not_open') {
        return {
          title: 'Puertas Cerradas',
          code,
          detail: res.message,
        };
      }
      return {
        title: 'Código Inválido',
        code,
        detail: res.message || 'Este boleto no existe o corresponde a otro evento.',
      };
    }

    return {
      title: 'Acceso Concedido',
      code: 'BC-9042-GEN-01',
      detail: 'Sofía Hernández · Acceso General · Validado ahora',
    };
  });

  readonly resultCardClasses = computed(() => {
    const st = this.currentBannerState();
    if (st === 'valid') {
      return 'bg-light-tertiary-container text-light-on-tertiary-container';
    }
    if (st === 'used') {
      return 'bg-light-secondary-container text-light-on-secondary-container';
    }
    return 'bg-light-error-container text-light-on-error-container';
  });

  readonly resultIconWrapClasses = computed(() => {
    const st = this.currentBannerState();
    if (st === 'valid') {
      return 'bg-light-tertiary text-light-on-tertiary';
    }
    if (st === 'used') {
      return 'bg-light-secondary text-light-on-secondary';
    }
    return 'bg-light-error text-light-on-error';
  });

  readonly resultIconClass = computed(() => {
    const st = this.currentBannerState();
    if (st === 'valid') return 'fa-solid fa-circle-check';
    if (st === 'used') return 'fa-solid fa-triangle-exclamation';
    return 'fa-solid fa-circle-xmark';
  });

  readonly displayLogs = computed<DisplayLogEntry[]>(() => {
    const logs = this.recentLogs();
    if (logs.length > 0) {
      return logs.map((l) => {
        const state: 'valid' | 'used' | 'invalid' =
          l.result === 'valid'
            ? 'valid'
            : l.result === 'already_used'
            ? 'used'
            : 'invalid';
        const shortCode = l.scanned_code.replace('TICKETFLOW-AUTH-', 'BC-').substring(0, 16).toUpperCase();
        return {
          id: l.id,
          state,
          title: state === 'invalid' ? 'Código desconocido' : l.message,
          subtitle: `${shortCode} · ${
            state === 'valid' ? 'Acceso General' : state === 'used' ? 'Ya usado' : 'Inválido'
          }`,
          relativeTime: this.formatRelativeTime(l.created_at),
        };
      });
    }

    // Prototype fallback check-in logs when DB has no scans yet
    return [
      {
        id: 'sample-1',
        state: 'valid',
        title: 'Sofía Hernández',
        subtitle: 'BC-9042-GEN-01 · Acceso General',
        relativeTime: 'Hace 12 seg',
      },
      {
        id: 'sample-2',
        state: 'used',
        title: 'Diego Morales',
        subtitle: 'BC-8910-GEN-02 · Ya usado (20:14)',
        relativeTime: 'Hace 2 min',
      },
      {
        id: 'sample-3',
        state: 'valid',
        title: 'Valeria Castro',
        subtitle: 'BC-9018-PREF-01 · Balcón Preferente',
        relativeTime: 'Hace 4 min',
      },
      {
        id: 'sample-4',
        state: 'invalid',
        title: 'Código desconocido',
        subtitle: 'BC-0000-FAKE · Inválido',
        relativeTime: 'Hace 7 min',
      },
    ];
  });

  async ngOnInit(): Promise<void> {
    const roles = this.auth.roles();
    const isDoormanOnly =
      roles.includes('doorman') && !this.auth.isAdmin() && !this.auth.isArtist();

    if (isDoormanOnly) {
      this.isDoormanMode.set(true);
      const doormanEventId = await this.accessControl.getDoormanEventId();
      if (doormanEventId) {
        const list = (await this.accessControl.getEvents()) as EventWithVenue[];
        this.events.set(list);
        await this.onEventChanged(doormanEventId);
        return;
      }
    }

    const list = (await this.accessControl.getEvents()) as EventWithVenue[];
    this.events.set(list);

    const routeId = this.route.snapshot.paramMap.get('id');
    if (routeId && list.some((e) => e.id === routeId)) {
      await this.onEventChanged(routeId);
    } else if (list.length > 0) {
      await this.onEventChanged(list[0].id);
    }
  }

  ngOnDestroy(): void {
    this.stopCamera();
  }

  formatEventOption(ev: EventWithVenue): string {
    const venueName = ev.venues?.name;
    return venueName ? `${ev.name} — ${venueName}` : ev.name;
  }

  async onEventChanged(eventId: string): Promise<void> {
    this.selectedEventId.set(eventId);
    this.lastResult.set(null);
    this.simulatedState.set(null);
    if (!eventId) return;

    await this.refreshStatsAndLogs();
  }

  private async refreshStatsAndLogs(): Promise<void> {
    const evId = this.selectedEventId();
    if (!evId) return;

    const [stats, logs] = await Promise.all([
      this.accessControl.getStats(evId),
      this.accessControl.getRecentLogs(evId),
    ]);

    this.stats.set(stats);
    this.recentLogs.set(logs);
  }

  simulateScan(state: 'valid' | 'used' | 'invalid', customCode?: string): void {
    this.simulatedState.set(state);
    if (state === 'valid') {
      this.simulatedCheckedInOffset.update((n) => n + 1);
      this.lastScannedDisplayCode.set(customCode || 'BC-9042-GEN-02');
      this.playSuccessBeep();
    } else if (state === 'used') {
      this.lastScannedDisplayCode.set(customCode || 'BC-8910-GEN-02');
      this.playErrorBeep();
    } else {
      this.lastScannedDisplayCode.set(customCode || 'BC-0000-FAKE');
      this.playErrorBeep();
    }
  }

  onManualSubmit(event: SubmitEvent): void {
    event.preventDefault();
    const val = (this.manualCodeInput || '').trim().toUpperCase();
    if (!val) return;
    this.manualCodeInput = '';

    // If there is a selected real event in DB and the code is not a demo FAKE/BC- code, call RPC
    const evId = this.selectedEventId();
    if (evId && !val.startsWith('BC-')) {
      this.processValidation(val);
      return;
    }

    // Otherwise run the prototype validation feedback & try RPC in background if event exists
    if (evId) {
      this.processValidation(val);
    } else {
      this.simulateScan(val.includes('FAKE') ? 'invalid' : 'valid', val);
    }
  }

  // ---------------------------------------------------------------------------
  // Camera & Barcode Scanning
  // ---------------------------------------------------------------------------

  toggleCamera(): void {
    if (this.isCameraActive()) {
      this.stopCamera();
    } else {
      this.startCamera();
    }
  }

  async startCamera(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });

      this.isCameraActive.set(true);

      setTimeout(() => {
        if (this.videoEl?.nativeElement && this.mediaStream) {
          this.videoEl.nativeElement.srcObject = this.mediaStream;
          this.videoEl.nativeElement.play();
          this.startScanLoop();
        }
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
    if (this.scanIntervalId) {
      clearInterval(this.scanIntervalId as number);
      this.scanIntervalId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    this.isCameraActive.set(false);
    this.isScanning.set(false);
  }

  private startScanLoop(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.isScanning.set(true);

    const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    let detector: unknown = null;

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

    this.scanIntervalId = setInterval(async () => {
      if (!this.videoEl?.nativeElement || this.isValidating()) return;
      const video = this.videoEl.nativeElement;
      if (video.readyState < video.HAVE_CURRENT_DATA) return;

      if (detector) {
        try {
          const barcodes = await (
            detector as { detect: (s: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> }
          ).detect(video);
          if (barcodes.length > 0) {
            const raw = barcodes[0].rawValue;
            this.handleDetectedCode(raw);
          }
        } catch {
          // ignore frame errors
        }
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
    this.simulatedState.set(null);
    this.lastScannedDisplayCode.set(
      code.replace('TICKETFLOW-AUTH-', 'BC-').substring(0, 16).toUpperCase()
    );

    try {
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

  // ---------------------------------------------------------------------------
  // Web Audio Feedback (synthesizer)
  // ---------------------------------------------------------------------------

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
