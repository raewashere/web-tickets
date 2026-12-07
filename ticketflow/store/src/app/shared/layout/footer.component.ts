import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'store-footer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <!-- Shared Store App Footer -->
    <footer class="bg-light-inverse-surface text-light-inverse-on-surface border-t border-light-outline-variant/20">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
        <div class="flex flex-col md:flex-row items-center justify-between gap-gutter-md">
          <div class="flex items-center gap-2.5">
            <a routerLink="/" class="flex items-center gap-2">
              <span class="inline-flex items-center justify-center w-7 h-7 rounded-md bg-light-tertiary text-light-on-tertiary text-xs shadow-sm">
                <i class="fa-solid fa-ticket" aria-hidden="true"></i>
              </span>
              <span class="font-headline text-title-lg text-light-inverse-on-surface">
                Boleto<span class="text-light-tertiary">Coqueto</span>
              </span>
            </a>
            <span class="font-label text-label-sm text-light-inverse-on-surface/65">
              · boletocoqueto.com
            </span>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-label text-label-sm text-light-inverse-on-surface/80">
            <a routerLink="/search" class="hover:text-light-tertiary transition-colors">Explorar Cartelera</a>
            <a routerLink="/my-tickets" class="hover:text-light-tertiary transition-colors">Mis Boletos</a>
            <a routerLink="/vender" class="hover:text-light-tertiary transition-colors">Para Organizadores</a>
            <a
              href="https://admin.boletocoqueto.com/"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-light-tertiary transition-colors"
            >
              Vende tus Boletos
            </a>
            <a routerLink="/privacy" class="hover:text-light-tertiary transition-colors">Aviso de Privacidad</a>
            <a routerLink="/privacy" fragment="garantia" class="hover:text-light-tertiary transition-colors">Garantía del Comprador</a>
            <a href="mailto:soporte@boletocoqueto.com" class="hover:text-light-tertiary transition-colors">Soporte</a>
          </div>
        </div>

        <div class="pt-4 border-t border-light-inverse-on-surface/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-light-inverse-on-surface/60">
          <span>© 2026 BoletoCoqueto. Todos los derechos reservados.</span>
          <span class="inline-flex items-center gap-1.5 text-light-tertiary font-medium">
            <i class="fa-brands fa-paypal" aria-hidden="true"></i>
            Pagos seguros con PayPal · Boletos QR verificados
          </span>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {}
