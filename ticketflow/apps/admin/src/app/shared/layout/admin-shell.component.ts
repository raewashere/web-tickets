import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { TopbarComponent } from './topbar.component';
import { ToastContainerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, SidebarComponent, TopbarComponent, ToastContainerComponent],
  template: `
    <div class="min-h-screen bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface flex flex-col lg:flex-row font-body antialiased">
      <tf-toast-container></tf-toast-container>

      <!-- Mobile Top Bar -->
      <app-topbar (toggleSidebar)="isSidebarOpen = !isSidebarOpen"></app-topbar>

      <!-- Fixed Desktop Sidebar (256px) / Mobile Drawer -->
      <app-sidebar
        [isOpen]="isSidebarOpen"
        (closeSidebar)="isSidebarOpen = false"
      ></app-sidebar>

      <!-- Main Content Area -->
      <div class="flex-1 flex flex-col min-w-0 lg:pl-64 transition-all duration-300">
        <main class="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
})
export class AdminShellComponent {
  isSidebarOpen = false;
}
