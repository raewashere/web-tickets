import { Component, inject, input, output } from '@angular/core';

import { RouterModule } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
}

@Component({
  selector: 'app-backoffice-sidebar',
  standalone: true,
  imports: [RouterModule],
  template: `
    <!-- Mobile Backdrop -->
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden transition-opacity"
        (click)="closeSidebar.emit()"
      ></div>
    }
    
    <!-- Sidebar Container -->
    <aside
      class="fixed top-0 bottom-0 left-0 z-50 w-64 shrink-0 bg-light-inverse-surface text-light-inverse-on-surface flex flex-col justify-between min-h-screen border-r border-light-outline-variant/20 transition-transform duration-300 ease-in-out lg:translate-x-0"
      [class.translate-x-0]="isOpen()"
      [class.-translate-x-full]="!isOpen()"
      >
      <div class="flex flex-col gap-6 p-5 overflow-y-auto">
        <!-- Brand Header -->
        <div class="flex items-center justify-between gap-2">
          <a routerLink="/dashboard" class="flex items-center gap-2.5" (click)="closeSidebar.emit()">
            <span class="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-tertiary text-light-on-tertiary shrink-0">
              <i class="fa-solid fa-ticket" aria-hidden="true"></i>
            </span>
            <div>
              <span class="font-headline text-title-lg text-light-inverse-on-surface block leading-none">
                Boleto<span class="text-light-tertiary">Coqueto</span>
              </span>
              <span class="font-label text-label-sm text-light-inverse-on-surface/65">Backoffice Global</span>
            </div>
          </a>
    
          <button
            type="button"
            class="lg:hidden w-8 h-8 rounded-md flex items-center justify-center text-light-inverse-on-surface/75 hover:text-light-inverse-on-surface hover:bg-light-inverse-on-surface/10 transition-colors"
            (click)="closeSidebar.emit()"
            aria-label="Cerrar menú"
            >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
    
        <!-- Navigation Links -->
        <nav aria-label="Menú de backoffice" class="flex flex-col gap-1">
          @for (item of navItems; track item) {
            <a
              [routerLink]="item.route"
              [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
              routerLinkActive="!bg-light-inverse-on-surface/10 !text-light-tertiary border-r-4 border-light-tertiary"
              class="flex items-center gap-3 px-3.5 py-2.5 rounded-md text-light-inverse-on-surface/75 hover:text-light-inverse-on-surface hover:bg-light-inverse-on-surface/5 font-label text-label-lg transition-colors duration-state-change"
              (click)="closeSidebar.emit()"
              >
              <i [class]="item.icon + ' w-5 text-center'" aria-hidden="true"></i>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
      </div>
    
      <!-- User Footer -->
      <div class="p-5 border-t border-light-inverse-on-surface/15 flex flex-col gap-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-light-tertiary text-light-on-tertiary font-label font-bold flex items-center justify-center border border-light-tertiary text-sm overflow-hidden shrink-0">
            @if (auth.avatarUrl()) {
              <img
                [src]="auth.avatarUrl()!"
                [alt]="auth.user()?.email || 'Avatar'"
                class="w-full h-full object-cover"
                />
            }
            @if (!auth.avatarUrl()) {
              <span>{{ userInitial }}</span>
            }
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-label text-label-lg text-light-inverse-on-surface truncate">Super Admin</p>
            <p class="font-label text-label-sm text-light-inverse-on-surface/65 truncate">{{ auth.user()?.email }}</p>
          </div>
        </div>
    
        <button
          type="button"
          (click)="logout()"
          class="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md bg-light-inverse-on-surface/10 hover:bg-light-inverse-on-surface/20 text-light-inverse-on-surface hover:text-light-tertiary border border-light-inverse-on-surface/15 font-label text-label-sm transition-colors duration-state-change"
          >
          <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
          <span>Cerrar Sesión Backoffice</span>
        </button>
      </div>
    </aside>
    `,
})
export class BackofficeSidebarComponent {
  readonly auth = inject(AuthService);

  readonly isOpen = input(false);
  readonly closeSidebar = output<void>();

  readonly navItems: NavItem[] = [
    { label: 'Métricas Globales', route: '/dashboard', icon: 'fa-solid fa-chart-pie', exact: true },
    { label: 'Eventos Globales', route: '/events', icon: 'fa-solid fa-calendar-days' },
    { label: 'Artistas & Finanzas', route: '/artists', icon: 'fa-solid fa-microphone-lines' },
    { label: 'Liquidaciones / Payouts', route: '/payouts', icon: 'fa-solid fa-credit-card' },
    { label: 'Gestión de Reembolsos', route: '/refunds', icon: 'fa-solid fa-rotate-left' },
    { label: 'Moderar Recintos', route: '/venues', icon: 'fa-solid fa-location-dot' },
    { label: 'Usuarios y Roles', route: '/users', icon: 'fa-solid fa-users-gear' },
    { label: 'Auditoría de Seguridad', route: '/security', icon: 'fa-solid fa-shield-halved' },
  ];

  get userInitial(): string {
    const email = this.auth.user()?.email || 'S';
    return email.charAt(0).toUpperCase();
  }

  async logout(): Promise<void> {
    await this.auth.logout();
  }
}
