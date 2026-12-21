import { Component, OnInit, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterModule, SpinnerComponent, NgClass],
  template: `
    <div class="min-h-screen bg-light-inverse-surface text-light-inverse-on-surface dark:bg-dark-surface dark:text-dark-on-surface font-body antialiased flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
    
      <!-- Brand Mark Above Card -->
      <a routerLink="/dashboard" class="mb-6 flex items-center gap-2.5">
        <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-tertiary text-light-on-tertiary">
          <i class="fa-solid fa-ticket" aria-hidden="true"></i>
        </span>
        <div>
          <span class="font-headline text-headline-md tracking-tight text-light-inverse-on-surface block leading-none">
            Boleto<span class="text-light-tertiary">Coqueto</span>
          </span>
          <span class="font-label text-label-sm text-light-inverse-on-surface/70">Portal de Artistas y Staff</span>
        </div>
      </a>
    
      <!-- Centered Auth Card -->
      <main class="w-full max-w-md bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-8 shadow-xl flex flex-col gap-gutter-lg">
    
        <!-- Password Recovery Mode -->
        @if (auth.isPasswordRecovery()) {
          <div class="flex flex-col gap-1">
            <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Restablecer Contraseña
            </h1>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ingresa tu nueva contraseña para completar la recuperación de tu cuenta.
            </p>
          </div>
          @if (errorMessage()) {
            <div
              class="p-3.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2.5"
              >
              <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
              <span>{{ errorMessage() }}</span>
            </div>
          }
          @if (successMessage()) {
            <div
              class="p-3.5 rounded-md bg-light-tertiary-container text-light-on-tertiary-container border border-light-tertiary font-body text-body-sm flex items-center gap-2.5"
              >
              <i class="fa-solid fa-circle-check shrink-0" aria-hidden="true"></i>
              <span>{{ successMessage() }}</span>
            </div>
          }
          <form (submit)="onUpdatePassword($event)" class="flex flex-col gap-gutter-md">
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nueva contraseña</span>
              <input
                name="newPassword"
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="newPassword"
                placeholder="Mínimo 6 caracteres"
                required
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Confirmar nueva contraseña</span>
              <input
                name="confirmNewPassword"
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="confirmNewPassword"
                placeholder="Repite tu nueva contraseña"
                required
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
            </label>
            <button
              type="submit"
              [disabled]="isLoading()"
              class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-60"
              >
              @if (isLoading()) {
                <tf-spinner size="sm" />
              }
              <span>Guardar Nueva Contraseña</span>
            </button>
            <button
              type="button"
              (click)="cancelRecovery()"
              class="text-xs font-label font-semibold text-light-primary dark:text-dark-primary hover:underline text-center"
              >
              Volver a iniciar sesión
            </button>
          </form>
        }
    
        <!-- Standard Login / Register Mode -->
        @if (!auth.isPasswordRecovery()) {
          <!-- Mode Switcher: Sign In vs Sign Up -->
          <div class="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-variant dark:bg-dark-surface-variant" role="tablist" aria-label="Modo de acceso">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="authMode() === 'login'"
              (click)="setMode('login')"
            [class]="authMode() === 'login'
              ? 'py-2 rounded-md bg-light-surface text-light-primary dark:bg-dark-surface dark:text-dark-primary font-label text-label-lg shadow-sm transition-colors'
              : 'py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg transition-colors'"
              >
              <span>Iniciar Sesión</span>
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="authMode() === 'register'"
              (click)="setMode('register')"
            [class]="authMode() === 'register'
              ? 'py-2 rounded-md bg-light-surface text-light-primary dark:bg-dark-surface dark:text-dark-primary font-label text-label-lg shadow-sm transition-colors'
              : 'py-2 rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-lg transition-colors'"
              >
              <span>Registrar Artista</span>
            </button>
          </div>
          <div class="flex flex-col gap-1">
            <h1 id="auth-title" class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {{ authMode() === 'register' ? 'Crea tu cuenta de artista' : 'Portal de Artistas' }}
            </h1>
            <p id="auth-subtitle" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ authMode() === 'register'
              ? 'Publica tus shows, gestiona localidades, cupones y controla el acceso QR en puerta.'
              : 'Administra tus eventos, finanzas en MXN y control de acceso en puerta.' }}
            </p>
          </div>
          <!-- Error Alert -->
          @if (errorMessage()) {
            <div
              class="p-3.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2.5"
              >
              <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
              <span>{{ errorMessage() }}</span>
            </div>
          }
          <!-- Success Alert -->
          @if (successMessage()) {
            <div
              class="p-3.5 rounded-md bg-light-tertiary-container text-light-on-tertiary-container border border-light-tertiary font-body text-body-sm flex items-center gap-2.5"
              >
              <i class="fa-solid fa-circle-check shrink-0" aria-hidden="true"></i>
              <span>{{ successMessage() }}</span>
            </div>
          }
          <!-- Google OAuth Button -->
          <button
            type="button"
            [disabled]="isGoogleLoading() || isLoading()"
            (click)="onGoogleAuth()"
            class="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-50"
            >
            @if (isGoogleLoading()) {
              <tf-spinner size="sm" />
            }
            @if (!isGoogleLoading()) {
              <i class="fa-brands fa-google" aria-hidden="true"></i>
            }
            <span>{{ isGoogleLoading() ? 'Conectando con Google...' : 'Continuar con Google' }}</span>
          </button>
          <div class="flex items-center gap-3">
            <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">o con tu correo</span>
            <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
          </div>
          <!-- Auth Form -->
          <form id="auth-form" (submit)="onSubmit($event)" class="flex flex-col gap-gutter-md">
            <!-- Full Name (Register mode) -->
            @if (authMode() === 'register') {
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre completo o proyecto</span>
                <input
                  type="text"
                  name="displayName"
                  [(ngModel)]="displayName"
                  placeholder="Ej. Tu nombre o banda"
                  required
                  minlength="2"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
            }
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo electrónico</span>
              <input
                type="email"
                name="email"
                [(ngModel)]="email"
                placeholder="tu@correo.com"
                required
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
            </label>
            <label class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Contraseña</span>
                @if (authMode() === 'login') {
                  <button
                    id="forgot-link"
                    type="button"
                    [disabled]="isResettingPassword()"
                    (click)="onForgotPassword()"
                    class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
                    >
                    <span>{{ isResettingPassword() ? 'Enviando...' : '¿Olvidaste tu contraseña?' }}</span>
                  </button>
                }
              </div>
              <div class="relative flex items-center">
                <input
                  id="password-input"
                  name="password"
                  [type]="showPassword() ? 'text' : 'password'"
                  [(ngModel)]="password"
                  placeholder="Mínimo 6 caracteres"
                  required
                  class="w-full pl-3.5 pr-10 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                <button
                  id="toggle-password"
                  type="button"
                  aria-label="Mostrar u ocultar contraseña"
                  (click)="showPassword.set(!showPassword())"
                  class="absolute right-3 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary"
                  >
                  <i
                    id="eye-icon"
                    class="fa-regular"
                    [ngClass]="showPassword() ? 'fa-eye-slash' : 'fa-eye'"
                    aria-hidden="true"
                  ></i>
                </button>
              </div>
            </label>
            <!-- Confirm Password (Register mode) -->
            @if (authMode() === 'register') {
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Confirmar contraseña</span>
                <input
                  name="confirmPassword"
                  [type]="showPassword() ? 'text' : 'password'"
                  [(ngModel)]="confirmPassword"
                  placeholder="Repite tu contraseña"
                  required
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
            }
            <button
              id="auth-submit-btn"
              type="submit"
              [disabled]="isLoading() || isGoogleLoading()"
              class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity disabled:opacity-60"
              >
              @if (isLoading()) {
                <tf-spinner size="sm" />
              }
              <span id="auth-submit-label">
                {{ authMode() === 'register' ? 'Crear Cuenta de Artista' : 'Entrar al Panel' }}
              </span>
            </button>
          </form>
        }
    
      </main>
    
      <p class="mt-6 font-label text-label-sm text-light-inverse-on-surface/70 text-center">
        boletocoqueto.com · Panel exclusivo para artistas, organizadores y staff de puerta
      </p>
    
    </div>
    `,
})
export class LoginComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly authMode = signal<'login' | 'register'>('login');
  readonly showPassword = signal(false);
  readonly isLoading = signal(false);
  readonly isGoogleLoading = signal(false);
  readonly isResettingPassword = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  displayName = '';
  email = '';
  password = '';
  confirmPassword = '';
  newPassword = '';
  confirmNewPassword = '';

  ngOnInit(): void {
    if (this.router.url.includes('/register')) {
      this.authMode.set('register');
    }
  }

  setMode(mode: 'login' | 'register'): void {
    this.authMode.set(mode);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const target = mode === 'register' ? '/register' : '/login';
    if (!this.router.url.startsWith(target)) {
      const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const safeReturnUrl = this.isSafeRelativePath(rawReturnUrl)
        ? rawReturnUrl.trim()
        : null;
      this.router.navigate([target], {
        queryParams: safeReturnUrl ? { returnUrl: safeReturnUrl } : undefined,
        replaceUrl: true,
      });
    }
  }

  cancelRecovery(): void {
    this.auth.clearPasswordRecovery();
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.newPassword = '';
    this.confirmNewPassword = '';
  }

  async onUpdatePassword(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.isLoading()) return;
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (!this.newPassword || this.newPassword.length < 6) {
      this.errorMessage.set('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (this.newPassword !== this.confirmNewPassword) {
      this.errorMessage.set('Las contraseñas no coinciden.');
      return;
    }

    this.isLoading.set(true);
    try {
      const { error } = await this.auth.updatePassword(this.newPassword);
      if (error) {
        this.errorMessage.set(error.message);
        return;
      }
      this.newPassword = '';
      this.confirmNewPassword = '';
      this.successMessage.set('¡Contraseña actualizada correctamente!');
      await this.router.navigateByUrl(this.resolvePostLoginUrl());
    } finally {
      this.isLoading.set(false);
    }
  }

  async onForgotPassword(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const cleanEmail = (this.email || '').trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      this.errorMessage.set('Ingresa tu correo electrónico arriba para enviarte el enlace de recuperación.');
      return;
    }

    this.isResettingPassword.set(true);
    try {
      const { error } = await this.auth.resetPassword(cleanEmail);
      if (error) {
        this.errorMessage.set(error.message);
      } else {
        this.successMessage.set(
          `Enviamos un enlace de recuperación a ${cleanEmail}. Revisa tu bandeja de entrada.`
        );
      }
    } finally {
      this.isResettingPassword.set(false);
    }
  }

  async onGoogleAuth(): Promise<void> {
    if (this.isGoogleLoading() || this.isLoading()) return;
    this.isGoogleLoading.set(true);
    this.errorMessage.set(null);

    try {
      const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const returnUrl = this.isSafeRelativePath(rawReturnUrl)
        ? rawReturnUrl.trim()
        : '/dashboard';
      const { error } = await this.auth.signInWithGoogle('artist', returnUrl);
      if (error) {
        throw error;
      }
    } catch (err: unknown) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Error al conectar con Google');
      this.isGoogleLoading.set(false);
    }
  }

  async onSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.isLoading() || this.isGoogleLoading()) return;

    const cleanEmail = (this.email || '').trim();
    const cleanPass = this.password || '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      this.errorMessage.set('Ingresa un correo electrónico válido.');
      return;
    }

    if (!cleanPass || cleanPass.length < 6) {
      this.errorMessage.set('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (this.authMode() === 'register') {
      if (this.displayName.trim().length < 2) {
        this.errorMessage.set('Ingresa tu nombre completo o artístico (mínimo 2 caracteres).');
        return;
      }
      if (cleanPass !== this.confirmPassword) {
        this.errorMessage.set('Las contraseñas no coinciden.');
        return;
      }
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      if (this.authMode() === 'login') {
        const { error } = await this.auth.login(cleanEmail, cleanPass);
        if (error) {
          this.errorMessage.set(
            error.message === 'Invalid login credentials'
              ? 'Credenciales incorrectas. Verifica tu correo y contraseña.'
              : error.message
          );
          return;
        }
        await this.router.navigateByUrl(this.resolvePostLoginUrl());
      } else {
        const { error } = await this.auth.register(
          cleanEmail,
          cleanPass,
          this.displayName.trim(),
          'artist'
        );
        if (error) {
          this.errorMessage.set(error.message);
          return;
        }

        if (this.auth.isAuthenticated()) {
          await this.router.navigate(['/artist/profile']);
        } else {
          this.successMessage.set(
            'Te enviamos un enlace de confirmación a tu correo para activar tu cuenta.'
          );
        }
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  private isSafeRelativePath(path: string | null | undefined): path is string {
    if (!path) return false;
    const trimmed = path.trim();
    return /^\/(?!\/)/.test(trimmed) && !trimmed.includes('\\');
  }

  private resolvePostLoginUrl(): string {
    const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const safeReturnUrl = this.isSafeRelativePath(rawReturnUrl)
      ? rawReturnUrl.trim()
      : null;

    if (this.auth.isDoormanOnly()) {
      if (
        safeReturnUrl &&
        (safeReturnUrl.startsWith('/access-control') ||
          safeReturnUrl.startsWith('/staff-invite'))
      ) {
        return safeReturnUrl;
      }
      return '/access-control';
    }
    return safeReturnUrl || '/dashboard';
  }
}
