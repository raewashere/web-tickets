import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SuperAdminService } from '../super-admin.service';
import type { SuperAdminUserItem, RoleType } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe],
  template: `
    <div class="flex flex-col gap-gutter-lg">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-flex items-center px-3 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm font-bold uppercase tracking-wider mb-2">
            Administración de Usuarios
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Gestión Global de Usuarios y Roles
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Asigna o revoca manualmente permisos de Super-Admin, Artista, Portero o Comprador.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadUsers()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-bold hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-state-change self-start sm:self-auto"
          >
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
          <span>Actualizar Cuentas</span>
        </button>
      </div>
    
      <!-- Filters & Search Bar -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <!-- Search Input -->
        <div class="w-full md:max-w-md relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por correo o nombre de usuario"
            placeholder="Buscar por correo o nombre de usuario..."
            class="w-full pl-10 pr-4 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
          <span class="absolute left-3.5 top-2.5 text-light-outline dark:text-dark-outline text-sm">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </span>
        </div>
    
        <!-- Role Filter Tabs -->
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedRoleFilter.set('all')"
            [class]="selectedRoleFilter() === 'all'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Todos ({{ users().length }})
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('admin')"
            [class]="selectedRoleFilter() === 'admin'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Admins
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('artist')"
            [class]="selectedRoleFilter() === 'artist'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-tertiary text-light-on-tertiary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Artistas
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('doorman')"
            [class]="selectedRoleFilter() === 'doorman'
              ? 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-bold bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary transition-colors duration-state-change'
              : 'px-3.5 py-1.5 rounded-full font-label text-label-sm font-semibold bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90 transition-colors duration-state-change'"
            >
            Porteros
          </button>
        </div>
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando directorio de usuarios...
          </span>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Users Table Card -->
      @if (!isLoading() && filteredUsers().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm font-bold uppercase tracking-wider">
                <tr>
                  <th class="py-3.5 px-4 sm:px-6">Usuario</th>
                  <th class="py-3.5 px-4">Roles Activos</th>
                  <th class="py-3.5 px-4">Fecha Registro</th>
                  <th class="py-3.5 px-4 sm:px-6 text-right">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (u of filteredUsers(); track u) {
                  <tr
                    class="hover:bg-light-surface-variant/40 dark:hover:bg-dark-surface-variant/40 transition-colors duration-state-change"
                    >
                    <!-- Name & Avatar -->
                    <td class="py-4 px-4 sm:px-6">
                      <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden flex items-center justify-center font-label text-label-sm font-bold text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                          @if (u.avatar_url) {
                            <img
                              [src]="u.avatar_url"
                              [alt]="'Avatar de ' + (u.display_name || u.email)"
                              class="w-full h-full object-cover"
                              />
                          }
                          @if (!u.avatar_url) {
                            <span>
                              {{ (u.display_name || u.email || 'U').charAt(0).toUpperCase() }}
                            </span>
                          }
                        </div>
                        <div>
                          <p class="font-body text-body-sm font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">
                            {{ u.display_name || 'Sin nombre asignado' }}
                          </p>
                          <p class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {{ u.email }}
                          </p>
                        </div>
                      </div>
                    </td>
                    <!-- Roles Badges -->
                    <td class="py-4 px-4">
                      <div class="flex flex-wrap gap-1.5">
                        @if (u.roles.includes('admin')) {
                          <span
                            class="px-2.5 py-0.5 rounded-full font-label text-label-sm font-bold uppercase tracking-wider bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                            >
                            Admin
                          </span>
                        }
                        @if (u.roles.includes('artist')) {
                          <span
                            class="px-2.5 py-0.5 rounded-full font-label text-label-sm font-bold uppercase tracking-wider bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                            >
                            Artista
                          </span>
                        }
                        @if (u.roles.includes('doorman')) {
                          <span
                            class="px-2.5 py-0.5 rounded-full font-label text-label-sm font-bold uppercase tracking-wider bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                            >
                            Portero
                          </span>
                        }
                        @if (u.roles.includes('customer') || u.roles.length === 0) {
                          <span
                            class="px-2.5 py-0.5 rounded-full font-label text-label-sm bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            >
                            Comprador
                          </span>
                        }
                      </div>
                    </td>
                    <!-- Registered Date -->
                    <td class="py-4 px-4">
                      <span class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {{ u.created_at | date:'mediumDate' }}
                      </span>
                    </td>
                    <!-- Manage Roles Button -->
                    <td class="py-4 px-4 sm:px-6 text-right">
                      <button
                        type="button"
                        (click)="openRoleModal(u)"
                        class="px-3.5 py-1.5 rounded-md bg-light-surface dark:bg-dark-surface-container-low hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-bold transition-colors duration-state-change border border-light-outline-variant dark:border-dark-outline-variant inline-flex items-center gap-1.5 ml-auto"
                        >
                        <i class="fa-solid fa-gear" aria-hidden="true"></i>
                        <span>Gestionar Roles</span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && filteredUsers().length === 0) {
        <div
          class="p-12 text-center bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant space-y-2"
          >
          <i class="fa-solid fa-users text-3xl text-light-outline dark:text-dark-outline block mb-2" aria-hidden="true"></i>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            No se encontraron usuarios
          </h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Prueba cambiando los términos del buscador o el filtro de rol.
          </p>
        </div>
      }
    
      <!-- Role Management Modal -->
      @if (selectedUserForRole()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
          <button
            type="button"
            aria-label="Cerrar modal de roles"
            class="fixed inset-0 w-full h-full cursor-default"
            (click)="closeRoleModal()"
          ></button>
          <div
            class="bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant rounded-xl max-w-lg w-full shadow-2xl p-6 sm:p-8 space-y-6 relative z-10"
            >
            <button
              type="button"
              (click)="closeRoleModal()"
              aria-label="Cerrar modal de roles"
              class="absolute top-4 right-4 w-8 h-8 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant hover:opacity-80 text-light-on-surface dark:text-dark-on-surface flex items-center justify-center text-sm font-bold transition-opacity"
              >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
            <!-- Modal Header -->
            <div class="space-y-1">
              <span class="font-label text-label-sm font-bold text-light-primary dark:text-dark-primary uppercase tracking-wider block">
                Permisos de Acceso
              </span>
              <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Roles de {{ selectedUserForRole()!.display_name || selectedUserForRole()!.email }}
              </h2>
              <p class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {{ selectedUserForRole()!.email }}
              </p>
            </div>
            <!-- Roles Checkbox List -->
            <div class="space-y-3 border-y border-light-outline-variant dark:border-dark-outline-variant py-4">
              <!-- Admin -->
              <label class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 hover:border-light-error dark:hover:border-dark-error transition-colors cursor-pointer">
                <div class="space-y-0.5">
                  <span class="font-label text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <i class="fa-solid fa-bolt text-light-error dark:text-dark-error" aria-hidden="true"></i>
                    <span>Super-Administrador (admin)</span>
                  </span>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Acceso total a métricas, moderación de recintos y gestión de usuarios.
                  </p>
                </div>
                <input
                  type="checkbox"
                  [checked]="hasRole(selectedUserForRole()!, 'admin')"
                  (change)="toggleRole(selectedUserForRole()!, 'admin', $event)"
                  class="w-5 h-5 rounded accent-light-primary dark:accent-dark-primary focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary shrink-0"
                  />
              </label>
              <!-- Artist -->
              <label class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 hover:border-light-tertiary dark:hover:border-dark-tertiary transition-colors cursor-pointer">
                <div class="space-y-0.5">
                  <span class="font-label text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <i class="fa-solid fa-microphone text-light-on-tertiary-container dark:text-dark-tertiary" aria-hidden="true"></i>
                    <span>Artista / Creador (artist)</span>
                  </span>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Creación de eventos, localidades, cupones y recintos.
                  </p>
                </div>
                <input
                  type="checkbox"
                  [checked]="hasRole(selectedUserForRole()!, 'artist')"
                  (change)="toggleRole(selectedUserForRole()!, 'artist', $event)"
                  class="w-5 h-5 rounded accent-light-primary dark:accent-dark-primary focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary shrink-0"
                  />
              </label>
              <!-- Doorman -->
              <label class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 hover:border-light-secondary dark:hover:border-dark-secondary transition-colors cursor-pointer">
                <div class="space-y-0.5">
                  <span class="font-label text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <i class="fa-solid fa-shield-halved text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
                    <span>Control de Acceso (doorman)</span>
                  </span>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Validación y escaneo de códigos QR en puertas de eventos asignados.
                  </p>
                </div>
                <input
                  type="checkbox"
                  [checked]="hasRole(selectedUserForRole()!, 'doorman')"
                  (change)="toggleRole(selectedUserForRole()!, 'doorman', $event)"
                  class="w-5 h-5 rounded accent-light-primary dark:accent-dark-primary focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary shrink-0"
                  />
              </label>
              <!-- Customer -->
              <label class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer">
                <div class="space-y-0.5">
                  <span class="font-label text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <i class="fa-solid fa-ticket text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true"></i>
                    <span>Comprador (customer)</span>
                  </span>
                  <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Rol base para compra de boletos en la tienda.
                  </p>
                </div>
                <input
                  type="checkbox"
                  [checked]="hasRole(selectedUserForRole()!, 'customer')"
                  (change)="toggleRole(selectedUserForRole()!, 'customer', $event)"
                  class="w-5 h-5 rounded accent-light-primary dark:accent-dark-primary focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary shrink-0"
                  />
              </label>
            </div>
            <!-- Modal Footer -->
            <div class="flex justify-end">
              <button
                type="button"
                (click)="closeRoleModal()"
                class="px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity duration-state-change"
                >
                Listo / Cerrar
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class UserManagementComponent implements OnInit {
  private readonly superAdminService = inject(SuperAdminService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly users = signal<SuperAdminUserItem[]>([]);
  readonly selectedUserForRole = signal<SuperAdminUserItem | null>(null);

  searchQuery = '';
  readonly selectedRoleFilter = signal<string>('all');

  readonly filteredUsers = computed(() => {
    let list = this.users();
    const roleFilter = this.selectedRoleFilter();

    if (roleFilter !== 'all') {
      list = list.filter((u) => u.roles.includes(roleFilter));
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          (u.display_name && u.display_name.toLowerCase().includes(q))
      );
    }

    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadUsers();
  }

  async loadUsers(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const data = await this.superAdminService.getAllUsers();
      this.users.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar usuarios.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  getInitial(u: SuperAdminUserItem): string {
    const text = u.display_name || u.email || 'U';
    return text.charAt(0).toUpperCase();
  }

  hasRole(u: SuperAdminUserItem, role: RoleType): boolean {
    return u.roles.includes(role);
  }

  openRoleModal(u: SuperAdminUserItem): void {
    this.selectedUserForRole.set(u);
  }

  closeRoleModal(): void {
    this.selectedUserForRole.set(null);
  }

  async toggleRole(user: SuperAdminUserItem, role: RoleType, event: Event): Promise<void> {
    const shouldHave = (event.target as HTMLInputElement).checked;

    try {
      await this.superAdminService.setUserRole(user.id, role, shouldHave);

      // Optimistic update in state
      const updatedRoles = shouldHave
        ? [...user.roles, role]
        : user.roles.filter((r) => r !== role);

      this.users.update((list) =>
        list.map((item) =>
          item.id === user.id ? { ...item, roles: updatedRoles } : item
        )
      );

      if (this.selectedUserForRole()?.id === user.id) {
        this.selectedUserForRole.set({ ...user, roles: updatedRoles });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar rol.';
      alert(msg);
      // Revert checkbox state
      (event.target as HTMLInputElement).checked = !shouldHave;
    }
  }
}
