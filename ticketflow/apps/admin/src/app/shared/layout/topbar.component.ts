import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <header class="lg:hidden sticky top-0 z-40 bg-light-inverse-surface text-light-inverse-on-surface px-4 h-16 flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/20">
      <div class="flex items-center gap-2.5">
        <button
          id="sidebar-open"
          type="button"
          aria-label="Abrir menú"
          (click)="toggleSidebar.emit()"
          class="w-10 h-10 rounded-md flex items-center justify-center hover:bg-light-inverse-on-surface/10 transition-colors"
        >
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
        <a routerLink="/dashboard" class="font-headline text-title-lg text-light-inverse-on-surface">
          Boleto<span class="text-light-tertiary">Coqueto</span>
        </a>
      </div>

      <span
        *ngIf="routeMode() === 'access-control'"
        class="inline-flex items-center gap-1.5 bg-light-tertiary-container text-light-on-tertiary-container px-3 py-1 rounded-full font-label text-label-sm"
      >
        <i class="fa-solid fa-door-open text-xs" aria-hidden="true"></i>
        <span>Puerta abierta</span>
      </span>

      <button
        *ngIf="routeMode() === 'event-form'"
        type="button"
        (click)="triggerActionBtn('publish-event-btn')"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
      >
        <span>Publicar</span>
      </button>

      <button
        *ngIf="routeMode() === 'finances'"
        type="button"
        (click)="triggerActionBtn('request-payout-btn')"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
      >
        <span>Solicitar Pago</span>
      </button>

      <a
        *ngIf="routeMode() === 'venues'"
        routerLink="/venues/new"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
      >
        <span>Nuevo Recinto</span>
      </a>

      <button
        *ngIf="routeMode() === 'artist-profile'"
        type="button"
        (click)="triggerActionBtn('save-profile-btn')"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
      >
        <span>Guardar</span>
      </button>

      <a
        *ngIf="routeMode() === 'default'"
        routerLink="/events/new"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 transition-opacity"
      >
        <span>Crear Evento</span>
      </a>
    </header>
  `,
})
export class TopbarComponent {
  private readonly router = inject(Router);
  @Output() toggleSidebar = new EventEmitter<void>();

  readonly routeMode = signal<
    'default' | 'access-control' | 'event-form' | 'finances' | 'venues' | 'artist-profile'
  >('default');

  constructor() {
    this.updateRouteState(this.router.url);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.updateRouteState(e.urlAfterRedirects));
  }

  private updateRouteState(url: string): void {
    if (url.includes('access-control')) {
      this.routeMode.set('access-control');
    } else if (url.includes('/events/new') || /\/events\/[^/]+\/edit/.test(url)) {
      this.routeMode.set('event-form');
    } else if (url.includes('/finances')) {
      this.routeMode.set('finances');
    } else if (url.includes('/venues')) {
      this.routeMode.set('venues');
    } else if (url.includes('/artist/profile')) {
      this.routeMode.set('artist-profile');
    } else {
      this.routeMode.set('default');
    }
  }

  triggerActionBtn(id: string): void {
    const btn = document.getElementById(id);
    if (btn) {
      btn.click();
    }
  }
}
