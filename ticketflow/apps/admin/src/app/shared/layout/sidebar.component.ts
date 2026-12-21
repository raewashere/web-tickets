import { Component, OnInit, inject, signal, input, output } from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { ThemeService } from '@ticketflow/shared-ui';
import { ArtistsService } from '../../features/artists/artists.service';
import type { ArtistWithType } from '@ticketflow/models';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterModule, NgClass],
  template: `
    <!-- Mobile Backdrop -->
    @if (isOpen()) {
      <button
        type="button"
        aria-label="Cerrar menú lateral"
        class="fixed inset-0 z-40 w-full h-full bg-black/60 backdrop-blur-sm lg:hidden transition-opacity cursor-default"
        (click)="closeSidebar.emit()"
      ></button>
    }
    
    <!-- Fixed Desktop Sidebar (256px) / Mobile Drawer -->
    <aside
      id="admin-sidebar"
      class="fixed top-0 bottom-0 left-0 z-50 w-64 shrink-0 bg-light-inverse-surface text-light-inverse-on-surface flex flex-col justify-between min-h-screen border-r border-light-outline-variant/20 transition-transform duration-300 ease-in-out lg:translate-x-0"
      [class.translate-x-0]="isOpen()"
      [class.-translate-x-full]="!isOpen()"
      >
      <div class="flex flex-col gap-6 p-5 overflow-y-auto">
        <!-- Brand Header -->
        <div class="flex items-center justify-between gap-2">
          <a
            [routerLink]="auth.isDoormanOnly() ? '/access-control' : '/dashboard'"
            class="flex items-center gap-2.5"
            (click)="closeSidebar.emit()"
            >
            <span class="inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-tertiary text-light-on-tertiary">
              <i class="fa-solid fa-ticket" aria-hidden="true"></i>
            </span>
            <div>
              <span class="font-headline text-title-lg text-light-inverse-on-surface block leading-none">
                Boleto<span class="text-light-tertiary">Coqueto</span>
              </span>
              <span class="font-label text-label-sm text-light-inverse-on-surface/65">
                {{ auth.isDoormanOnly() ? 'Control de Acceso' : 'Panel Admin' }}
              </span>
            </div>
          </a>
          <button
            id="sidebar-close"
            type="button"
            aria-label="Cerrar menú"
            (click)="closeSidebar.emit()"
            class="lg:hidden w-8 h-8 rounded-md flex items-center justify-center text-light-inverse-on-surface/75 hover:bg-light-inverse-on-surface/10"
            >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
    
        <!-- Navigation Links -->
        <nav aria-label="Menú de artista" class="flex flex-col gap-1">
          @for (item of visibleNavItems; track item) {
            <a
              [routerLink]="item.route"
              [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
              routerLinkActive="!bg-light-inverse-on-surface/10 !text-light-tertiary border-r-4 border-light-tertiary"
              class="flex items-center gap-3 px-3.5 py-2.5 rounded-md text-light-inverse-on-surface/75 hover:bg-light-inverse-on-surface/5 hover:text-light-inverse-on-surface font-label text-label-lg transition-colors"
              (click)="closeSidebar.emit()"
              >
              <i [class]="item.icon + ' w-5 text-center'" aria-hidden="true"></i>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
      </div>
    
      <!-- Bottom Artist/Staff Identity & Theme Controls -->
      <div class="p-5 border-t border-light-inverse-on-surface/15 flex flex-col gap-4">
        @if (!auth.isDoormanOnly()) {
          <a
            routerLink="/artist/profile"
            (click)="closeSidebar.emit()"
            class="flex items-center gap-3 group"
            >
            @if (artistPhotoUrl) {
              <img
                [src]="artistPhotoUrl"
                [alt]="displayName"
                class="w-10 h-10 rounded-full object-cover border border-light-tertiary shrink-0"
                />
            }
            @if (!artistPhotoUrl) {
              <div
                class="w-10 h-10 rounded-full bg-light-tertiary text-light-on-tertiary font-bold flex items-center justify-center border border-light-tertiary shrink-0 text-sm"
                >
                {{ userInitial }}
              </div>
            }
            <div class="min-w-0">
              <p class="font-label text-label-lg text-light-inverse-on-surface truncate group-hover:text-light-tertiary transition-colors">
                {{ displayName }}
              </p>
              <p class="font-label text-label-sm text-light-inverse-on-surface/65 truncate">
                {{ roleSubtitle }}
              </p>
            </div>
          </a>
        }
    
        @if (auth.isDoormanOnly()) {
          <div class="flex items-center gap-3">
            @if (artistPhotoUrl) {
              <img
                [src]="artistPhotoUrl"
                [alt]="displayName"
                class="w-10 h-10 rounded-full object-cover border border-light-tertiary shrink-0"
                />
            }
            @if (!artistPhotoUrl) {
              <div
                class="w-10 h-10 rounded-full bg-light-tertiary text-light-on-tertiary font-bold flex items-center justify-center border border-light-tertiary shrink-0 text-sm"
                >
                {{ userInitial }}
              </div>
            }
            <div class="min-w-0">
              <p class="font-label text-label-lg text-light-inverse-on-surface truncate">
                {{ displayName }}
              </p>
              <p class="font-label text-label-sm text-light-inverse-on-surface/65 truncate">
                {{ roleSubtitle }}
              </p>
            </div>
          </div>
        }
    
        <div class="flex items-center justify-between gap-2">
          <button
            id="theme-toggle"
            type="button"
            (click)="themeService.toggleTheme()"
            [attr.aria-label]="themeService.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-inverse-on-surface/10 text-light-inverse-on-surface hover:bg-light-inverse-on-surface/20 transition-colors"
            >
            <i
              id="theme-icon"
              class="fa-solid"
              [ngClass]="themeService.isDark() ? 'fa-sun text-light-tertiary' : 'fa-moon'"
              aria-hidden="true"
            ></i>
          </button>
    
          <button
            type="button"
            (click)="logout()"
            class="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-light-inverse-on-surface/75 hover:text-light-tertiary font-label text-label-sm transition-colors"
            >
            <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </aside>
    `,
})
export class SidebarComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private readonly artistsService = inject(ArtistsService);

  readonly artist = signal<ArtistWithType | null>(null);

  readonly isOpen = input(false);
  readonly closeSidebar = output<void>();

  private readonly artistNavItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard', icon: 'fa-solid fa-chart-pie', exact: true },
    { label: 'Mi Perfil', route: '/artist/profile', icon: 'fa-solid fa-microphone-lines' },
    { label: 'Eventos', route: '/events', icon: 'fa-solid fa-calendar-days' },
    { label: 'Recintos', route: '/venues', icon: 'fa-solid fa-location-dot' },
    { label: 'Control de Acceso', route: '/access-control', icon: 'fa-solid fa-qrcode' },
    { label: 'Finanzas', route: '/finances', icon: 'fa-solid fa-wallet' },
    { label: 'Reembolsos', route: '/refunds', icon: 'fa-solid fa-rotate-left' },
  ];

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();
    const user = this.auth.user();
    if (user && !this.auth.isDoormanOnly()) {
      try {
        const profile = await this.artistsService.getMyArtistProfile(user.id);
        this.artist.set(profile);
      } catch {
        // Optional artist profile
      }
    }
  }

  get visibleNavItems(): NavItem[] {
    if (this.auth.isDoormanOnly()) {
      return this.artistNavItems.filter((item) => item.route === '/access-control');
    }
    return this.artistNavItems;
  }

  get artistPhotoUrl(): string | null {
    return this.artist()?.photo_url || this.auth.avatarUrl() || null;
  }

  get displayName(): string {
    return (
      this.artist()?.name ||
      (this.auth.user()?.user_metadata?.['full_name'] as string) ||
      this.auth.user()?.email ||
      'Mi Cuenta'
    );
  }

  get roleSubtitle(): string {
    if (this.auth.isDoormanOnly()) {
      return 'Portero · Control de acceso';
    }
    return this.artist()?.artist_types?.name || this.auth.user()?.email || 'Portal de Artista';
  }

  get userInitial(): string {
    return this.displayName.charAt(0).toUpperCase();
  }

  async logout(): Promise<void> {
    await this.auth.logout();
  }
}
