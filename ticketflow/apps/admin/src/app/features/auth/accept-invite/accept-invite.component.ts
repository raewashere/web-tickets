import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { EventStaffService } from '../../events/event-staff/event-staff.service';
import { AuthService } from '@ticketflow/data-access';
import type { StaffInvitationWithRelations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-accept-invite',
  standalone: true,
  imports: [
    RouterModule,
    SpinnerComponent,
    DatePipe
],
  template: `
    <div class="min-h-screen bg-light-inverse-surface text-light-inverse-on-surface dark:bg-dark-surface dark:text-dark-on-surface font-body antialiased flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
      <!-- Brand Mark Above Card -->
      <a routerLink="/login" class="mb-6 flex items-center gap-2.5">
        <span class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-tertiary text-light-on-tertiary">
          <i class="fa-solid fa-ticket" aria-hidden="true"></i>
        </span>
        <div>
          <span class="font-headline text-headline-md tracking-tight text-light-inverse-on-surface block leading-none">
            Boleto<span class="text-light-tertiary">Coqueto</span>
          </span>
          <span class="font-label text-label-sm text-light-inverse-on-surface/70">Control de Admisión</span>
        </div>
      </a>
    
      <main class="w-full max-w-md">
        <!-- Loading State -->
        @if (isLoading()) {
          <div
            class="bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-8 shadow-xl flex flex-col items-center justify-center gap-3 text-center"
            >
            <tf-spinner size="lg" />
            <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Verificando invitación...</span>
          </div>
        }
    
        <!-- Error State -->
        @if (!isLoading() && errorMessage()) {
          <div
            class="bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-8 shadow-xl flex flex-col items-center gap-4 text-center"
            >
            <i class="fa-solid fa-triangle-exclamation text-4xl text-light-error dark:text-dark-error" aria-hidden="true"></i>
            <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{{ errorMessage() }}</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Comunícate con el organizador del evento para solicitar una nueva invitación.
            </p>
            <a
              routerLink="/login"
              class="mt-1 inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors"
              >
              Ir al Inicio de Sesión
            </a>
          </div>
        }
    
        <!-- Invitation Details & Action Card -->
        @if (!isLoading() && invitation() && !errorMessage()) {
          <div
            class="bg-light-surface text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-8 shadow-xl flex flex-col gap-gutter-lg"
            >
            <!-- Event Header Strip -->
            <div class="space-y-2 text-center pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <span class="inline-flex items-center px-3 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
                Invitación de Personal
              </span>
              <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface leading-tight">
                {{ invitation()!.events?.name || 'Evento Oficial' }}
              </h2>
              @if (invitation()!.events?.event_date) {
                <p class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <i class="fa-regular fa-calendar mr-1" aria-hidden="true"></i> {{ invitation()!.events?.event_date | date:'EEEE d MMMM y, HH:mm':'America/Mexico_City' }} hrs (CDMX)
                </p>
              }
            </div>
            <!-- Description -->
            <div class="bg-light-surface-container dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-4 rounded-lg space-y-1.5">
              <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Rol: Control de Admisión (Doorman)</p>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Has sido invitado para validar boletos oficiales y registrar accesos mediante el escáner QR durante este evento.
              </p>
            </div>
            <!-- Logged in as -->
            @if (auth.isAuthenticated()) {
              <div
                class="p-3.5 bg-light-tertiary-container text-light-on-tertiary-container rounded-lg flex items-center justify-between gap-3"
                >
                <div class="min-w-0">
                  <span class="font-label text-label-sm font-bold block">Sesión Activa</span>
                  <span class="font-body text-body-sm truncate block">{{ auth.user()?.email }}</span>
                </div>
                <i class="fa-solid fa-circle-check text-lg shrink-0" aria-hidden="true"></i>
              </div>
            }
            <!-- Action Button -->
            <div class="flex flex-col gap-3">
              <!-- If logged in: Accept button -->
              @if (auth.isAuthenticated()) {
                <button
                  type="button"
                  [disabled]="isProcessing()"
                  (click)="onAcceptInvite()"
                  class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                  @if (!isProcessing()) {
                    <span class="inline-flex items-center justify-center gap-1.5"><i class="fa-solid fa-check" aria-hidden="true"></i> Aceptar Invitación y Entrar</span>
                  }
                  @if (isProcessing()) {
                    <tf-spinner size="sm" />
                  }
                </button>
              }
              <!-- If NOT logged in: Google Sign In -->
              @if (!auth.isAuthenticated()) {
                <div class="flex flex-col gap-2.5">
                  <button
                    type="button"
                    (click)="onSignInWithGoogle()"
                    class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity"
                    >
                    <i class="fa-brands fa-google" aria-hidden="true"></i>
                    <span>Iniciar Sesión con Google</span>
                  </button>
                  <a
                    [routerLink]="['/login']"
                    [queryParams]="{ returnUrl: currentUrl }"
                    class="w-full inline-flex items-center justify-center px-5 py-2.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-primary-container/50 transition-colors"
                    >
                    Iniciar con Correo Electrónico
                  </a>
                </div>
              }
            </div>
          </div>
        }
      </main>
    
      <p class="mt-6 font-label text-label-sm text-light-inverse-on-surface/70 text-center">
        boletocoqueto.com · Control de acceso en puerta
      </p>
    </div>
    `,
})
export class AcceptInviteComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly staffService = inject(EventStaffService);
  readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly isProcessing = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly invitation = signal<StaffInvitationWithRelations | null>(null);

  token = '';
  currentUrl = '';

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();

    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    this.currentUrl = `/staff-invite?token=${this.token}`;

    if (!this.token) {
      this.errorMessage.set('Token de invitación ausente o enlace incompleto.');
      this.isLoading.set(false);
      return;
    }

    try {
      const invite = await this.staffService.getInvitationByToken(this.token);

      if (!invite) {
        this.errorMessage.set('Esta invitación no existe o el enlace es incorrecto.');
        return;
      }

      if (invite.status === 'revoked') {
        this.errorMessage.set('Esta invitación fue cancelada o revocada por el organizador.');
        return;
      }

      if (invite.status === 'accepted') {
        this.errorMessage.set('Esta invitación ya fue aceptada anteriormente.');
        return;
      }

      const expiresAt = invite.expires_at ? new Date(invite.expires_at) : null;
      if (
        invite.status === 'expired' ||
        !expiresAt ||
        Number.isNaN(expiresAt.getTime()) ||
        expiresAt <= new Date()
      ) {
        this.errorMessage.set('Esta invitación ha expirado.');
        return;
      }

      this.invitation.set(invite);
    } catch (err: unknown) {
      this.errorMessage.set('Error al verificar la invitación.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async onAcceptInvite(): Promise<void> {
    const user = this.auth.user();
    if (!user) return;

    this.isProcessing.set(true);

    try {
      const res = await this.staffService.acceptInvitation(this.token, user.id);

      if (!res.success) {
        this.errorMessage.set(res.error || 'Error al aceptar invitación.');
        this.isProcessing.set(false);
        return;
      }

      // Navigate directly to access control for their assigned event
      this.router.navigate(['/access-control']);
    } catch (err: unknown) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Error al procesar aceptación.');
    } finally {
      this.isProcessing.set(false);
    }
  }

  onSignInWithGoogle(): void {
    this.auth.signInWithGoogle('doorman', this.currentUrl);
  }
}
