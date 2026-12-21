import { Component, inject, signal } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService, AuthService } from '@ticketflow/data-access';

@Component({
  selector: 'app-backoffice-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="min-h-screen bg-light-inverse-surface text-light-inverse-on-surface dark:bg-dark-surface dark:text-dark-on-surface font-body antialiased flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
      <!-- Brand Mark Above Card -->
      <div class="mb-6 flex items-center gap-2.5">
        <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-tertiary text-light-on-tertiary">
          <i class="fa-solid fa-ticket" aria-hidden="true"></i>
        </span>
        <div>
          <span class="font-headline text-headline-md tracking-tight text-light-inverse-on-surface block leading-none">
            Boleto<span class="text-light-tertiary">Coqueto</span>
          </span>
          <span class="font-label text-label-sm text-light-inverse-on-surface/70">Backoffice Global</span>
        </div>
      </div>
    
      <!-- Centered Auth Card -->
      <main class="w-full max-w-md bg-light-surface-container text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-8 shadow-xl flex flex-col gap-gutter-lg">
        <!-- Header -->
        <div class="flex flex-col gap-1">
          <span class="inline-flex items-center gap-1.5 self-start px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm mb-1">
            <i class="fa-solid fa-shield-halved text-[11px]" aria-hidden="true"></i>
            <span>Super Admin</span>
          </span>
          <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Acceso Global Backoffice
          </h1>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Acceso exclusivo para Super Administradores de BoletoCoqueto.
          </p>
        </div>
    
        <!-- Error message -->
        @if (errorMessage()) {
          <div
            class="p-3.5 rounded-md bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2.5"
            >
            <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
            <span>{{ errorMessage() }}</span>
          </div>
        }
    
        <!-- Google OAuth Button -->
        <button
          type="button"
          (click)="loginWithGoogle()"
          [disabled]="isLoading()"
          class="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-50"
          >
          <i class="fa-brands fa-google" aria-hidden="true"></i>
          <span>Iniciar sesión con Google</span>
        </button>
    
        <div class="flex items-center gap-3">
          <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">o con credenciales</span>
          <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
        </div>
    
        <!-- Form Email/Password -->
        <form (ngSubmit)="loginWithEmail()" class="flex flex-col gap-gutter-md">
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo Electrónico</span>
            <input
              type="email"
              [(ngModel)]="email"
              name="email"
              required
              placeholder="admin@boletocoqueto.com"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              />
          </label>
    
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Contraseña</span>
            <input
              type="password"
              [(ngModel)]="password"
              name="password"
              required
              placeholder="••••••••"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              />
          </label>
    
          <button
            type="submit"
            [disabled]="isLoading() || !email || !password"
            class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity disabled:opacity-50 mt-1"
            >
            @if (isLoading()) {
              <span>Verificando permisos...</span>
            }
            @if (!isLoading()) {
              <span>Entrar al Backoffice</span>
            }
            @if (!isLoading()) {
              <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
            }
          </button>
        </form>
      </main>
    
      <p class="mt-6 font-label text-label-sm text-light-inverse-on-surface/70 text-center">
        boletocoqueto.com · Consola central de administración y finanzas en MXN
      </p>
    </div>
    `,
})
export class BackofficeLoginComponent {
  private readonly supabase = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  email = '';
  password = '';
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  async loginWithGoogle(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (error) {
      this.errorMessage.set(error.message);
      this.isLoading.set(false);
    }
  }

  async loginWithEmail(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: this.email,
      password: this.password,
    });

    if (error) {
      this.errorMessage.set(error.message);
      this.isLoading.set(false);
      return;
    }

    if (data.user) {
      const authState = await this.auth.waitForAuthReady();
      if (this.auth.isAdmin()) {
        this.router.navigate(['/dashboard']);
      } else {
        this.errorMessage.set('Acceso denegado: este usuario no tiene rol de Super-Admin.');
        await this.auth.logout();
      }
    }
    this.isLoading.set(false);
  }
}
