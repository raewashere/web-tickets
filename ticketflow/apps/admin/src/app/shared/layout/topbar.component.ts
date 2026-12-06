import { Component, EventEmitter, Output, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '@ticketflow/data-access';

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

      <a
        *ngIf="quickAction() === 'new-venue'"
        routerLink="/venues/new"
        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold hover:opacity-90 transition-opacity"
      >
        <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
        <span>Recinto</span>
      </a>

      <a
        *ngIf="quickAction() === 'new-event'"
        routerLink="/events/new"
        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold hover:opacity-90 transition-opacity"
      >
        <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
        <span>Evento</span>
      </a>
    </header>
  `,
})
export class TopbarComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  @Output() toggleSidebar = new EventEmitter<void>();

  readonly quickAction = signal<'none' | 'new-event' | 'new-venue'>('none');

  constructor() {
    this.updateRouteState(this.router.url);
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => this.updateRouteState(e.urlAfterRedirects));
  }

  private updateRouteState(url: string): void {
    const roles = this.auth.roles();
    const isDoormanOnly =
      roles.includes('doorman') && !roles.includes('admin') && !roles.includes('artist');

    if (isDoormanOnly) {
      this.quickAction.set('none');
      return;
    }

    const cleanUrl = url.split('?')[0].split('#')[0];
    if (cleanUrl === '/venues') {
      this.quickAction.set('new-venue');
    } else if (cleanUrl === '/dashboard' || cleanUrl === '/events') {
      this.quickAction.set('new-event');
    } else {
      this.quickAction.set('none');
    }
  }
}
