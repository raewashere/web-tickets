import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BackofficeService } from '../../services/backoffice.service';
import type { AdminArtistFinancialItem } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-artists-list',
  standalone: true,
  imports: [FormsModule, RouterModule, SpinnerComponent, DecimalPipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
            Directorio de Creadores
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Artistas & Balances Financieros
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Consulta los artistas registrados, sus datos fiscales y su balance neto pendiente de pago en MXN.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadArtists()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Lista</span>
        </button>
      </div>
    
      <!-- Search & Filters -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <div class="w-full md:max-w-md relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por artista, email o RFC"
            placeholder="Buscar por artista, email o RFC..."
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
            Con Saldo por Pagar
          </button>
        </div>
      </div>
    
      <!-- Loading state -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando directorio de artistas...</p>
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
    
      <!-- Artists Table -->
      @if (!isLoading() && filteredArtists().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-body-sm border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="py-3.5 px-4 sm:px-6">Artista</th>
                  <th class="py-3.5 px-4">Eventos</th>
                  <th class="py-3.5 px-4 text-right">Ventas Brutas</th>
                  <th class="py-3.5 px-4 text-right">Comisión BC</th>
                  <th class="py-3.5 px-4 text-right">Saldo por Pagar</th>
                  <th class="py-3.5 px-4">Datos Bancarios / RFC</th>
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
                            class="w-10 h-10 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                            />
                        }
                        @if (!artist.photo_url) {
                          <div
                            class="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label font-bold flex items-center justify-center text-sm shrink-0"
                            >
                            <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                          </div>
                        }
                        <div>
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface block">{{ artist.artist_name }}</span>
                          <span class="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{{ artist.artist_email || 'Sin correo' }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-4 font-mono text-mono-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {{ artist.total_events }} shows
                    </td>
                    <td class="py-4 px-4 text-right font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      \${{ artist.total_gross | number:'1.2-2' }} MXN
                    </td>
                    <td class="py-4 px-4 text-right font-mono text-mono-md text-light-primary dark:text-dark-primary font-semibold tabular-nums whitespace-nowrap">
                      \${{ artist.total_commission | number:'1.2-2' }} MXN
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
                          Sin CLABE registrada
                        </span>
                      }
                    </td>
                    <td class="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                      <a
                        routerLink="/payouts"
                        class="inline-flex items-center justify-center px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
                        >
                        Ver Liquidaciones
                      </a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredArtists().length === 0) {
        <div
          class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
          >
          <span class="text-3xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No se encontraron artistas</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Ajusta los términos de búsqueda o filtros.</p>
        </div>
      }
    </div>
    `,
})
export class ArtistsListComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly artists = signal<AdminArtistFinancialItem[]>([]);

  searchQuery = '';
  readonly selectedFilter = signal<'all' | 'with_balance'>('all');

  readonly filteredArtists = computed(() => {
    let list = this.artists();
    if (this.selectedFilter() === 'with_balance') {
      list = list.filter((a) => a.balance_due > 0);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.artist_name.toLowerCase().includes(q) ||
          (a.artist_email && a.artist_email.toLowerCase().includes(q)) ||
          (a.tax_id && a.tax_id.toLowerCase().includes(q))
      );
    }
    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadArtists();
  }

  async loadArtists(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.backofficeService.getAllArtistsFinancialOverview();
      this.artists.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar artistas.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }
}
