import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ToastContainerComponent } from '@ticketflow/shared-ui';
import { BackofficeSidebarComponent } from './backoffice-sidebar.component';
import { BackofficeTopbarComponent } from './backoffice-topbar.component';

@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [
    RouterModule,
    ToastContainerComponent,
    BackofficeSidebarComponent,
    BackofficeTopbarComponent,
  ],
  template: `
    <div class="min-h-screen bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface flex font-body antialiased">
      <tf-toast-container></tf-toast-container>
      <!-- Sidebar -->
      <app-backoffice-sidebar
        [isOpen]="isSidebarOpen"
        (closeSidebar)="isSidebarOpen = false"
      ></app-backoffice-sidebar>

      <!-- Main Content Area -->
      <div class="flex-1 flex flex-col min-w-0 lg:pl-64 transition-all duration-300">
        <!-- Topbar -->
        <app-backoffice-topbar (toggleSidebar)="isSidebarOpen = !isSidebarOpen"></app-backoffice-topbar>

        <!-- Page Content -->
        <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
})
export class BackofficeShellComponent {
  isSidebarOpen = false;
}
