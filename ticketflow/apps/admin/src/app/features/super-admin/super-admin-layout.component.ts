import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-super-admin-layout',
  standalone: true,
  imports: [RouterModule],
  template: `
    <div class="flex flex-col gap-gutter-lg">
      <!-- Super-Admin Tab Navigation Bar -->
      <div class="border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
        <nav aria-label="Navegación Super-Admin" class="flex items-center gap-2 sm:gap-3 overflow-x-auto">
          <a
            routerLink="/super-admin"
            [routerLinkActiveOptions]="{ exact: true }"
            routerLinkActive
            #metricsRla="routerLinkActive"
            [class]="metricsRla.isActive
              ? 'px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold shadow-sm transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'
              : 'px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'"
          >
            <i class="fa-solid fa-chart-pie" aria-hidden="true"></i>
            <span>Métricas Globales</span>
          </a>

          <a
            routerLink="/super-admin/venues"
            routerLinkActive
            #venuesRla="routerLinkActive"
            [class]="venuesRla.isActive
              ? 'px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold shadow-sm transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'
              : 'px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'"
          >
            <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
            <span>Moderar Recintos</span>
          </a>

          <a
            routerLink="/super-admin/users"
            routerLinkActive
            #usersRla="routerLinkActive"
            [class]="usersRla.isActive
              ? 'px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold shadow-sm transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'
              : 'px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors duration-state-change whitespace-nowrap inline-flex items-center gap-2'"
          >
            <i class="fa-solid fa-users-gear" aria-hidden="true"></i>
            <span>Gestionar Usuarios & Roles</span>
          </a>
        </nav>
      </div>

      <!-- Tab Content Area -->
      <router-outlet></router-outlet>
    </div>
  `,
})
export class SuperAdminLayoutComponent {}
