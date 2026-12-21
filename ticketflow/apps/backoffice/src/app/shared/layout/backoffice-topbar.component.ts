import { Component, inject, output } from '@angular/core';
import { NgClass } from '@angular/common';
import { AuthService } from '@ticketflow/data-access';
import { ThemeService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-backoffice-topbar',
  standalone: true,
  imports: [NgClass],
  template: `
    <header class="sticky top-0 z-30 flex items-center justify-between h-16 px-4 lg:px-8 bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant/20">
      <div class="flex items-center gap-3">
        <!-- Hamburger button (mobile) -->
        <button
          type="button"
          class="w-10 h-10 -ml-2 rounded-md flex items-center justify-center text-light-inverse-on-surface/75 hover:text-light-inverse-on-surface hover:bg-light-inverse-on-surface/10 lg:hidden transition-colors"
          (click)="toggleSidebar.emit()"
          aria-label="Abrir menú"
          >
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
    
        <div class="flex items-center gap-2.5">
          <span class="inline-block w-2.5 h-2.5 rounded-full bg-light-tertiary animate-pulse" aria-hidden="true"></span>
          <h2 class="font-title text-label-lg sm:text-title-lg text-light-inverse-on-surface tracking-tight">
            Plataforma Global Backoffice
          </h2>
        </div>
      </div>
    
      <!-- Right controls -->
      <div class="flex items-center gap-3">
        <!-- Theme Toggle Button -->
        <button
          type="button"
          (click)="theme.toggleTheme()"
          class="w-9 h-9 rounded-full bg-light-inverse-on-surface/10 hover:bg-light-inverse-on-surface/20 flex items-center justify-center text-light-inverse-on-surface transition-colors duration-state-change"
          [attr.aria-label]="theme.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          [title]="theme.isDark() ? 'Modo Claro' : 'Modo Oscuro'"
          >
          <i class="fa-solid text-sm" [ngClass]="theme.isDark() ? 'fa-sun text-light-tertiary' : 'fa-moon'" aria-hidden="true"></i>
        </button>
    
        <div class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-inverse-on-surface/10 border border-light-inverse-on-surface/15">
          <div class="w-7 h-7 rounded-full bg-light-tertiary text-light-on-tertiary font-label text-label-sm font-bold flex items-center justify-center overflow-hidden shrink-0">
            @if (auth.avatarUrl()) {
              <img
                [src]="auth.avatarUrl()!"
                [alt]="auth.user()?.email || 'Avatar'"
                class="w-7 h-7 object-cover"
                />
            }
            @if (!auth.avatarUrl()) {
              <span>{{ userInitial }}</span>
            }
          </div>
          <span class="font-label text-label-sm text-light-inverse-on-surface hidden sm:inline truncate max-w-[180px]">
            {{ auth.user()?.email }}
          </span>
        </div>
      </div>
    </header>
    `,
})
export class BackofficeTopbarComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);

  readonly toggleSidebar = output<void>();

  get userInitial(): string {
    const email = this.auth.user()?.email || 'A';
    return email.charAt(0).toUpperCase();
  }
}
