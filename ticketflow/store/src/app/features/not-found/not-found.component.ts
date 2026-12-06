import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'store-not-found',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <main class="min-h-[75vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-16">
      <div class="max-w-xl w-full text-center p-8 sm:p-10 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col items-center gap-gutter-lg">
        <!-- Visual Icon / Badge -->
        <div class="relative inline-block">
          <div class="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-light-inverse-surface border border-light-outline-variant/30 shadow-md flex items-center justify-center mx-auto relative overflow-hidden">
            <div class="absolute inset-0 bg-gradient-to-tr from-light-primary/40 via-transparent to-light-tertiary/20 opacity-80"></div>
            <i class="fa-solid fa-ticket text-4xl sm:text-5xl text-light-tertiary relative z-10" aria-hidden="true"></i>
          </div>
          <div class="absolute -bottom-2 -right-2 bg-light-error text-light-on-error font-mono text-mono-md font-bold tabular-nums px-2.5 py-0.5 rounded-full shadow-sm">
            404
          </div>
        </div>

        <!-- Text Content -->
        <div class="space-y-3">
          <span class="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container bg-light-primary-container dark:text-dark-on-primary-container dark:bg-dark-primary-container px-3.5 py-1 rounded-full inline-block">
            Error 404 · Fuera de cartelera
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            ¡Ups! No encontramos este escenario
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md mx-auto">
            Parece que el concierto que buscas ya terminó, cambió de fecha o la dirección URL no es correcta.
          </p>
        </div>

        <!-- Action CTAs -->
        <div class="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm pt-2 w-full sm:w-auto">
          <a routerLink="/" class="w-full sm:w-auto">
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary bg-transparent hover:bg-light-primary-container/50 dark:hover:bg-dark-primary-container/40 font-label text-label-lg transition-colors flex items-center justify-center gap-2"
            >
              <i class="fa-solid fa-house" aria-hidden="true"></i>
              <span>Ir al Inicio</span>
            </button>
          </a>

          <a routerLink="/search" class="w-full sm:w-auto">
            <button
              type="button"
              class="w-full sm:w-auto px-6 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity shadow-sm flex items-center justify-center gap-2"
            >
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <span>Explorar Cartelera</span>
            </button>
          </a>
        </div>

        <!-- Help box -->
        <div class="w-full pt-6 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            ¿Buscas tus entradas compradas?
            <a routerLink="/my-tickets" class="text-light-primary dark:text-dark-primary font-semibold hover:underline">
              Consulta tus boletos aquí
            </a>
            o revisa el correo de confirmación de tu compra.
          </p>
        </div>
      </div>
    </main>
  `,
})
export class NotFoundComponent {}
