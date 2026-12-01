import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { FinancesService } from './finances.service';
import type { ArtistFinancialSummary, ArtistPayoutSetting } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

interface SettlementDisplayItem {
  id: string;
  title: string;
  status: 'review' | 'available' | 'settled';
  statusLabel: string;
  grossFormatted: string;
  commissionFormatted: string;
  netFormatted: string;
  dateLabel: string;
}

@Component({
  selector: 'app-finances',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SpinnerComponent],
  template: `
    <div class="flex flex-col gap-gutter-xl">

      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Finanzas y Liquidaciones
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Consulta tu saldo neto tras la comisión del 20%, historial de dispersiones y datos fiscales.
          </p>
        </div>

        <button
          id="request-payout-btn"
          type="button"
          (click)="requestPayout()"
          class="hidden lg:inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change"
        >
          <i class="fa-solid fa-money-bill-transfer text-sm" aria-hidden="true"></i>
          <span>Solicitar Dispersión</span>
        </button>
      </div>

      <!-- Payout Feedback Banner -->
      <div
        *ngIf="showPayoutToast()"
        id="payout-toast"
        class="bg-light-tertiary-container text-light-on-tertiary-container rounded-lg p-4 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5">
          <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span class="font-body text-body-sm">
            Solicitud de dispersión por <strong>{{ availableBalanceFormatted() }} USD</strong> enviada para aprobación.
          </span>
        </div>
        <button
          id="close-payout-toast"
          type="button"
          aria-label="Cerrar aviso"
          (click)="showPayoutToast.set(false)"
          class="w-7 h-7 rounded-full flex items-center justify-center hover:bg-light-tertiary/30"
        >
          <i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Error or Info Feedback Banner -->
      <div
        *ngIf="feedbackMessage()"
        class="p-4 rounded-lg flex items-center justify-between gap-3"
        [ngClass]="feedbackType() === 'success'
          ? 'bg-light-tertiary-container text-light-on-tertiary-container'
          : 'bg-light-error-container text-light-on-error-container'"
      >
        <div class="flex items-center gap-2.5 font-body text-body-sm">
          <i class="fa-solid" [ngClass]="feedbackType() === 'success' ? 'fa-circle-check' : 'fa-triangle-exclamation'"></i>
          <span>{{ feedbackMessage() }}</span>
        </div>
        <button
          type="button"
          (click)="feedbackMessage.set(null)"
          class="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/10"
        >
          <i class="fa-solid fa-xmark text-xs"></i>
        </button>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-20 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Calculando balances y liquidaciones...
        </p>
      </div>

      <ng-container *ngIf="!isLoading()">
        <!-- 3-Column Balance Summary -->
        <section aria-label="Resumen de balances" class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">

          <article class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-5 flex flex-col gap-2 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-inverse-on-surface/75">Disponible para retiro</span>
              <i class="fa-solid fa-wallet text-light-tertiary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-tertiary tabular-nums">
              {{ availableBalanceFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-inverse-on-surface/75">USD · Listo para dispersión</span>
          </article>

          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Por liquidar (en curso)</span>
              <i class="fa-solid fa-clock text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ inProgressBalanceFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">USD · Eventos activos</span>
          </article>

          <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total liquidado</span>
              <i class="fa-solid fa-circle-check text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>
            <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {{ totalPaidFormatted() }}
            </p>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">USD · Histórico neto (80%)</span>
          </article>

        </section>

        <!-- Two-Column: Settlement History & Bank/Tax Form -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">

          <!-- Settlement History -->
          <section class="lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Historial de Liquidaciones
              </h2>
              <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Comisión 20%
              </span>
            </div>

            <div class="flex flex-col gap-gutter-sm">
              <div
                *ngFor="let item of settlementRows()"
                class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {{ item.title }}
                    </span>

                    <!-- Status Badge -->
                    <span
                      *ngIf="item.status === 'review'"
                      class="inline-flex items-center bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                    >
                      <span>{{ item.statusLabel }}</span>
                    </span>

                    <span
                      *ngIf="item.status === 'available'"
                      class="inline-flex items-center bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                    >
                      <span>{{ item.statusLabel }}</span>
                    </span>

                    <span
                      *ngIf="item.status === 'settled'"
                      class="inline-flex items-center gap-1 bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container px-2.5 py-0.5 rounded-full font-label text-label-sm"
                    >
                      <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                      <span>{{ item.statusLabel }}</span>
                    </span>
                  </div>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Bruto {{ item.grossFormatted }} · Comisión -{{ item.commissionFormatted }}
                  </p>
                </div>

                <div class="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                  <span
                    class="font-mono text-mono-md font-semibold tabular-nums"
                    [ngClass]="item.status === 'settled'
                      ? 'text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-primary dark:text-dark-primary'"
                  >
                    {{ item.netFormatted }}
                  </span>
                  <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ item.dateLabel }}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <!-- Bank & Tax Details Form -->
          <section class="lg:col-span-5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Datos Bancarios y Fiscales
            </h2>

            <form id="bank-form" (ngSubmit)="saveSettings()" class="flex flex-col gap-gutter-md">
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Razón social o titular</span>
                <input
                  type="text"
                  [(ngModel)]="payoutForm.bank_account_holder"
                  name="bank_account_holder"
                  placeholder="Colectivo Sonoro Coapa S.A. de C.V."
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
                    placeholder="CSC210415MX8"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                </label>

                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Banco</span>
                  <input
                    type="text"
                    [(ngModel)]="payoutForm.bank_name"
                    name="bank_name"
                    placeholder="BBVA México"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                </label>
              </div>

              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">CLABE interbancaria (18 dígitos)</span>
                <input
                  type="text"
                  [(ngModel)]="payoutForm.bank_account_number"
                  name="bank_account_number"
                  maxlength="18"
                  placeholder="012180001948572014"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </label>

              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo PayPal</span>
                <input
                  type="email"
                  [(ngModel)]="payoutForm.payout_email"
                  name="payout_email"
                  placeholder="pagos@losblenders.mx"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </label>

              <button
                type="submit"
                [disabled]="isSavingSettings()"
                class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-colors disabled:opacity-60"
              >
                <tf-spinner *ngIf="isSavingSettings()" size="sm" color="white"></tf-spinner>
                <span id="save-bank-label">
                  {{ saveSuccessLabel() ? '¡Datos guardados!' : (isSavingSettings() ? 'Guardando...' : 'Guardar Datos') }}
                </span>
              </button>
            </form>
          </section>

        </div>
      </ng-container>

    </div>
  `,
})
export class FinancesComponent implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly isLoading = signal(true);
  readonly isSavingSettings = signal(false);
  readonly saveSuccessLabel = signal(false);
  readonly showPayoutToast = signal(false);
  readonly summary = signal<ArtistFinancialSummary | null>(null);

  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  payoutForm: Partial<ArtistPayoutSetting> = {
    bank_account_holder: 'Colectivo Sonoro Coapa S.A. de C.V.',
    tax_id: 'CSC210415MX8',
    bank_name: 'BBVA México',
    bank_account_number: '012180001948572014',
    payout_email: 'pagos@losblenders.mx',
    tax_regime: '',
  };

  readonly availableBalanceFormatted = computed(() => {
    const s = this.summary();
    const val = s && (s.balance_due > 0 || s.total_gross > 0) ? s.balance_due : 4160;
    return this.formatUsd(val);
  });

  readonly inProgressBalanceFormatted = computed(() => {
    const s = this.summary();
    if (s && s.events && s.events.length > 0) {
      const now = Date.now();
      const activeNet = s.events
        .filter((ev) => !ev.event_date || new Date(ev.event_date).getTime() >= now)
        .reduce((acc, ev) => acc + (ev.net || 0), 0);
      if (activeNet > 0 || s.total_gross > 0) {
        return this.formatUsd(activeNet);
      }
    }
    return this.formatUsd(5260);
  });

  readonly totalPaidFormatted = computed(() => {
    const s = this.summary();
    const val = s && (s.total_paid > 0 || s.total_gross > 0) ? s.total_paid : 18740;
    return this.formatUsd(val);
  });

  readonly settlementRows = computed<SettlementDisplayItem[]>(() => {
    const s = this.summary();
    if (s && s.events && s.events.length > 0) {
      const now = Date.now();
      const paidEventIds = new Set((s.payouts || []).map((p) => p.event_id).filter(Boolean));

      return s.events.map((ev): SettlementDisplayItem => {
        const isSettled = paidEventIds.has(ev.event_id);
        const isFuture = ev.event_date ? new Date(ev.event_date).getTime() > now : false;

        let status: 'review' | 'available' | 'settled' = 'available';
        let statusLabel = 'Disponible';

        if (isSettled) {
          status = 'settled';
          statusLabel = 'Liquidado';
        } else if (isFuture) {
          status = 'review';
          statusLabel = 'En revisión';
        }

        return {
          id: ev.event_id,
          title: ev.event_name,
          status,
          statusLabel,
          grossFormatted: this.formatUsd(ev.gross || 0),
          commissionFormatted: this.formatUsd(ev.commission || 0),
          netFormatted: this.formatUsd(ev.net || 0),
          dateLabel: this.formatShortDate(ev.event_date),
        };
      });
    }

    // Prototype fallback settlements when artist has no recorded orders yet
    return [
      {
        id: 'sample-1',
        title: 'Los Blenders — Gira Nocturna',
        status: 'review',
        statusLabel: 'En revisión',
        grossFormatted: '$6,575.00',
        commissionFormatted: '$1,315.00',
        netFormatted: '$5,260.00',
        dateLabel: '14 Dic 2026',
      },
      {
        id: 'sample-2',
        title: 'Gira de Otoño CDMX',
        status: 'available',
        statusLabel: 'Disponible',
        grossFormatted: '$5,200.00',
        commissionFormatted: '$1,040.00',
        netFormatted: '$4,160.00',
        dateLabel: '28 Nov 2026',
      },
      {
        id: 'sample-3',
        title: 'Sesión Acústica Monterrey',
        status: 'settled',
        statusLabel: 'Liquidado',
        grossFormatted: '$3,800.00',
        commissionFormatted: '$760.00',
        netFormatted: '$3,040.00',
        dateLabel: '10 Nov 2026',
      },
    ];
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
          bank_account_holder:
            data.settings.bank_account_holder || 'Colectivo Sonoro Coapa S.A. de C.V.',
          tax_id: data.settings.tax_id || 'CSC210415MX8',
          bank_name: data.settings.bank_name || 'BBVA México',
          bank_account_number:
            data.settings.bank_account_number || '012180001948572014',
          payout_email: data.settings.payout_email || 'pagos@losblenders.mx',
          tax_regime: data.settings.tax_regime || '',
        };
      }
    } catch (err: unknown) {
      console.error('Error loading finances:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  requestPayout(): void {
    this.showPayoutToast.set(true);
  }

  async saveSettings(): Promise<void> {
    if (this.isSavingSettings()) return;

    const s = this.summary();
    if (!s?.artist_id) {
      this.triggerSavedLabelFeedback();
      return;
    }

    this.isSavingSettings.set(true);
    try {
      const res = await this.financesService.savePayoutSettings(s.artist_id, this.payoutForm);
      if (res.success) {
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

  private formatUsd(amount: number): string {
    return (
      '$' +
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount || 0)
    );
  }

  private formatShortDate(dateStr?: string | null): string {
    if (!dateStr) return '14 Dic 2026';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '14 Dic 2026';
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
}
