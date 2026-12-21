import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackofficeService } from '../../services/backoffice.service';
import type { AdminArtistFinancialItem } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-admin-payouts',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
            Dispersión Central de Fondos
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Control de Liquidaciones y Pagos
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Revisa la responsabilidad financiera de la plataforma en MXN y registra las transferencias realizadas a los artistas.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadOverview()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Balances</span>
        </button>
      </div>
    
      <!-- Loading state -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Calculando saldos y pasivos globales...</p>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Main Financial Content -->
      @if (!isLoading()) {
        <div class="flex flex-col gap-gutter-xl">
          <!-- Platform Liability KPI Banner -->
          <section
            aria-label="Pasivo financiero total"
            class="p-6 sm:p-8 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface border border-light-outline-variant/20 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
            <div class="space-y-2">
              <span class="inline-block px-3 py-0.5 rounded-full bg-light-tertiary/20 text-light-tertiary border border-light-tertiary/30 font-label text-label-sm uppercase tracking-wider">
                Pasivo Financiero Total
              </span>
              <p class="font-body text-body-sm text-light-inverse-on-surface/75">
                Suma de saldos netos pendientes de dispersar a todos los artistas:
              </p>
              <p class="font-mono text-headline-lg font-bold text-light-tertiary tabular-nums">
                \${{ totalPlatformLiability() | number:'1.2-2' }} <span class="text-body-sm font-normal text-light-inverse-on-surface/70">MXN</span>
              </p>
            </div>
            <div class="flex items-center gap-4">
              <div class="p-4 rounded-lg bg-light-inverse-on-surface/10 border border-light-inverse-on-surface/15 text-right">
                <span class="font-label text-label-sm text-light-inverse-on-surface/70 block">Artistas con saldo</span>
                <span class="font-mono text-headline-md font-bold text-light-inverse-on-surface tabular-nums">{{ artistsWithBalanceCount() }}</span>
              </div>
            </div>
          </section>
          <!-- Filters & Search -->
          <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
            <div class="w-full md:max-w-md relative">
              <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
                <i class="fa-solid fa-magnifying-glass"></i>
              </span>
              <input
                type="text"
                [(ngModel)]="searchQuery"
                aria-label="Buscar artista, email o CLABE"
                placeholder="Buscar artista, email o CLABE..."
                class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                />
            </div>
            <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <button
                type="button"
                (click)="selectedFilter.set('all')"
              [ngClass]="selectedFilter() === 'all'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
                class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
                >
                Todos ({{ artists().length }})
              </button>
              <button
                type="button"
                (click)="selectedFilter.set('with_balance')"
              [ngClass]="selectedFilter() === 'with_balance'
                ? 'bg-light-tertiary text-light-on-tertiary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
                class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
                >
                Pendientes por Pagar ({{ artistsWithBalanceCount() }})
              </button>
              <button
                type="button"
                (click)="selectedFilter.set('settled')"
              [ngClass]="selectedFilter() === 'settled'
                ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
                class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors"
                >
                Al Corriente
              </button>
            </div>
          </div>
          <!-- Artists Financial Overview Table -->
          @if (filteredArtists().length > 0) {
            <div
              class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
              >
              <div class="overflow-x-auto">
                <table class="w-full text-left font-body text-body-sm border-collapse">
                  <thead>
                    <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                      <th class="py-3.5 px-4 sm:px-6">Artista</th>
                      <th class="py-3.5 px-4 text-right">Ventas Brutas</th>
                      <th class="py-3.5 px-4 text-right">Comisión BC</th>
                      <th class="py-3.5 px-4 text-right">Ganancia Neta</th>
                      <th class="py-3.5 px-4 text-right">Total Pagado</th>
                      <th class="py-3.5 px-4 text-right">Saldo por Pagar</th>
                      <th class="py-3.5 px-4">Cuenta Bancaria</th>
                      <th class="py-3.5 px-4 sm:px-6 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                    @for (artist of filteredArtists(); track artist) {
                      <tr
                        class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                        >
                        <td class="py-4 px-4 sm:px-6">
                          <div class="flex items-center gap-3">
                            @if (artist.photo_url) {
                              <img
                                [src]="artist.photo_url"
                                [alt]="artist.artist_name"
                                class="w-9 h-9 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                                />
                            }
                            @if (!artist.photo_url) {
                              <div
                                class="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label font-bold flex items-center justify-center text-xs shrink-0"
                                >
                                <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                              </div>
                            }
                            <div>
                              <span class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{{ artist.artist_name }}</span>
                              <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ artist.artist_email || 'Sin correo' }}</span>
                            </div>
                          </div>
                        </td>
                        <td class="py-4 px-4 text-right font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                          \${{ artist.total_gross | number:'1.2-2' }}
                        </td>
                        <td class="py-4 px-4 text-right font-mono text-mono-md text-light-primary dark:text-dark-primary font-semibold tabular-nums whitespace-nowrap">
                          \${{ artist.total_commission | number:'1.2-2' }}
                        </td>
                        <td class="py-4 px-4 text-right font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                          \${{ artist.net_earnings | number:'1.2-2' }}
                        </td>
                        <td class="py-4 px-4 text-right font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                          \${{ artist.total_paid | number:'1.2-2' }}
                        </td>
                        <td class="py-4 px-4 text-right font-mono text-mono-md font-bold tabular-nums whitespace-nowrap">
                          @if (artist.balance_due > 0) {
                            <span
                              class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                              >
                              \${{ artist.balance_due | number:'1.2-2' }} MXN
                            </span>
                          }
                          @if (artist.balance_due === 0) {
                            <span
                              class="text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60"
                              >
                              \${{ artist.balance_due | number:'1.2-2' }} MXN
                            </span>
                          }
                        </td>
                        <td class="py-4 px-4">
                          @if (artist.bank_account_number) {
                            <div class="space-y-0.5 font-mono text-label-sm tabular-nums">
                              <p class="font-bold text-light-on-surface dark:text-dark-on-surface">{{ artist.bank_name || 'Banco' }} — {{ artist.bank_account_number }}</p>
                              <p class="text-light-on-surface-variant dark:text-dark-on-surface-variant">RFC: {{ artist.tax_id || 'Sin RFC' }}</p>
                            </div>
                          }
                          @if (!artist.bank_account_number) {
                            <span class="font-body text-label-sm text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70 italic">
                              Sin datos bancarios
                            </span>
                          }
                        </td>
                        <td class="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            (click)="openPayoutModal(artist)"
                            [disabled]="artist.balance_due <= 0"
                            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-35 ml-auto"
                            >
                            <i class="fa-solid fa-credit-card" aria-hidden="true"></i>
                            <span>Liquidar Pago</span>
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
          <!-- Empty State -->
          @if (filteredArtists().length === 0) {
            <div
              class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
              >
              <span class="text-3xl block text-light-outline dark:text-dark-outline">
                <i class="fa-solid fa-credit-card" aria-hidden="true"></i>
              </span>
              <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No hay registros de liquidación</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Revisa los términos del filtro o del buscador.</p>
            </div>
          }
        </div>
      }
    
      <!-- Modal para Registrar Liquidaciones -->
      @if (selectedArtistForPayout()) {
        <div class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div class="bg-light-surface-container-high dark:bg-dark-surface-container-high rounded-xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border border-light-outline-variant dark:border-dark-outline-variant">
            <div class="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-4">
              <div>
                <span class="inline-block px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
                  Registrar Dispersión
                </span>
                <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-1">
                  Liquidar a {{ selectedArtistForPayout()!.artist_name }}
                </h2>
              </div>
              <button
                type="button"
                (click)="closePayoutModal()"
                aria-label="Cerrar modal"
                class="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors"
                >
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>
            <!-- Bank info banner -->
            <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 space-y-1 font-mono text-label-sm tabular-nums">
              <p class="font-bold text-light-on-surface dark:text-dark-on-surface">
                Banco: {{ selectedArtistForPayout()!.bank_name || 'No especificado' }}
              </p>
              <p class="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                CLABE: {{ selectedArtistForPayout()!.bank_account_number || 'No especificada' }}
              </p>
              <p class="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                RFC: {{ selectedArtistForPayout()!.tax_id || 'No especificado' }}
              </p>
            </div>
            <!-- Form payout -->
            <form (ngSubmit)="submitPayout()" class="flex flex-col gap-gutter-md">
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Monto a Liquidar (MXN)</span>
                <input
                  type="number"
                  step="0.01"
                  [(ngModel)]="payoutForm.amount"
                  name="amount"
                  required
                  [max]="selectedArtistForPayout()!.balance_due"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md font-bold tabular-nums"
                  />
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Saldo pendiente disponible: <strong class="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">\${{ selectedArtistForPayout()!.balance_due | number:'1.2-2' }} MXN</strong>
                </span>
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Método de Dispersión</span>
                <select
                  [(ngModel)]="payoutForm.method"
                  name="method"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  >
                  <option value="bank_transfer">Transferencia Interbancaria (SPEI)</option>
                  <option value="paypal">PayPal Payouts</option>
                  <option value="manual">Efectivo / Cheque / Manual</option>
                </select>
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Código de Referencia / Folio SPEI</span>
                <input
                  type="text"
                  [(ngModel)]="payoutForm.reference"
                  name="reference"
                  placeholder="Ej. SPEI-98420491823"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md"
                  />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">URL de Comprobante / Recibo (opcional)</span>
                <input
                  type="url"
                  [(ngModel)]="payoutForm.receipt_url"
                  name="receipt_url"
                  placeholder="https://..."
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Notas / Observaciones</span>
                <textarea
                  [(ngModel)]="payoutForm.notes"
                  name="notes"
                  rows="2"
                  placeholder="Comentarios adicionales sobre el pago..."
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                ></textarea>
              </label>
              <div class="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  (click)="closePayoutModal()"
                  class="px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors"
                  >
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="isSubmittingPayout() || payoutForm.amount <= 0"
                  class="px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                  @if (isSubmittingPayout()) {
                    <span>Procesando...</span>
                  }
                  @if (!isSubmittingPayout()) {
                    <span>Confirmar y Registrar Pago</span>
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
    `,
})
export class AdminPayoutsComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly artists = signal<AdminArtistFinancialItem[]>([]);

  searchQuery = '';
  readonly selectedFilter = signal<'all' | 'with_balance' | 'settled'>('all');

  selectedArtistForPayout = signal<AdminArtistFinancialItem | null>(null);
  isSubmittingPayout = signal(false);

  payoutForm = {
    amount: 0,
    method: 'bank_transfer',
    reference: '',
    notes: '',
    receipt_url: '',
  };

  readonly totalPlatformLiability = computed(() =>
    this.artists().reduce((sum, a) => sum + (a.balance_due || 0), 0)
  );

  readonly artistsWithBalanceCount = computed(
    () => this.artists().filter((a) => a.balance_due > 0).length
  );

  readonly filteredArtists = computed(() => {
    let list = this.artists();
    const filter = this.selectedFilter();

    if (filter === 'with_balance') {
      list = list.filter((a) => a.balance_due > 0);
    } else if (filter === 'settled') {
      list = list.filter((a) => a.balance_due === 0);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.artist_name.toLowerCase().includes(q) ||
          (a.artist_email && a.artist_email.toLowerCase().includes(q)) ||
          (a.bank_account_number && a.bank_account_number.toLowerCase().includes(q))
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadOverview();
  }

  async loadOverview(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getAllArtistsFinancialOverview();
      this.artists.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar balances de liquidación.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  openPayoutModal(artist: AdminArtistFinancialItem): void {
    this.selectedArtistForPayout.set(artist);
    this.payoutForm = {
      amount: artist.balance_due,
      method: 'bank_transfer',
      reference: '',
      notes: '',
      receipt_url: '',
    };
  }

  closePayoutModal(): void {
    this.selectedArtistForPayout.set(null);
  }

  async submitPayout(): Promise<void> {
    const artist = this.selectedArtistForPayout();
    if (!artist) return;

    this.isSubmittingPayout.set(true);

    try {
      await this.backofficeService.createPayoutRecord({
        artist_id: artist.artist_id,
        amount: this.payoutForm.amount,
        method: this.payoutForm.method,
        reference: this.payoutForm.reference,
        notes: this.payoutForm.notes,
        receipt_url: this.payoutForm.receipt_url,
      });

      this.toast.success(
        'Liquidación Registrada',
        `Se registró el pago de $${Number(this.payoutForm.amount).toFixed(2)} MXN para ${artist.artist_name}.`
      );
      this.closePayoutModal();
      await this.loadOverview();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al registrar liquidación.';
      this.toast.error('Error al Registrar Liquidación', msg);
    } finally {
      this.isSubmittingPayout.set(false);
    }
  }
}
