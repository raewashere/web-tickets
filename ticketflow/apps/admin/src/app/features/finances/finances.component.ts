import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { FinancesService } from './finances.service';
import type { ArtistFinancialSummary, ArtistPayoutSetting } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

interface SettlementDisplayItem {
  id: string;
  title: string;
  ticketsSold: number;
  status: 'upcoming' | 'pending' | 'settled';
  statusLabel: string;
  grossFormatted: string;
  commissionFormatted: string;
  netFormatted: string;
  balanceFormatted: string;
  dateLabel: string;
}

@Component({
  selector: 'app-finances',
  standalone: true,
  imports: [FormsModule, RouterModule, SpinnerComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
    
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Finanzas y Liquidaciones
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Consulta tu saldo neto en MXN, historial de pagos SPEI y datos bancarios y fiscales.
          </p>
        </div>
    
        <button
          type="button"
          [disabled]="isLoading()"
          (click)="loadFinancialSummary()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto disabled:opacity-50"
          >
          <i class="fa-solid fa-rotate" [class.fa-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Balances</span>
        </button>
      </div>
    
      <!-- Error or Success Feedback Banner -->
      @if (feedbackMessage()) {
        <div
          class="p-4 rounded-lg flex items-center justify-between gap-3"
        [ngClass]="feedbackType() === 'success'
          ? 'bg-light-tertiary-container text-light-on-tertiary-container'
          : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'"
          >
          <div class="flex items-center gap-2.5 font-body text-body-sm">
            <i class="fa-solid" [ngClass]="feedbackType() === 'success' ? 'fa-circle-check' : 'fa-triangle-exclamation'" aria-hidden="true"></i>
            <span>{{ feedbackMessage() }}</span>
          </div>
          <button
            type="button"
            (click)="feedbackMessage.set(null)"
            class="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/10"
            aria-label="Cerrar mensaje"
            >
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Calculando balances y liquidaciones...
          </p>
        </div>
      }
    
      @if (!isLoading()) {
        <!-- 4-Column Financial KPIs -->
        <section aria-label="Resumen de balances" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-5 flex flex-col gap-2 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-inverse-on-surface/75">Saldo por cobrar</span>
              <i class="fa-solid fa-wallet text-light-tertiary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-tertiary tabular-nums">
              {{ balanceDueFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-inverse-on-surface/75">MXN · Pendiente de dispersión</span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Neto ganado</span>
              <i class="fa-solid fa-chart-line text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ netEarningsFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              MXN · Tras comisión y reembolsos
            </span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total liquidado</span>
              <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ totalPaidFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              MXN · Transferido vía SPEI
            </span>
          </article>
          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Venta bruta</span>
              <i class="fa-solid fa-receipt text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {{ totalGrossFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Comisión: {{ totalCommissionFormatted() }} MXN
            </span>
          </article>
        </section>
        <!-- Two-Column: Settlement & Payout History + Bank/Tax Form -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <!-- Left: Tabs for Events Breakdown & Payouts History -->
          <section class="lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div class="flex items-center gap-2" role="tablist">
                <button
                  type="button"
                  role="tab"
                  (click)="activeTab.set('events')"
                  [class]="activeTab() === 'events'
                    ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'px-3.5 py-1.5 rounded-full font-label text-label-sm bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
                  >
                  Por Evento ({{ settlementRows().length }})
                </button>
                <button
                  type="button"
                  role="tab"
                  (click)="activeTab.set('payouts')"
                  [class]="activeTab() === 'payouts'
                    ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'px-3.5 py-1.5 rounded-full font-label text-label-sm bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
                  >
                  Historial de Pagos ({{ payouts().length }})
                </button>
              </div>
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Moneda: MXN
              </span>
            </div>
            <!-- Tab 1: Events Financial Breakdown -->
            @if (activeTab() === 'events') {
              <div class="flex flex-col gap-gutter-sm">
                @if (settlementRows().length === 0) {
                  <div
                    class="py-12 px-4 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                    <i class="fa-solid fa-chart-simple text-3xl opacity-40 mb-2 block" aria-hidden="true"></i>
                    <p class="font-body text-body-sm">Aún no registras eventos con ventas para liquidación.</p>
                  </div>
                }
                @for (item of settlementRows(); track item) {
                  <div
                    class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                    <div class="flex flex-col gap-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <a
                          [routerLink]="['/events', item.id]"
                          class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary hover:underline truncate"
                          >
                          {{ item.title }}
                        </a>
                        @if (item.status === 'upcoming') {
                          <span
                            class="inline-flex items-center bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-2.5 py-0.5 rounded-full font-label text-xs"
                            >
                            {{ item.statusLabel }}
                          </span>
                        }
                        @if (item.status === 'pending') {
                          <span
                            class="inline-flex items-center bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-xs font-semibold"
                            >
                            {{ item.statusLabel }}
                          </span>
                        }
                        @if (item.status === 'settled') {
                          <span
                            class="inline-flex items-center gap-1 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-2.5 py-0.5 rounded-full font-label text-xs"
                            >
                            <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                            <span>{{ item.statusLabel }}</span>
                          </span>
                        }
                      </div>
                      <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ item.ticketsSold }} boletos · Bruto {{ item.grossFormatted }} · Comisión -{{ item.commissionFormatted }}
                      </p>
                    </div>
                    <div class="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <span class="font-mono text-mono-md font-semibold tabular-nums text-light-primary dark:text-dark-primary">
                        Neto: {{ item.netFormatted }} MXN
                      </span>
                      <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ item.dateLabel }}
                      </span>
                    </div>
                  </div>
                }
              </div>
            }
            <!-- Tab 2: Payouts SPEI History -->
            @if (activeTab() === 'payouts') {
              <div class="flex flex-col gap-gutter-sm">
                @if (payouts().length === 0) {
                  <div
                    class="py-12 px-4 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                    <i class="fa-solid fa-money-check-dollar text-3xl opacity-40 mb-2 block" aria-hidden="true"></i>
                    <p class="font-body text-body-sm">Todavía no hay pagos SPEI registrados en tu historial.</p>
                  </div>
                }
                @for (p of payouts(); track p) {
                  <div
                    class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                    <div class="flex flex-col gap-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {{ p.event_name || 'Liquidación General' }}
                        </span>
                        <span class="inline-flex items-center gap-1 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-2.5 py-0.5 rounded-full font-label text-xs">
                          <i class="fa-solid fa-circle-check text-[10px]" aria-hidden="true"></i>
                          <span>{{ payoutStatusLabel(p.status) }}</span>
                        </span>
                      </div>
                      <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Ref: <span class="font-mono">{{ p.reference_code || p.id.substring(0, 8) }}</span>
                        @if (p.payout_method) {
                          <span> · {{ p.payout_method }}</span>
                        }
                      </p>
                      @if (p.notes) {
                        <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant italic">
                          {{ p.notes }}
                        </p>
                      }
                    </div>
                    <div class="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <span class="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                        {{ formatMxn(p.amount) }} MXN
                      </span>
                      <div class="flex items-center gap-3">
                        <span class="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {{ formatShortDate(p.processed_at || p.created_at) }}
                        </span>
                        @if (p.receipt_url) {
                          <a
                            [href]="p.receipt_url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="font-label text-xs font-bold text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1"
                            >
                            <i class="fa-solid fa-file-pdf" aria-hidden="true"></i>
                            <span>Comprobante</span>
                          </a>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </section>
          <!-- Bank & Tax Details Form -->
          <section class="lg:col-span-5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div>
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Datos Bancarios y Fiscales
              </h2>
              <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Cuenta para recibir tus liquidaciones vía transferencia SPEI.
              </p>
            </div>
            <form id="bank-form" (ngSubmit)="saveSettings()" class="flex flex-col gap-gutter-md">
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Razón social o titular *</span>
                <input
                  type="text"
                  required
                  [(ngModel)]="payoutForm.bank_account_holder"
                  name="bank_account_holder"
                  placeholder="Nombre del titular o razón social"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">RFC</span>
                  <input
                    type="text"
                    [(ngModel)]="payoutForm.tax_id"
                    name="tax_id"
                    maxlength="13"
                    placeholder="XAXX010101000"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                </label>
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Banco *</span>
                  <input
                    type="text"
                    required
                    [(ngModel)]="payoutForm.bank_name"
                    name="bank_name"
                    placeholder="Ej. BBVA, Santander, Banorte..."
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                </label>
              </div>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Régimen Fiscal</span>
                <input
                  type="text"
                  [(ngModel)]="payoutForm.tax_regime"
                  name="tax_regime"
                  placeholder="Ej. 626 - RESICO / 612 - Personas Físicas"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">CLABE interbancaria (18 dígitos) *</span>
                <input
                  type="text"
                  required
                  [(ngModel)]="payoutForm.bank_account_number"
                  name="bank_account_number"
                  maxlength="18"
                  placeholder="18 dígitos numéricos"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo para comprobantes de liquidación</span>
                <input
                  type="email"
                  [(ngModel)]="payoutForm.payout_email"
                  name="payout_email"
                  placeholder="pagos@tuproyecto.com"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <button
                type="submit"
                [disabled]="isSavingSettings() || !summary()?.artist_id"
                class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-60"
                >
                @if (isSavingSettings()) {
                  <tf-spinner size="sm" color="white" />
                }
                <span id="save-bank-label">
                  {{ saveSuccessLabel() ? '¡Datos guardados!' : (isSavingSettings() ? 'Guardando...' : 'Guardar Datos') }}
                </span>
              </button>
            </form>
          </section>
        </div>
      }
    
    </div>
    `,
})
export class FinancesComponent implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly isLoading = signal(true);
  readonly isSavingSettings = signal(false);
  readonly saveSuccessLabel = signal(false);
  readonly activeTab = signal<'events' | 'payouts'>('events');
  readonly summary = signal<ArtistFinancialSummary | null>(null);

  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  payoutForm: Partial<ArtistPayoutSetting> = {
    bank_account_holder: '',
    tax_id: '',
    bank_name: '',
    bank_account_number: '',
    payout_email: '',
    tax_regime: '',
  };

  readonly balanceDueFormatted = computed(() =>
    this.formatMxn(this.summary()?.balance_due ?? 0)
  );

  readonly netEarningsFormatted = computed(() =>
    this.formatMxn(this.summary()?.net_earnings ?? 0)
  );

  readonly totalPaidFormatted = computed(() =>
    this.formatMxn(this.summary()?.total_paid ?? 0)
  );

  readonly totalGrossFormatted = computed(() =>
    this.formatMxn(this.summary()?.total_gross ?? 0)
  );

  readonly totalCommissionFormatted = computed(() =>
    this.formatMxn(this.summary()?.total_commission ?? 0)
  );

  readonly payouts = computed(() => this.summary()?.payouts ?? []);

  readonly settlementRows = computed<SettlementDisplayItem[]>(() => {
    const s = this.summary();
    if (!s?.events || s.events.length === 0) {
      return [];
    }

    const now = Date.now();
    return s.events.map((ev): SettlementDisplayItem => {
      const isFuture = ev.event_date ? new Date(ev.event_date).getTime() > now : false;
      const isSettled = (ev.net || 0) > 0 && (ev.balance ?? 0) <= 0.01;

      let status: 'upcoming' | 'pending' | 'settled' = 'pending';
      let statusLabel = 'Por liquidar';

      if (isSettled) {
        status = 'settled';
        statusLabel = 'Liquidado';
      } else if (isFuture) {
        status = 'upcoming';
        statusLabel = 'En curso';
      }

      return {
        id: ev.event_id,
        title: ev.event_name,
        ticketsSold: ev.tickets_sold || 0,
        status,
        statusLabel,
        grossFormatted: this.formatMxn(ev.gross || 0),
        commissionFormatted: this.formatMxn(ev.commission || 0),
        netFormatted: this.formatMxn(ev.net || 0),
        balanceFormatted: this.formatMxn(ev.balance || 0),
        dateLabel: this.formatShortDate(ev.event_date),
      };
    });
  });

  async ngOnInit(): Promise<void> {
    await this.loadFinancialSummary();
  }

  async loadFinancialSummary(): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.financesService.getFinancialSummary();
      this.summary.set(data);
      if (data?.settings) {
        this.payoutForm = {
          bank_account_holder: data.settings.bank_account_holder || '',
          tax_id: data.settings.tax_id || '',
          bank_name: data.settings.bank_name || '',
          bank_account_number: data.settings.bank_account_number || '',
          payout_email: data.settings.payout_email || '',
          tax_regime: data.settings.tax_regime || '',
        };
      }
    } catch (err: unknown) {
      console.error('Error loading finances:', err);
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el resumen financiero.';
      this.feedbackType.set('error');
      this.feedbackMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  async saveSettings(): Promise<void> {
    if (this.isSavingSettings()) return;
    this.feedbackMessage.set(null);

    const s = this.summary();
    if (!s?.artist_id) {
      this.feedbackType.set('error');
      this.feedbackMessage.set('Primero debes completar tu perfil de artista antes de guardar datos bancarios.');
      return;
    }

    const holder = (this.payoutForm.bank_account_holder || '').trim();
    const bank = (this.payoutForm.bank_name || '').trim();
    const clabe = (this.payoutForm.bank_account_number || '').replace(/\s+/g, '');

    if (!holder || !bank || !clabe) {
      this.feedbackType.set('error');
      this.feedbackMessage.set('Titular, banco y CLABE interbancaria son obligatorios.');
      return;
    }

    if (!/^\d{18}$/.test(clabe)) {
      this.feedbackType.set('error');
      this.feedbackMessage.set('La CLABE interbancaria debe contener exactamente 18 dígitos numéricos.');
      return;
    }

    this.isSavingSettings.set(true);
    try {
      const res = await this.financesService.savePayoutSettings(s.artist_id, {
        ...this.payoutForm,
        bank_account_holder: holder,
        bank_name: bank,
        bank_account_number: clabe,
        tax_id: (this.payoutForm.tax_id || '').trim().toUpperCase(),
        payout_email: (this.payoutForm.payout_email || '').trim(),
        tax_regime: (this.payoutForm.tax_regime || '').trim(),
      });
      if (res.success) {
        this.feedbackType.set('success');
        this.feedbackMessage.set('Datos bancarios y fiscales guardados correctamente.');
        this.triggerSavedLabelFeedback();
        await this.loadFinancialSummary();
      } else {
        this.feedbackType.set('error');
        this.feedbackMessage.set(res.error || 'No se pudieron guardar los datos bancarios.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al guardar.';
      this.feedbackType.set('error');
      this.feedbackMessage.set(msg);
    } finally {
      this.isSavingSettings.set(false);
    }
  }

  private triggerSavedLabelFeedback(): void {
    this.saveSuccessLabel.set(true);
    setTimeout(() => this.saveSuccessLabel.set(false), 2000);
  }

  payoutStatusLabel(status: string): string {
    switch (status) {
      case 'completed':
        return 'Pagado';
      case 'processing':
        return 'En proceso';
      case 'pending':
        return 'Pendiente';
      case 'cancelled':
        return 'Cancelado';
      default:
        return status;
    }
  }

  formatMxn(amount: number): string {
    return (
      '$' +
      new Intl.NumberFormat('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount || 0)
    );
  }

  formatShortDate(dateStr?: string | null): string {
    if (!dateStr) return 'Sin fecha';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Sin fecha';
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
}
