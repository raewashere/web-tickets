import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { NgClass, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackofficeService } from '../../services/backoffice.service';
import type { SuperAdminUserItem, RoleType } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DatePipe, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-block mb-2 px-3 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm uppercase tracking-wider">
            Gestión de Permisos Globales
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Usuarios y Asignación de Roles
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Asigna o revoca manualmente permisos de Super Admin, Artista, Control de Admisión (Portero) o Cliente.
          </p>
        </div>
    
        <button
          type="button"
          (click)="loadUsers()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors self-start sm:self-auto shrink-0"
          >
          <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
          <span>Actualizar Usuarios</span>
        </button>
      </div>
    
      <!-- Search Bar & Filters -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col md:flex-row items-center justify-between gap-4">
        <div class="w-full md:max-w-md relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            aria-label="Buscar por correo electrónico o ID de usuario"
            placeholder="Buscar por correo electrónico o ID de usuario..."
            class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
            />
        </div>
    
        <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            (click)="selectedRoleFilter.set('all')"
            [ngClass]="selectedRoleFilter() === 'all'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
            >
            Todos ({{ users().length }})
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('admin')"
            [ngClass]="selectedRoleFilter() === 'admin'
              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
            >
            Admins
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('artist')"
            [ngClass]="selectedRoleFilter() === 'artist'
              ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
            >
            Artistas
          </button>
          <button
            type="button"
            (click)="selectedRoleFilter.set('doorman')"
            [ngClass]="selectedRoleFilter() === 'doorman'
              ? 'bg-light-tertiary text-light-on-tertiary font-bold'
              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
            class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
            >
            Porteros
          </button>
        </div>
      </div>
    
      <!-- Loading state -->
      @if (isLoading()) {
        <div class="py-24 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando directorio de usuarios...</p>
        </div>
      }
    
      <!-- Error State -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-body text-body-sm flex items-center gap-2.5"
          >
          <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
          <span>{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Users Table -->
      @if (!isLoading() && filteredUsers().length > 0) {
        <div
          class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left font-body text-body-sm border-collapse">
              <thead>
                <tr class="bg-light-surface-variant/60 dark:bg-dark-surface-variant/60 border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  <th class="py-3.5 px-4 sm:px-6">Usuario / Cuenta</th>
                  <th class="py-3.5 px-4">Fecha Registro</th>
                  <th class="py-3.5 px-4 text-center">Rol Admin</th>
                  <th class="py-3.5 px-4 text-center">Rol Artista</th>
                  <th class="py-3.5 px-4 text-center">Rol Portero</th>
                  <th class="py-3.5 px-4 text-center">Rol Comprador</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (user of filteredUsers(); track user) {
                  <tr
                    class="hover:bg-light-surface dark:hover:bg-dark-surface-container-low transition-colors"
                    >
                    <td class="py-4 px-4 sm:px-6">
                      <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label font-bold flex items-center justify-center text-xs shrink-0">
                          <i class="fa-solid fa-user" aria-hidden="true"></i>
                        </div>
                        <div>
                          <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface block">{{ user.email }}</span>
                          <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">ID: {{ user.id }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-4 font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {{ user.created_at | date:'dd/MM/yyyy' }}
                    </td>
                    <!-- Admin Toggle -->
                    <td class="py-4 px-4 text-center">
                      <button
                        type="button"
                        (click)="toggleRole(user, 'admin')"
                        [disabled]="updatingKey() === user.id + '_admin'"
                    [ngClass]="user.roles.includes('admin')
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                      : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-75 hover:opacity-100'"
                        class="px-3 py-1 rounded-full font-label text-label-sm transition-all disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                        <i [class]="user.roles.includes('admin') ? 'fa-solid fa-check' : 'fa-solid fa-plus'" class="text-[10px]" aria-hidden="true"></i>
                        <span>Admin</span>
                      </button>
                    </td>
                    <!-- Artist Toggle -->
                    <td class="py-4 px-4 text-center">
                      <button
                        type="button"
                        (click)="toggleRole(user, 'artist')"
                        [disabled]="updatingKey() === user.id + '_artist'"
                    [ngClass]="user.roles.includes('artist')
                      ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
                      : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-75 hover:opacity-100'"
                        class="px-3 py-1 rounded-full font-label text-label-sm transition-all disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                        <i [class]="user.roles.includes('artist') ? 'fa-solid fa-check' : 'fa-solid fa-plus'" class="text-[10px]" aria-hidden="true"></i>
                        <span>Artista</span>
                      </button>
                    </td>
                    <!-- Doorman Toggle -->
                    <td class="py-4 px-4 text-center">
                      <button
                        type="button"
                        (click)="toggleRole(user, 'doorman')"
                        [disabled]="updatingKey() === user.id + '_doorman'"
                    [ngClass]="user.roles.includes('doorman')
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-secondary/40 dark:border-dark-secondary/40 font-bold'
                      : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-75 hover:opacity-100'"
                        class="px-3 py-1 rounded-full font-label text-label-sm transition-all disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                        <i [class]="user.roles.includes('doorman') ? 'fa-solid fa-check' : 'fa-solid fa-plus'" class="text-[10px]" aria-hidden="true"></i>
                        <span>Portero</span>
                      </button>
                    </td>
                    <!-- Customer Toggle -->
                    <td class="py-4 px-4 text-center">
                      <button
                        type="button"
                        (click)="toggleRole(user, 'customer')"
                        [disabled]="updatingKey() === user.id + '_customer'"
                    [ngClass]="user.roles.includes('customer')
                      ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/50 dark:border-dark-tertiary/50 font-bold'
                      : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-75 hover:opacity-100'"
                        class="px-3 py-1 rounded-full font-label text-label-sm transition-all disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                        <i [class]="user.roles.includes('customer') ? 'fa-solid fa-check' : 'fa-solid fa-plus'" class="text-[10px]" aria-hidden="true"></i>
                        <span>Comprador</span>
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
          <span class="text-3xl block text-light-outline dark:text-dark-outline">
            <i class="fa-solid fa-users" aria-hidden="true"></i>
          </span>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">No se encontraron usuarios</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Ajusta los términos de búsqueda o filtros.</p>
        </div>
      }
    
      <!-- Confirmation Modal for Super Admin Role Assignment/Revocation -->
      @if (pendingAdminChange()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          >
          <div class="relative w-full max-w-md bg-light-surface-container-high dark:bg-dark-surface-container-high rounded-xl p-6 sm:p-8 space-y-5 shadow-2xl border border-light-outline-variant dark:border-dark-outline-variant">
            <div class="space-y-2">
              <span class="font-label text-label-sm uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container">
                Permiso Crítico de Seguridad
              </span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {{ pendingAdminChange()!.shouldHave ? '¿Otorgar rol Super Admin?' : '¿Revocar rol Super Admin?' }}
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Estás a punto de {{ pendingAdminChange()!.shouldHave ? 'otorgar acceso total de Super Administrador a' : 'retirar los privilegios de Super Administrador a' }}
                <strong class="text-light-on-surface dark:text-dark-on-surface">{{ pendingAdminChange()!.user.email }}</strong>.
              </p>
            </div>
            <div class="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                (click)="pendingAdminChange.set(null)"
                class="px-4 py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant font-label text-label-lg transition-colors"
                >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmAdminRoleChange()"
                class="px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
                >
                Confirmar Cambio
              </button>
            </div>
          </div>
        </div>
      }
    </div>
    `,
})
export class UserManagementComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly users = signal<SuperAdminUserItem[]>([]);
  readonly updatingKey = signal<string | null>(null);
  readonly pendingAdminChange = signal<{ user: SuperAdminUserItem; shouldHave: boolean } | null>(null);

  searchQuery = '';
  readonly selectedRoleFilter = signal<string>('all');

  readonly filteredUsers = computed(() => {
    let list = this.users();
    const roleFilter = this.selectedRoleFilter();

    if (roleFilter !== 'all') {
      list = list.filter((u) => u.roles.includes(roleFilter as RoleType));
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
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
      const data = await this.backofficeService.getAllUsers();
      this.users.set(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cargar usuarios.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  async toggleRole(user: SuperAdminUserItem, role: RoleType): Promise<void> {
    const hasRole = user.roles.includes(role);
    const shouldHave = !hasRole;

    if (role === 'admin') {
      this.pendingAdminChange.set({ user, shouldHave });
      return;
    }

    await this.executeRoleChange(user, role, shouldHave);
  }

  async confirmAdminRoleChange(): Promise<void> {
    const pending = this.pendingAdminChange();
    if (!pending) return;
    this.pendingAdminChange.set(null);
    await this.executeRoleChange(pending.user, 'admin', pending.shouldHave);
  }

  private async executeRoleChange(user: SuperAdminUserItem, role: RoleType, shouldHave: boolean): Promise<void> {
    const key = `${user.id}_${role}`;
    this.updatingKey.set(key);

    try {
      await this.backofficeService.setUserRole(user.id, role, shouldHave);
      this.users.update((items) =>
        items.map((u) => {
          if (u.id !== user.id) return u;
          const updatedRoles = shouldHave
            ? [...u.roles, role]
            : u.roles.filter((r) => r !== role);
          return { ...u, roles: updatedRoles };
        })
      );
      this.toast.success(
        'Rol Actualizado',
        `Se ${shouldHave ? 'asignó' : 'revocó'} el rol "${role}" para ${user.email}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar el rol.';
      this.toast.error('Error al Actualizar Rol', msg);
    } finally {
      this.updatingKey.set(null);
    }
  }
}
