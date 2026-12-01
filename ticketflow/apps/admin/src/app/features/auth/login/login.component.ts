import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SpinnerComponent],
  template: `
    <div class="min-h-screen bg-light-inverse-surface text-light-inverse-on-surface dark:bg-dark-surface dark:text-dark-on-surface font-body antialiased flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">

      <!-- Brand Mark Above Card -->
      <a routerLink="/dashboard" class="mb-6 flex items-center gap-2.5">
        <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-tertiary text-light-on-tertiary">
          <i class="fa-solid fa-ticket" aria-hidden="true"></i>
        </span>
        <span class="font-headline text-headline-md tracking-tight text-light-inverse-on-surface">
          Boleto<span class="text-light-tertiary">Coqueto</span>
        </span>
      </a>

      <!-- Centered Auth Card -->
      <main class="w-full max-w-md bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-8 shadow-xl flex flex-col gap-gutter-lg">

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
            <span>Crear Cuenta</span>
          </button>
        </div>

        <div class="flex flex-col gap-1">
          <h1 id="auth-title" class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            {{ authMode() === 'register' ? 'Crea tu cuenta' : 'Bienvenido de vuelta' }}
          </h1>
          <p id="auth-subtitle" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {{ authMode() === 'register'
              ? 'Compra boletos más rápido o empieza a vender tus shows.'
              : 'Accede a tus boletos QR o administra tus próximos eventos.' }}
          </p>
        </div>

        <!-- Error Alert -->
        <div
          *ngIf="errorMessage()"
          class="p-3.5 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30 font-body text-body-sm flex items-center gap-2.5"
        >
          <i class="fa-solid fa-circle-exclamation shrink-0"></i>
          <span>{{ errorMessage() }}</span>
        </div>

        <!-- Success Alert (Email Confirmation) -->
        <div
          *ngIf="successMessage()"
          class="p-3.5 rounded-md bg-light-tertiary-container text-light-on-tertiary-container border border-light-tertiary font-body text-body-sm flex items-center gap-2.5"
        >
          <i class="fa-solid fa-circle-check shrink-0"></i>
          <span>{{ successMessage() }}</span>
        </div>

        <!-- Google OAuth Button -->
        <button
          type="button"
          [disabled]="isGoogleLoading() || isLoading()"
          (click)="onGoogleAuth()"
          class="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-50"
        >
          <tf-spinner *ngIf="isGoogleLoading()" size="sm"></tf-spinner>
          <i *ngIf="!isGoogleLoading()" class="fa-brands fa-google" aria-hidden="true"></i>
          <span>{{ isGoogleLoading() ? 'Conectando con Google...' : 'Continuar con Google' }}</span>
        </button>

        <div class="flex items-center gap-3">
          <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
          <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">o con tu correo</span>
          <span class="flex-1 h-px bg-light-outline-variant dark:bg-dark-outline-variant"></span>
        </div>

        <!-- Auth Form -->
        <form id="auth-form" (submit)="onSubmit($event)" class="flex flex-col gap-gutter-md">

          <!-- Role Selector (visible in Register mode) -->
          <div *ngIf="authMode() === 'register'" id="role-selector" class="flex flex-col gap-1.5">
            <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              ¿Cómo usarás BoletoCoqueto?
            </span>
            <div class="grid grid-cols-2 gap-gutter-sm">
              <label class="cursor-pointer">
                <input
                  type="radio"
                  name="role"
                  value="customer"
                  [(ngModel)]="selectedRole"
                  class="sr-only peer"
                />
                <div class="p-3 rounded-md border border-light-outline-variant peer-checked:border-light-primary peer-checked:bg-light-primary-container/60 text-center font-label text-label-sm transition-colors">
                  <i class="fa-solid fa-ticket mr-1" aria-hidden="true"></i> Comprador
                </div>
              </label>
              <label class="cursor-pointer">
                <input
                  type="radio"
                  name="role"
                  value="artist"
                  [(ngModel)]="selectedRole"
                  class="sr-only peer"
                />
                <div class="p-3 rounded-md border border-light-outline-variant peer-checked:border-light-primary peer-checked:bg-light-primary-container/60 text-center font-label text-label-sm transition-colors">
                  <i class="fa-solid fa-microphone-lines mr-1" aria-hidden="true"></i> Artista
                </div>
              </label>
            </div>
          </div>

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
              <a
                *ngIf="authMode() === 'login'"
                id="forgot-link"
                href="#recuperar"
                (click)="onForgotPassword($event)"
                class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>¿Olvidaste tu contraseña?</span>
              </a>
            </div>
            <div class="relative flex items-center">
              <input
                id="password-input"
                name="password"
                [type]="showPassword() ? 'text' : 'password'"
                [(ngModel)]="password"
                placeholder="••••••••"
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

          <button
            id="auth-submit-btn"
            type="submit"
            [disabled]="isLoading() || isGoogleLoading()"
            class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors disabled:opacity-60"
          >
            <tf-spinner *ngIf="isLoading()" size="sm"></tf-spinner>
            <span id="auth-submit-label">
              {{ authMode() === 'register' ? 'Crear Cuenta' : 'Entrar a BoletoCoqueto' }}
            </span>
          </button>

        </form>

      </main>

      <p class="mt-6 font-label text-label-sm text-light-inverse-on-surface/70 text-center">
        boletocoqueto.com · Compra sin registro obligatorio como invitado
      </p>

    </div>
  `,
})
export class LoginComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly authMode = signal<'login' | 'register'>('login');
  readonly showPassword = signal(false);
  readonly isLoading = signal(false);
  readonly isGoogleLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  email = '';
  password = '';
  selectedRole: 'customer' | 'artist' = 'artist';

  ngOnInit(): void {
    const currentPath = this.router.url;
    if (currentPath.includes('/register')) {
      this.authMode.set('register');
    }
  }

  setMode(mode: 'login' | 'register'): void {
    this.authMode.set(mode);
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  onForgotPassword(event: Event): void {
    event.preventDefault();
    this.successMessage.set(
      'Ingresa tu correo y contacta a soporte@boletocoqueto.com o inicia sesión con Google.'
    );
  }

  async onGoogleAuth(): Promise<void> {
    if (this.isGoogleLoading() || this.isLoading()) return;
    this.isGoogleLoading.set(true);
    this.errorMessage.set(null);

    try {
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
      const { error } = await this.auth.signInWithGoogle(this.selectedRole, returnUrl);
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

    if (!cleanEmail || !cleanPass) {
      this.errorMessage.set('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    if (cleanPass.length < 6) {
      this.errorMessage.set('La contraseña debe tener al menos 6 caracteres.');
      return;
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
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
        await this.router.navigateByUrl(returnUrl);
      } else {
        const displayName = cleanEmail.split('@')[0];
        const { error } = await this.auth.register(
          cleanEmail,
          cleanPass,
          displayName,
          this.selectedRole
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
}
