import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FinancesService } from '../../finances/finances.service';
import type { AdminArtistFinancialItem } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

type PayoutFilter = 'all' | 'with_balance' | 'settled';

@Component({
  selector: 'app-admin-payouts',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-lg">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-flex items-center px-3 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm font-bold uppercase tracking-wider mb-2">
            Super-Admin Central
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Control Global de Liquidaciones & Pagos
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Supervisa los balances netos generados por los artistas, audita retenciones de comisión y registra transferencias de liquidación en MXN.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadOverview()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-bold hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-state-change self-start sm:self-auto"
          >
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
          <span>Actualizar Balances</span>
        </button>
      </div>
    
      <!-- Feedback Toast -->
      @if (feedbackMessage()) {
        <div
          class="p-4 rounded-xl flex items-center justify-between gap-3 transition-all font-body text-body-sm font-semibold border"
        [ngClass]="feedbackType() === 'success'
          ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container border-light-tertiary/40 dark:border-dark-tertiary/40 text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
          : 'bg-light-error-container dark:bg-dark-error-container border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container'"
          >
          <div class="flex items-center gap-3">
            <i
              class="fa-solid"
              [ngClass]="feedbackType() === 'success' ? 'fa-circle-check text-light-on-tertiary-container dark:text-dark-on-tertiary-container' : 'fa-triangle-exclamation text-light-error dark:text-dark-error'"
              aria-hidden="true"
            ></i>
            <span>{{ feedbackMessage() }}</span>
          </div>
          <button
            type="button"
            (click)="feedbackMessage.set(null)"
            aria-label="Cerrar notificación"
            class="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-black/10 transition-colors"
            >
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Summary KPI Row -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <!-- Pasivo Total / Saldo Pendiente Plataforma -->
        <div class="p-5 rounded-xl bg-light-tertiary-container dark:bg-dark-tertiary-container border border-light-tertiary dark:border-dark-tertiary/60 flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm font-bold uppercase tracking-wider text-light-on-tertiary-container dark:text-dark-on-tertiary-container">
              Pasivo por Liquidar
            </span>
            <i class="fa-solid fa-clock text-light-on-tertiary-container dark:text-dark-on-tertiary-container" aria-hidden="true"></i>
          </div>
          <p class="font-mono text-headline-md font-bold text-light-on-tertiary-container dark:text-dark-on-tertiary-container tabular-nums">
            \${{ totalPlatformBalanceDue() | number:'1.2-2' }}
            <span class="font-label text-label-sm font-medium opacity-80">MXN</span>
          </p>
          <span class="font-label text-label-sm text-light-on-tertiary-container/80 dark:text-dark-on-tertiary-container/80">
            Total pendiente en plataforma
          </span>
        </div>
    
        <!-- Total Liquidado Histórico -->
        <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <span class="font-label text-label-sm font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Liquidado Histórico
          </span>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            \${{ totalPlatformPaid() | number:'1.2-2' }}
            <span class="font-label text-label-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
          </p>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Transferido a artistas
          </span>
        </div>
    
        <!-- Ventas Brutas Totales -->
        <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <span class="font-label text-label-sm font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Volumen Neto Procesado
          </span>
          <p class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            \${{ totalPlatformNet() | number:'1.2-2' }}
            <span class="font-label text-label-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
          </p>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Venta neta acumulada
          </span>
        </div>
    
        <!-- Artistas Registrados -->
        <div class="p-5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
          <span class="font-label text-label-sm font-bold uppercase tracking-wider text-light-primary dark:text-dark-primary">
            Artistas en Liquidación
          </span>
          <p class="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
            {{ artists().length }}
          </p>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Artistas registrados
          </span>
        </div>
      </div>
    
      <!-- Search & Filters -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <!-- Search Input -->
        <div class="w-full md:max-w-md relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por nombre de artista, correo, RFC o CLABE"
            placeholder="Buscar por nombre de artista, correo, RFC o CLABE..."
            class="w-full pl-10 pr-4 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
          <span class="absolute left-3.5 top-2.5 text-light-outline dark:text-dark-outline text-sm">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </span>
        </div>
    
        <!-- Filter tabs -->
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedFilter.set('all')"
            [class]="selectedFilter() === 'all'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Todos ({{ artists().length }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('with_balance')"
            [class]="selectedFilter() === 'with_balance'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-tertiary text-light-on-tertiary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-tertiary-container/70 dark:bg-dark-tertiary-container/70 text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 hover:opacity-90 transition-colors duration-state-change'"
            >
            Con Saldo Pendiente ({{ artistsWithPendingBalanceCount() }})
          </button>
          <button
            type="button"
            (click)="selectedFilter.set('settled')"
            [class]="selectedFilter() === 'settled'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-secondary/40 dark:border-dark-secondary/40 hover:opacity-90 transition-colors duration-state-change'"
            >
            Liquidados Al Día
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando balances de artistas...
          </p>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredArtists().length === 0) {
        <div
          class="py-16 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-8 space-y-3"
          >
          <i class="fa-solid fa-building-columns text-4xl text-light-outline dark:text-dark-outline block mb-2" aria-hidden="true"></i>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            No se encontraron artistas
          </h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm mx-auto">
            No hay registros que coincidan con la búsqueda o filtro aplicado.
          </p>
        </div>
      }
    
      <!-- Table of Artists & Balances -->
      @if (!isLoading() && filteredArtists().length > 0) {
        <div
          class="overflow-hidden rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="p-3.5 pl-5">Artista</th>
                  <th class="p-3.5">Eventos</th>
                  <th class="p-3.5">Venta Bruta</th>
                  <th class="p-3.5">Comisión</th>
                  <th class="p-3.5 text-light-primary dark:text-dark-primary">Neto Ganado</th>
                  <th class="p-3.5">Total Pagado</th>
                  <th class="p-3.5 text-light-on-tertiary-container dark:text-dark-tertiary">Saldo Pendiente</th>
                  <th class="p-3.5">Datos Bancarios</th>
                  <th class="p-3.5 pr-5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (a of filteredArtists(); track a) {
                  <tr
                    class="hover:bg-light-surface-variant/40 dark:hover:bg-dark-surface-variant/40 transition-colors duration-state-change"
                    >
                    <!-- Artist Info -->
                    <td class="p-3.5 pl-5">
                      <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm font-bold flex items-center justify-center shrink-0 overflow-hidden">
                          @if (a.photo_url) {
                            <img [src]="a.photo_url" [alt]="a.artist_name" class="w-full h-full object-cover" />
                          }
                          @if (!a.photo_url) {
                            <span>{{ a.artist_name.charAt(0) }}</span>
                          }
                        </div>
                        <div>
                          <div class="font-body text-body-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                            {{ a.artist_name }}
                          </div>
                          <div class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {{ a.artist_email || 'Sin email registrado' }}
                          </div>
                        </div>
                      </div>
                    </td>
                    <!-- Events count -->
                    <td class="p-3.5 font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {{ a.total_events }}
                    </td>
                    <!-- Gross -->
                    <td class="p-3.5 font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      \${{ a.total_gross | number:'1.2-2' }}
                    </td>
                    <!-- Commission -->
                    <td class="p-3.5 font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      -\${{ a.total_commission | number:'1.2-2' }}
                    </td>
                    <!-- Net -->
                    <td class="p-3.5 font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
                      \${{ a.net_earnings | number:'1.2-2' }}
                    </td>
                    <!-- Total Paid -->
                    <td class="p-3.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      \${{ a.total_paid | number:'1.2-2' }}
                    </td>
                    <!-- Balance Due -->
                    <td
                  [class]="a.balance_due > 0
                    ? 'p-3.5 font-mono text-mono-md font-bold tabular-nums text-light-on-tertiary-container dark:text-dark-tertiary'
                    : 'p-3.5 font-mono text-mono-md font-bold tabular-nums text-light-outline dark:text-dark-outline'"
                      >
                      \${{ a.balance_due | number:'1.2-2' }}
                    </td>
                    <!-- Banking Data -->
                    <td class="p-3.5">
                      @if (a.bank_account_number) {
                        <div class="space-y-0.5">
                          <div class="font-body text-body-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                            {{ a.bank_name || 'Banco' }}
                          </div>
                          <div class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            CLABE: {{ a.bank_account_number }}
                          </div>
                          @if (a.tax_id) {
                            <div class="font-mono text-label-sm text-light-outline dark:text-dark-outline tabular-nums">
                              RFC: {{ a.tax_id }}
                            </div>
                          }
                        </div>
                      }
                      @if (!a.bank_account_number) {
                        <span
                          class="text-light-error dark:text-dark-error font-label text-label-sm font-semibold inline-flex items-center gap-1"
                          >
                          <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Sin cuenta CLABE
                        </span>
                      }
                    </td>
                    <!-- Action Button -->
                    <td class="p-3.5 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        (click)="openDisperseModal(a)"
                    [class]="a.balance_due > 0
                      ? 'px-3.5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold hover:opacity-90 transition-opacity duration-state-change inline-flex items-center gap-1.5 ml-auto'
                      : 'px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90 transition-opacity duration-state-change inline-flex items-center gap-1.5 ml-auto'"
                        >
                        <i class="fa-solid fa-money-bill-transfer" aria-hidden="true"></i>
                        <span>{{ a.balance_due > 0 ? 'Liquidar Saldo' : 'Registrar Pago' }}</span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Disperse / Payout Modal -->
      @if (selectedArtistForPayout()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
          <div class="relative w-full max-w-lg bg-light-surface-container-high dark:bg-dark-surface-container-high rounded-xl p-6 sm:p-8 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              (click)="closeModal()"
              aria-label="Cerrar modal de liquidación"
              class="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-bold flex items-center justify-center transition-colors"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Header -->
            <div class="space-y-1">
              <span class="px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm font-bold uppercase tracking-wider inline-block">
                Dispersión Financiera
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Registrar Liquidación a Artista
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Artista: <strong class="text-light-on-surface dark:text-dark-on-surface">{{ selectedArtistForPayout()!.artist_name }}</strong> · Saldo pendiente:
                <strong class="font-mono text-mono-md font-bold text-light-on-tertiary-container dark:text-dark-tertiary tabular-nums">
                  \${{ selectedArtistForPayout()!.balance_due | number:'1.2-2' }} MXN
                </strong>
              </p>
            </div>
            <!-- Bank Account Info Alert -->
            <div class="p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface space-y-1">
              <div class="font-label text-label-lg font-bold flex items-center gap-1.5 text-light-primary dark:text-dark-primary">
                <i class="fa-solid fa-building-columns" aria-hidden="true"></i>
                <span>Datos de Destino del Artista:</span>
              </div>
              @if (selectedArtistForPayout()!.bank_account_number) {
                <p class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed tabular-nums">
                  <strong class="text-light-on-surface dark:text-dark-on-surface">{{ selectedArtistForPayout()!.bank_name }}</strong> · CLABE:
                  <strong class="text-light-on-surface dark:text-dark-on-surface">{{ selectedArtistForPayout()!.bank_account_number }}</strong>
                  @if (selectedArtistForPayout()!.tax_id) {
                    <span> · RFC: {{ selectedArtistForPayout()!.tax_id }}</span>
                  }
                </p>
              }
              @if (!selectedArtistForPayout()!.bank_account_number) {
                <p class="font-label text-label-sm text-light-error dark:text-dark-error font-bold flex items-center gap-1.5">
                  <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                  <span>El artista aún no ha capturado su CLABE interbancaria en su perfil financiero.</span>
                </p>
              }
            </div>
            <!-- Payout Form -->
            <div class="space-y-3.5">
              <!-- Amount -->
              <div class="space-y-1">
                <label for="payout-amount" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Importe a Liquidar (MXN):*
                </label>
                <input
                  id="payout-amount"
                  type="number"
                  [(ngModel)]="payoutAmount"
                  min="1"
                  step="0.01"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md font-bold tabular-nums"
                  />
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <!-- Method -->
                <div class="space-y-1">
                  <label for="payout-method" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Método de Dispersión:*
                  </label>
                  <select
                    id="payout-method"
                    [(ngModel)]="payoutMethod"
                    class="w-full px-3 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                    >
                    <option value="bank_transfer">Transferencia SPEI</option>
                    <option value="paypal">PayPal Payouts</option>
                    <option value="manual">Pago Manual / Efectivo</option>
                  </select>
                </div>
                <!-- Reference SPEI -->
                <div class="space-y-1">
                  <label for="payout-reference" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Folio / Clave de Rastreo SPEI:*
                  </label>
                  <input
                    id="payout-reference"
                    type="text"
                    [(ngModel)]="payoutReference"
                    placeholder="Ej. SPEI2026090812345"
                    class="w-full px-3 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-mono text-mono-md tabular-nums"
                    />
                </div>
              </div>
              <!-- Receipt URL (optional) -->
              <div class="space-y-1">
                <label for="payout-receipt-url" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  URL Comprobante o Factura (Opcional):
                </label>
                <input
                  id="payout-receipt-url"
                  type="url"
                  [(ngModel)]="payoutReceiptUrl"
                  placeholder="https://storage.../comprobante.pdf"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
              </div>
              <!-- Notes -->
              <div class="space-y-1">
                <label for="payout-notes" class="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Notas / Concepto:
                </label>
                <input
                  id="payout-notes"
                  type="text"
                  [(ngModel)]="payoutNotes"
                  placeholder="Ej. Liquidación taquilla eventos Septiembre 2026"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
              </div>
              <!-- Error in modal -->
              @if (modalError()) {
                <p class="text-light-error dark:text-dark-error font-label text-label-sm font-bold">
                  {{ modalError() }}
                </p>
              }
            </div>
            <!-- Actions -->
            <div class="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                (click)="closeModal()"
                [disabled]="isSubmittingPayout()"
                class="px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg font-bold transition-colors disabled:opacity-50"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="submitPayout()"
                [disabled]="isSubmittingPayout()"
                class="px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity duration-state-change inline-flex items-center gap-2 disabled:opacity-50"
                >
                @if (isSubmittingPayout()) {
                  <tf-spinner size="sm" />
                }
                <span>{{ isSubmittingPayout() ? 'Registrando...' : 'Confirmar y Aplicar Pago' }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class AdminPayoutsComponent implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly isLoading = signal(true);
  readonly artists = signal<AdminArtistFinancialItem[]>([]);
  readonly selectedFilter = signal<PayoutFilter>('all');
  searchQuery = '';

  // Disperse Modal State
  readonly selectedArtistForPayout = signal<AdminArtistFinancialItem | null>(null);
  payoutAmount = 0;
  payoutMethod = 'bank_transfer';
  payoutReference = '';
  payoutReceiptUrl = '';
  payoutNotes = '';
  readonly isSubmittingPayout = signal(false);
  readonly modalError = signal<string | null>(null);

  // Feedback Toast
  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  // Stats
  readonly totalPlatformBalanceDue = computed(() =>
    this.artists().reduce((sum, a) => sum + (Number(a.balance_due) || 0), 0)
  );

  readonly totalPlatformPaid = computed(() =>
    this.artists().reduce((sum, a) => sum + (Number(a.total_paid) || 0), 0)
  );

  readonly totalPlatformNet = computed(() =>
    this.artists().reduce((sum, a) => sum + (Number(a.net_earnings) || 0), 0)
  );

  readonly artistsWithPendingBalanceCount = computed(() =>
    this.artists().filter((a) => Number(a.balance_due) > 0).length
  );

  readonly filteredArtists = computed(() => {
    let list = this.artists();
    const filter = this.selectedFilter();

    if (filter === 'with_balance') {
      list = list.filter((a) => Number(a.balance_due) > 0);
    } else if (filter === 'settled') {
      list = list.filter((a) => Number(a.balance_due) === 0);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.artist_name.toLowerCase().includes(q) ||
          a.artist_email?.toLowerCase().includes(q) ||
          a.bank_name?.toLowerCase().includes(q) ||
          a.bank_account_number?.toLowerCase().includes(q) ||
          a.tax_id?.toLowerCase().includes(q)
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadOverview();
  }

  async loadOverview(): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.financesService.getAllArtistsFinancialOverview();
      this.artists.set(data);
    } catch (err: any) {
      console.error('Error loading admin payouts overview:', err);
      this.feedbackType.set('error');
      this.feedbackMessage.set(err.message || 'Error al cargar los balances de liquidación.');
    } finally {
      this.isLoading.set(false);
    }
  }

  openDisperseModal(artist: AdminArtistFinancialItem): void {
    this.selectedArtistForPayout.set(artist);
    this.payoutAmount = Number(artist.balance_due) || 0;
    this.payoutMethod = 'bank_transfer';
    this.payoutReference = '';
    this.payoutReceiptUrl = '';
    this.payoutNotes = `Liquidación de taquilla para ${artist.artist_name}`;
    this.modalError.set(null);
  }

  closeModal(): void {
    this.selectedArtistForPayout.set(null);
    this.modalError.set(null);
  }

  async submitPayout(): Promise<void> {
    const a = this.selectedArtistForPayout();
    if (!a) return;

    if (this.payoutAmount <= 0) {
      this.modalError.set('Ingresa un importe mayor a cero.');
      return;
    }

    this.isSubmittingPayout.set(true);
    this.modalError.set(null);

    try {
      const res = await this.financesService.createPayout(
        a.artist_id,
        null,
        this.payoutAmount,
        this.payoutMethod,
        this.payoutReference,
        this.payoutNotes,
        this.payoutReceiptUrl
      );

      if (res.success) {
        this.closeModal();
        this.feedbackType.set('success');
        this.feedbackMessage.set(res.message || 'Pago registrado y aplicado al balance exitosamente.');
        await this.loadOverview();
      } else {
        this.modalError.set(res.error || 'Error al procesar la liquidación.');
      }
    } catch (err: any) {
      this.modalError.set(err.message || 'Error inesperado al registrar el pago.');
    } finally {
      this.isSubmittingPayout.set(false);
    }
  }
}
