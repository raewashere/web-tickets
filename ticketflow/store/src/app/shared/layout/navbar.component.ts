import { Component, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '@ticketflow/data-access';
import { ThemeService } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-navbar',
  standalone: true,
  imports: [RouterModule, FormsModule, NgClass],
  template: `
    <header class="sticky top-0 z-40 bg-light-inverse-surface/95 backdrop-blur-md text-light-inverse-on-surface border-b border-light-outline-variant/20 shadow-md">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-gutter-sm">
        <!-- Brand Mark -->
        <a routerLink="/" class="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary rounded-md px-1 shrink-0" aria-label="BoletoCoqueto Inicio">
          <span class="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-tertiary text-light-on-tertiary shadow-sm">
            <i class="fa-solid fa-ticket" aria-hidden="true"></i>
          </span>
          <span class="font-headline text-title-lg tracking-tight text-light-inverse-on-surface">
            Boleto<span class="text-light-tertiary">Coqueto</span>
          </span>
        </a>
    
        <!-- Desktop Global Search -->
        <form
          (ngSubmit)="onSearchSubmit()"
          class="hidden lg:flex items-center flex-1 max-w-sm mx-4 relative"
          >
          <span class="absolute left-3 text-light-inverse-on-surface/50 text-xs pointer-events-none" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="search"
            [(ngModel)]="searchQuery"
            name="navbarSearch"
            placeholder="Buscar shows, artistas..."
            aria-label="Buscar eventos"
            class="w-full pl-9 pr-3 py-1.5 rounded-full bg-light-inverse-on-surface/10 text-light-inverse-on-surface placeholder:text-light-inverse-on-surface/50 border border-light-inverse-on-surface/15 focus:outline-none focus:ring-2 focus:ring-light-tertiary font-body text-xs transition-colors"
            />
        </form>
    
        <!-- Primary Navigation -->
        <nav aria-label="Navegación principal" class="hidden md:flex items-center gap-gutter-lg">
          <a
            routerLink="/search"
            routerLinkActive="text-light-tertiary"
            class="font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary transition-colors duration-state-change"
            >
            Cartelera
          </a>
          <a
            routerLink="/my-tickets"
            routerLinkActive="text-light-tertiary"
            class="font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary transition-colors duration-state-change"
            >
            Mis Boletos
          </a>
          <a
            href="https://admin.boletocoqueto.com/"
            target="_blank"
            rel="noopener noreferrer"
            class="font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary transition-colors duration-state-change"
            >
            Vende tus Boletos
          </a>
        </nav>
    
        <!-- Global Actions -->
        <div class="flex items-center gap-gutter-sm shrink-0">
          <!-- Theme Toggle Button -->
          <button
            id="theme-toggle"
            type="button"
            (click)="themeService.toggleTheme()"
            aria-label="Cambiar tema claro u oscuro"
            class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-inverse-on-surface/10 text-light-inverse-on-surface hover:bg-light-inverse-on-surface/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary transition-colors"
            >
            <i id="theme-icon" class="fa-solid" [ngClass]="themeService.isDark() ? 'fa-sun text-light-tertiary' : 'fa-moon'" aria-hidden="true"></i>
          </button>
    
          <!-- Guest State -->
          @if (!auth.isAuthenticated()) {
            <a
              routerLink="/login"
              class="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-md border border-light-inverse-on-surface/25 text-light-inverse-on-surface font-label text-label-lg hover:bg-light-inverse-on-surface/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary transition-colors"
              >
              Entrar
            </a>
            <a
              routerLink="/register"
              class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-opacity shadow-sm"
              >
              Registro
            </a>
          }
    
          <!-- Authenticated State -->
          @if (auth.isAuthenticated()) {
            <div class="relative">
              <button
                type="button"
                (click)="toggleUserMenu()"
                class="flex items-center gap-2 px-3 py-2 rounded-md bg-light-inverse-on-surface/10 hover:bg-light-inverse-on-surface/20 text-light-inverse-on-surface font-label text-label-sm border border-light-outline-variant/20 transition-colors"
                >
                @if (auth.avatarUrl()) {
                  <img
                    [src]="auth.avatarUrl()!"
                    [alt]="userName"
                    class="w-6 h-6 rounded-full object-cover"
                    />
                }
                @if (!auth.avatarUrl()) {
                  <div
                    class="w-6 h-6 rounded-full bg-light-secondary text-light-on-secondary font-bold flex items-center justify-center text-xs"
                    >
                    {{ userInitial }}
                  </div>
                }
                <span class="max-w-[100px] truncate hidden md:inline">{{ userName }}</span>
                <i class="fa-solid fa-chevron-down text-xs opacity-70" aria-hidden="true"></i>
              </button>
              @if (showMenu()) {
                <div
                  class="absolute right-0 mt-2 w-56 rounded-xl bg-light-inverse-surface text-light-inverse-on-surface shadow-2xl border border-light-outline-variant/20 py-2 z-50"
                  >
                  <div class="px-4 py-2 border-b border-light-outline-variant/20">
                    <p class="text-xs font-bold truncate">{{ userName }}</p>
                    <p class="text-[11px] text-light-inverse-on-surface/60 truncate">{{ auth.user()?.email }}</p>
                  </div>
                  <a
                    routerLink="/my-tickets"
                    (click)="showMenu.set(false)"
                    class="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:bg-light-inverse-on-surface/10 text-light-inverse-on-surface/85 hover:text-light-tertiary transition-colors"
                    >
                    <i class="fa-solid fa-ticket text-light-secondary" aria-hidden="true"></i>
                    <span>Mis Boletos Comprados</span>
                  </a>
                  <button
                    type="button"
                    (click)="onLogout()"
                    class="w-full text-left px-4 py-2.5 text-xs font-semibold text-dark-error hover:bg-light-error/15 border-t border-light-outline-variant/20 flex items-center gap-2"
                    >
                    <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                    <span>Cerrar Sesión</span>
                  </button>
                </div>
              }
            </div>
          }
    
          <!-- Mobile Hamburger Toggle -->
          <button
            type="button"
            (click)="toggleMobileMenu()"
            class="md:hidden p-2 rounded-md bg-light-inverse-on-surface/10 text-light-inverse-on-surface hover:bg-light-inverse-on-surface/20 transition-colors"
            aria-label="Abrir menú de navegación"
            >
            <i class="fa-solid" [ngClass]="mobileMenuOpen() ? 'fa-xmark' : 'fa-bars'" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    
      <!-- Mobile Menu Dropdown -->
      @if (mobileMenuOpen()) {
        <div class="md:hidden bg-light-inverse-surface border-t border-light-outline-variant/20 px-4 py-4 space-y-3">
          <!-- Mobile Search -->
          <form (ngSubmit)="onSearchSubmit()" class="relative flex items-center">
            <span class="absolute left-3 text-light-inverse-on-surface/50 text-xs pointer-events-none" aria-hidden="true">
              <i class="fa-solid fa-magnifying-glass"></i>
            </span>
            <input
              type="search"
              [(ngModel)]="searchQuery"
              name="mobileSearch"
              placeholder="Buscar shows, artistas..."
              aria-label="Buscar eventos"
              class="w-full pl-9 pr-3 py-2 rounded-md bg-light-inverse-on-surface/10 text-light-inverse-on-surface placeholder:text-light-inverse-on-surface/50 border border-light-inverse-on-surface/15 focus:outline-none focus:ring-2 focus:ring-light-tertiary font-body text-sm"
              />
          </form>
          <nav class="flex flex-col gap-1.5">
            <a
              routerLink="/search"
              routerLinkActive="text-light-tertiary"
              (click)="mobileMenuOpen.set(false)"
              class="px-3 py-2 rounded-md font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary hover:bg-light-inverse-on-surface/10 transition-colors"
              >
              Cartelera
            </a>
            <a
              routerLink="/my-tickets"
              routerLinkActive="text-light-tertiary"
              (click)="mobileMenuOpen.set(false)"
              class="px-3 py-2 rounded-md font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary hover:bg-light-inverse-on-surface/10 transition-colors"
              >
              Mis Boletos
            </a>
            <a
              href="https://admin.boletocoqueto.com/"
              target="_blank"
              rel="noopener noreferrer"
              (click)="mobileMenuOpen.set(false)"
              class="px-3 py-2 rounded-md font-label text-label-lg text-light-inverse-on-surface/85 hover:text-light-tertiary hover:bg-light-inverse-on-surface/10 transition-colors"
              >
              Vende tus Boletos
            </a>
          </nav>
          @if (!auth.isAuthenticated()) {
            <div class="pt-2 border-t border-light-outline-variant/20 grid grid-cols-2 gap-2">
              <a
                routerLink="/login"
                (click)="mobileMenuOpen.set(false)"
                class="inline-flex items-center justify-center w-full py-2 rounded-md border border-light-inverse-on-surface/25 text-light-inverse-on-surface font-label text-label-sm hover:bg-light-inverse-on-surface/10 transition-colors"
                >
                Entrar
              </a>
              <a
                routerLink="/register"
                (click)="mobileMenuOpen.set(false)"
                class="inline-flex items-center justify-center w-full py-2 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold hover:opacity-90 transition-opacity"
                >
                Registro
              </a>
            </div>
          }
          @if (auth.isAuthenticated()) {
            <div class="pt-2 border-t border-light-outline-variant/20">
              <button
                type="button"
                (click)="onLogout()"
                class="w-full py-2 px-3 rounded-md text-left text-sm font-semibold text-dark-error hover:bg-light-error/15 flex items-center gap-2"
                >
                <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                <span>Cerrar Sesión ({{ userName }})</span>
              </button>
            </div>
          }
        </div>
      }
    </header>
    `,
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);

  searchQuery = '';
  readonly showMenu = signal(false);
  readonly mobileMenuOpen = signal(false);

  get userName(): string {
    const u = this.auth.user();
    if (!u) return 'Usuario';
    return (u.user_metadata?.['full_name'] as string) || (u.email ? u.email.split('@')[0] : 'Usuario');
  }

  get userInitial(): string {
    return (this.userName[0] || 'U').toUpperCase();
  }

  toggleUserMenu(): void {
    this.showMenu.update((v) => !v);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((v) => !v);
  }

  onSearchSubmit(): void {
    const q = this.searchQuery.trim();
    this.mobileMenuOpen.set(false);
    if (q) {
      this.router.navigate(['/search'], { queryParams: { q } });
    } else {
      this.router.navigate(['/search']);
    }
  }

  async onLogout(): Promise<void> {
    this.showMenu.set(false);
    this.mobileMenuOpen.set(false);
    await this.auth.logout();
    this.router.navigate(['/']);
  }
}
