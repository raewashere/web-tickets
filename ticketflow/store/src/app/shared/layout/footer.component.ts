import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { BrandLogoComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-footer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <!-- Shared Store App Footer -->
    <footer class="bg-light-inverse-surface text-light-inverse-on-surface border-t border-light-outline-variant/20">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
        <div class="flex items-center gap-2.5">
          <a routerLink="/" class="flex items-center gap-2">
            <span class="inline-flex items-center justify-center w-7 h-7 rounded-md bg-light-tertiary text-light-on-tertiary text-xs shadow-sm">
              <i class="fa-solid fa-ticket" aria-hidden="true"></i>
            </span>
            <span class="font-headline text-title-lg text-light-inverse-on-surface">
              Boleto<span class="text-light-tertiary">Coqueto</span>
            </span>
          </a>
          <span data-design-text-token="label-sm" class="font-label text-label-sm text-light-inverse-on-surface/65">
            · boletocoqueto.com
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-gutter-lg font-label text-label-sm text-light-inverse-on-surface/80">
          <a routerLink="/" fragment="eventos" class="hover:text-light-tertiary transition-colors">Explorar Eventos</a>
          <a routerLink="/my-tickets" class="hover:text-light-tertiary transition-colors">Mis Boletos</a>
          <a routerLink="/" fragment="vender" class="hover:text-light-tertiary transition-colors">Panel de Artistas</a>
          <span class="inline-flex items-center gap-1.5 text-light-tertiary">
            <i class="fa-brands fa-paypal" aria-hidden="true"></i> Pagos seguros con PayPal
          </span>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {}
