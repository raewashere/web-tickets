import {
  Component,
  OnInit,
  inject,
  signal,
  input
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EventStaffService } from './event-staff.service';
import { AuthService } from '@ticketflow/data-access';
import type { EventStaffMember, StaffInvitationWithRelations } from '@ticketflow/models';
import { SpinnerComponent } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-event-staff',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SpinnerComponent,
    DatePipe
],
  template: `
    <div class="flex flex-col gap-gutter-md">
      <!-- Section Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div>
          <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <i class="fa-solid fa-shield-halved text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            <span>Personal de Control de Admisión</span>
          </h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Invita a validadores de boletos por correo. Solo tendrán acceso al escáner para este evento específico.
          </p>
        </div>
    
        <button
          type="button"
          (click)="showInviteForm.set(!showInviteForm())"
          class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity self-start sm:self-auto"
          >
          <i [class]="showInviteForm() ? 'fa-solid fa-xmark' : 'fa-solid fa-user-plus'" aria-hidden="true"></i>
          <span>{{ showInviteForm() ? 'Cancelar' : 'Invitar Validador' }}</span>
        </button>
      </div>
    
      <!-- Invite Form Drawer / Card -->
      @if (showInviteForm()) {
        <div
          class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4"
          >
          <form [formGroup]="inviteForm" (ngSubmit)="onSendInvite()" class="flex flex-col gap-4">
            <div class="flex items-center justify-between border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-3">
              <h4 class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nueva Invitación para Validación de Accesos</h4>
              <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Rol: Doorman</span>
            </div>
            <div>
              <label for="staffInviteEmailInput" class="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1.5">
                Correo Electrónico del Validador *
              </label>
              <div class="flex flex-col sm:flex-row gap-2">
                <input
                  id="staffInviteEmailInput"
                  type="email"
                  formControlName="email"
                  placeholder="validador@ejemplo.com"
                  class="flex-1 px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
                  />
                <button
                  type="submit"
                  [disabled]="inviteForm.invalid || isInviting()"
                  class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                  @if (!isInviting()) {
                    <span class="inline-flex items-center gap-1.5"><i class="fa-solid fa-paper-plane text-xs" aria-hidden="true"></i> Enviar Invitación</span>
                  }
                  @if (isInviting()) {
                    <tf-spinner size="sm" color="white" />
                  }
                </button>
              </div>
              @if (inviteForm.get('email')?.touched && inviteForm.get('email')?.invalid) {
                <p
                  class="font-body text-xs text-light-error dark:text-dark-error mt-1"
                  >
                  Ingresa un correo electrónico válido.
                </p>
              }
            </div>
            <p class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container dark:bg-dark-surface-container p-3 rounded-md border border-light-outline-variant/50 dark:border-dark-outline-variant/50 leading-relaxed flex items-start gap-2">
              <i class="fa-solid fa-circle-info text-light-primary dark:text-dark-primary mt-0.5 shrink-0" aria-hidden="true"></i>
              <span>Al invitar al validador, se generará un enlace único. La persona podrá registrarse o iniciar sesión con Google/Correo para aceptar y acceder inmediatamente a la pantalla de escaneo de este evento.</span>
            </p>
          </form>
        </div>
      }
    
      <!-- Alert Message -->
      @if (feedbackMessage()) {
        <div
          class="p-3.5 rounded-lg font-body text-body-sm flex items-center justify-between gap-2"
        [class.bg-light-tertiary-container]="feedbackType() === 'success'" [class.text-light-on-tertiary-container]="feedbackType() === 'success'" [class.bg-light-error-container]="feedbackType() === 'error'" [class.dark:bg-dark-error-container]="feedbackType() === 'error'" [class.text-light-on-error-container]="feedbackType() === 'error'" [class.dark:text-dark-on-error-container]="feedbackType() === 'error'"
          >
          <span>{{ feedbackMessage() }}</span>
          <button type="button" (click)="feedbackMessage.set(null)" class="text-xs font-bold opacity-70 hover:opacity-100 px-1">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-12 flex flex-col items-center justify-center gap-2">
          <tf-spinner size="md" />
          <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Cargando personal asignado...</span>
        </div>
      }
    
      <!-- Staff Lists -->
      @if (!isLoading()) {
        <div class="flex flex-col gap-gutter-md">
          <!-- 1. Active / Accepted Staff -->
          <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 space-y-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Validadores Activos</span>
                <span class="font-mono text-xs px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-bold tabular-nums">
                  {{ staffList().length }}
                </span>
              </div>
            </div>
            @if (staffList().length === 0) {
              <div class="py-6 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hay validadores activos para este evento aún.
              </div>
            }
            @if (staffList().length > 0) {
              <div class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (member of staffList(); track member) {
                  <div
                    class="py-3 flex items-center justify-between gap-4 first:pt-0 last:pb-0"
                    >
                    <div>
                      <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {{ member.profiles?.display_name || 'Validador' }}
                      </p>
                      <p class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">ID: {{ member.user_id.substring(0, 8) }}</p>
                    </div>
                    <button
                      type="button"
                      (click)="onRevokeStaff(member.id)"
                      class="px-3 py-1.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
                      >
                      Remover
                    </button>
                  </div>
                }
              </div>
            }
          </div>
          <!-- 2. Pending Invitations -->
          @if (pendingInvitations().length > 0) {
            <div
              class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 space-y-3"
              >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Invitaciones Pendientes</span>
                  <span class="font-mono text-xs px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-bold tabular-nums">
                    {{ pendingInvitations().length }}
                  </span>
                </div>
              </div>
              <div class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                @for (inv of pendingInvitations(); track inv) {
                  <div
                    class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
                    >
                    <div>
                      <span class="font-mono text-mono-md font-semibold text-light-on-surface dark:text-dark-on-surface block">{{ inv.email }}</span>
                      <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        Expira: {{ inv.expires_at | date:'dd/MM/yyyy' }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        (click)="copyInviteLink(inv.token)"
                        class="px-3 py-1.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors inline-flex items-center gap-1"
                        >
                        <i class="fa-regular fa-copy" aria-hidden="true"></i> Copiar Enlace
                      </button>
                      <button
                        type="button"
                        (click)="onRevokeInvite(inv.id)"
                        class="px-3 py-1.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
                        >
                        Cancelar
                      </button>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }
    </div>
    `,
})
export class EventStaffComponent implements OnInit {
  readonly eventId = input.required<string>();

  private readonly fb = inject(FormBuilder);
  private readonly staffService = inject(EventStaffService);
  private readonly auth = inject(AuthService);

  readonly isLoading = signal(true);
  readonly isInviting = signal(false);
  readonly showInviteForm = signal(false);

  readonly staffList = signal<EventStaffMember[]>([]);
  readonly invitations = signal<StaffInvitationWithRelations[]>([]);

  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackType = signal<'success' | 'error'>('success');

  readonly activeStaff = () => this.staffList().filter((s) => s.status === 'accepted');
  readonly pendingInvitations = () => this.invitations().filter((i) => i.status === 'pending');

  readonly inviteForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  async ngOnInit(): Promise<void> {
    if (this.eventId()) {
      await this.loadData();
    }
  }

  async loadData(): Promise<void> {
    this.isLoading.set(true);
    try {
      const [staff, invites] = await Promise.all([
        this.staffService.getEventStaff(this.eventId()),
        this.staffService.getEventInvitations(this.eventId()),
      ]);
      this.staffList.set(staff);
      this.invitations.set(invites);
    } catch (err: unknown) {
      console.error('Error loading event staff:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  async onSendInvite(): Promise<void> {
    if (this.inviteForm.invalid) return;

    const email = this.inviteForm.get('email')?.value?.trim();
    if (!email) return;

    this.isInviting.set(true);
    this.feedbackMessage.set(null);

    try {
      const userId = this.auth.user()?.id;
      await this.staffService.inviteStaff(this.eventId(), email, userId);
      this.inviteForm.reset();
      this.showInviteForm.set(false);
      this.feedbackType.set('success');
      this.feedbackMessage.set(`Invitación enviada a ${email}. Se ha generado el enlace de acceso.`);
      await this.loadData();
    } catch (err: unknown) {
      this.feedbackType.set('error');
      this.feedbackMessage.set(err instanceof Error ? err.message : 'Error al enviar invitación.');
    } finally {
      this.isInviting.set(false);
    }
  }

  async onRevokeStaff(staffId: string): Promise<void> {
    if (!confirm('¿Deseas revocar el acceso de este validador? Ya no podrá escanear boletos de este evento.')) {
      return;
    }

    try {
      await this.staffService.revokeStaff(staffId);
      this.feedbackType.set('success');
      this.feedbackMessage.set('Acceso revocado correctamente.');
      await this.loadData();
    } catch {
      this.feedbackType.set('error');
      this.feedbackMessage.set('Error al revocar acceso.');
    }
  }

  async onRevokeInvite(inviteId: string): Promise<void> {
    try {
      await this.staffService.revokeInvitation(inviteId);
      await this.loadData();
    } catch {
      this.feedbackType.set('error');
      this.feedbackMessage.set('Error al cancelar invitación.');
    }
  }

  copyInviteLink(token: string): void {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/staff-invite?token=${token}`;
    navigator.clipboard.writeText(url).then(() => {
      this.feedbackType.set('success');
      this.feedbackMessage.set('¡Enlace de invitación copiado al portapapeles!');
    });
  }
}
