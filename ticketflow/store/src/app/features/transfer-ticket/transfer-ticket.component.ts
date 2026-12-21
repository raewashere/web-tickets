import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import { SpinnerComponent } from '@ticketflow/shared-ui';
import {
  TicketTransferService,
  type TransferPreviewData,
} from './ticket-transfer.service';

@Component({
  selector: 'store-transfer-ticket',
  standalone: true,
  imports: [RouterModule, SpinnerComponent, NgClass],
  template: `
    <main class="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-gutter-lg">
      <!-- Top Back Navigation -->
      <div class="flex items-center justify-between gap-gutter-sm">
        <a
          routerLink="/"
          class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline transition-colors"
          >
          <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
          <span>Inicio BoletoCoqueto</span>
        </a>
        @if (auth.isAuthenticated()) {
          <a
            routerLink="/my-tickets"
            class="inline-flex items-center gap-2 font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline transition-colors"
            >
            <i class="fa-solid fa-ticket text-sm" aria-hidden="true"></i>
            <span>Mis Boletos</span>
          </a>
        }
      </div>
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div
          class="py-20 flex flex-col items-center justify-center gap-3 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl"
          >
          <tf-spinner size="lg" color="primary" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Verificando enlace seguro de transferencia...
          </p>
        </div>
      }
    
      <!-- Invalid / Not Found State -->
      @if (!isLoading() && !transfer()) {
        <section
          class="py-14 px-6 text-center bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl flex flex-col items-center gap-4"
          >
          <div class="w-16 h-16 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center text-2xl">
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
          </div>
          <div class="space-y-1.5 max-w-md">
            <h1 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Enlace de transferencia no disponible
            </h1>
            <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {{ loadError() || 'No encontramos una transferencia válida asociada a este enlace.' }}
            </p>
          </div>
          <a
            routerLink="/search"
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
            >
            <i class="fa-solid fa-compass" aria-hidden="true"></i>
            <span>Explorar Cartelera</span>
          </a>
        </section>
      }
    
      <!-- Transfer Summary Card -->
      @if (!isLoading() && transfer(); as tr) {
        <article
          class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden flex flex-col"
          >
          <!-- Header Banner -->
          <div class="bg-light-inverse-surface text-light-inverse-on-surface px-6 py-5 flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-1">
              <span class="inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-wider text-light-tertiary">
                <i class="fa-solid fa-right-left text-xs" aria-hidden="true"></i>
                <span>Transferencia Segura de Boletos</span>
              </span>
              <h1 class="font-headline text-headline-md text-light-inverse-on-surface leading-tight">
                {{ tr.order.event.name }}
              </h1>
            </div>
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm font-semibold"
              [ngClass]="statusBadgeClass()"
              >
              <i class="fa-solid text-xs" [ngClass]="statusIconClass()" aria-hidden="true"></i>
              <span>{{ statusLabel() }}</span>
            </span>
          </div>
          <div class="p-6 flex flex-col gap-gutter-lg">
            <!-- Event & Order Overview Subcard -->
            <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col sm:flex-row gap-4 items-start">
              @if (tr.order.event.flyer_url) {
                <img
                  [src]="tr.order.event.flyer_url"
                  [alt]="tr.order.event.name"
                  class="w-full sm:w-28 h-40 sm:h-28 rounded-md object-cover shrink-0"
                  />
              }
              @if (!tr.order.event.flyer_url) {
                <div
                  class="w-full sm:w-28 h-28 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0"
                  >
                  <i class="fa-solid fa-ticket text-3xl" aria-hidden="true"></i>
                </div>
              }
              <div class="flex-1 min-w-0 flex flex-col gap-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-mono text-mono-md tabular-nums font-semibold text-light-primary dark:text-dark-primary">
                    {{ tr.order.order_number }}
                  </span>
                  <span class="font-mono text-mono-md tabular-nums font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {{ formatTotal(tr.order.total) }}
                  </span>
                </div>
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface leading-snug">
                  {{ tr.order.event.name }}
                </h2>
                <div class="flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <p class="flex items-center gap-2">
                    <i class="fa-solid fa-music text-xs text-light-primary dark:text-dark-primary w-4 text-center" aria-hidden="true"></i>
                    <span>{{ tr.order.event.artist_name }}</span>
                  </p>
                  <p class="flex items-center gap-2">
                    <i class="fa-regular fa-calendar text-xs text-light-primary dark:text-dark-primary w-4 text-center" aria-hidden="true"></i>
                    <span>{{ formatEventDate(tr.order.event.event_date) }}</span>
                  </p>
                  <p class="flex items-center gap-2">
                    <i class="fa-solid fa-location-dot text-xs text-light-primary dark:text-dark-primary w-4 text-center" aria-hidden="true"></i>
                    <span>{{ tr.order.event.venue_name }}</span>
                  </p>
                </div>
              </div>
            </div>
            <!-- Items Included -->
            <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Localidades incluidas
                </h3>
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ totalTicketCount() }} {{ totalTicketCount() === 1 ? 'acceso' : 'accesos' }}
                </span>
              </div>
              <div class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                @for (item of tr.order.items; track item) {
                  <div
                    class="py-2.5 flex items-center justify-between gap-3"
                    >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-7 h-7 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-label-sm tabular-nums font-bold flex items-center justify-center shrink-0">
                        {{ item.quantity }}
                      </span>
                      <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {{ item.ticket_type_name }}
                      </span>
                    </div>
                    <span class="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      {{ formatCurrency(item.unit_price) }}
                    </span>
                  </div>
                }
              </div>
            </div>
            <!-- Transfer Metadata -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Transferido por
                </span>
                <p class="font-body text-body-md font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5 truncate">
                  {{ tr.sender_name }}
                </p>
              </div>
              <div class="bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 rounded-lg p-3.5">
                <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Destinatario indicado
                </span>
                <p class="font-body text-body-md font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5 truncate">
                  {{ tr.recipient_name || tr.recipient_email }}
                </p>
                @if (tr.recipient_name) {
                  <p
                    class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate"
                    >
                    {{ tr.recipient_email }}
                  </p>
                }
              </div>
            </div>
            <!-- Status-Specific Notices -->
            @if (tr.status === 'accepted') {
              <div
                class="p-4 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/40 dark:border-dark-tertiary/40 flex flex-col gap-2"
                >
                <p class="font-label text-label-lg flex items-center gap-2">
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                  <span>Esta transferencia ya fue aceptada</span>
                </p>
                <p class="font-body text-body-sm opacity-90">
                  El boleto ya pertenece al nuevo titular y puede consultarse desde la sección Mis Boletos.
                </p>
                <div class="pt-1">
                  <a
                    routerLink="/my-tickets"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                    >
                    <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                    <span>Ir a Mis Boletos</span>
                  </a>
                </div>
              </div>
            }
            @if (tr.status === 'cancelled') {
              <div
                class="p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 flex flex-col gap-1.5"
                >
                <p class="font-label text-label-lg flex items-center gap-2">
                  <i class="fa-solid fa-ban" aria-hidden="true"></i>
                  <span>Transferencia cancelada</span>
                </p>
                <p class="font-body text-body-sm opacity-90">
                  El titular original canceló este enlace de transferencia. Solicítale un nuevo enlace si aún desean transferir el boleto.
                </p>
              </div>
            }
            @if (tr.status === 'expired') {
              <div
                class="p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 flex flex-col gap-1.5"
                >
                <p class="font-label text-label-lg flex items-center gap-2">
                  <i class="fa-regular fa-clock" aria-hidden="true"></i>
                  <span>Enlace expirado</span>
                </p>
                <p class="font-body text-body-sm opacity-90">
                  Los enlaces de transferencia vencen automáticamente a las 48 horas por seguridad. Pide al titular que genere un nuevo enlace desde Mis Boletos.
                </p>
              </div>
            }
            @if (tr.status === 'pending' && !tr.can_accept) {
              <div
                class="p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 flex flex-col gap-1.5"
                >
                <p class="font-label text-label-lg flex items-center gap-2">
                  <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                  <span>Boleto no elegible para transferencia</span>
                </p>
                <p class="font-body text-body-sm opacity-90">
                  Esta orden ya fue usada en puerta, cuenta con un reembolso activo o el evento ya comenzó.
                </p>
              </div>
            }
            <!-- Active Pending Transfer Actions -->
            @if (tr.status === 'pending' && tr.can_accept) {
              <!-- Own Transfer Notice -->
              @if (isOwnTransfer()) {
                <div
                  class="p-4 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2"
                  >
                  <p class="font-label text-label-lg flex items-center gap-2">
                    <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                    <span>Tú generaste esta transferencia</span>
                  </p>
                  <p class="font-body text-body-sm opacity-90">
                    Comparte esta URL con la persona que recibirá el boleto. Si cambias de opinión, puedes cancelarla desde Mis Boletos antes de que sea aceptada.
                  </p>
                  <div class="pt-1">
                    <a
                      routerLink="/my-tickets"
                      class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
                      >
                      <span>Gestionar en Mis Boletos</span>
                    </a>
                  </div>
                </div>
              }
              <!-- Recipient Acceptance Section -->
              @if (!isOwnTransfer()) {
                <div class="flex flex-col gap-4">
                  <div class="p-4 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-start gap-3">
                    <i class="fa-solid fa-shield-halved text-light-primary dark:text-dark-primary mt-0.5 shrink-0" aria-hidden="true"></i>
                    <div class="space-y-1">
                      <p class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        Protección anti-duplicado
                      </p>
                      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Al aceptar, el boleto se asignará a tu cuenta y el enlace público anterior quedará invalidado automáticamente. Válido hasta {{ formatEventDate(tr.expires_at) }}.
                      </p>
                    </div>
                  </div>
                  <!-- Recipient Email Mismatch Warning -->
                  @if (isRecipientMismatch()) {
                    <div
                      class="p-4 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 flex flex-col gap-2.5"
                      >
                      <p class="font-label text-label-lg flex items-center gap-2">
                        <i class="fa-solid fa-envelope-circle-check" aria-hidden="true"></i>
                        <span>Cuenta distinta al destinatario</span>
                      </p>
                      <p class="font-body text-body-sm opacity-90">
                        Esta transferencia fue enviada exclusivamente para
                        <strong class="font-semibold">{{ tr.recipient_email }}</strong>, pero tienes sesión iniciada como
                        <strong class="font-semibold">{{ auth.user()?.email }}</strong>.
                      </p>
                      <div class="pt-1">
                        <button
                          type="button"
                          (click)="onSwitchAccount()"
                          class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90 transition-opacity"
                          >
                          <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                          <span>Cambiar de cuenta</span>
                        </button>
                      </div>
                    </div>
                  }
                  <!-- Current Signed-In User Context -->
                  @if (auth.user(); as currentUser) {
                    <p
                      class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                      @if (!isRecipientMismatch()) {
                        Recibirás este boleto en tu cuenta
                        <strong class="font-semibold text-light-on-surface dark:text-dark-on-surface">{{ currentUser.email }}</strong>.
                      }
                    </p>
                  }
                  <!-- Accept Error -->
                  @if (actionError()) {
                    <div
                      class="p-3.5 rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-body text-body-sm flex items-center gap-2.5"
                      >
                      <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
                      <span>{{ actionError() }}</span>
                    </div>
                  }
                  <button
                    type="button"
                    (click)="onAcceptClick()"
                    [disabled]="isAccepting() || isRecipientMismatch()"
                    class="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 transition-opacity disabled:opacity-60"
                    >
                    @if (isAccepting()) {
                      <tf-spinner size="sm" />
                    }
                    @if (!isAccepting()) {
                      <i class="fa-solid fa-ticket" aria-hidden="true"></i>
                    }
                    <span>{{ isAccepting() ? 'Aceptando boleto...' : 'Aceptar Boleto' }}</span>
                  </button>
                  @if (!auth.isAuthenticated()) {
                    <p
                      class="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                      Al hacer clic te llevaremos a iniciar sesión o crear tu cuenta gratuita para guardar el boleto.
                    </p>
                  }
                </div>
              }
            }
          </div>
        </article>
      }
    </main>
    `,
})
export class TransferTicketComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transferService = inject(TicketTransferService);
  readonly auth = inject(AuthService);

  readonly token = signal('');
  readonly isLoading = signal(true);
  readonly isAccepting = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly transfer = signal<TransferPreviewData | null>(null);

  readonly isOwnTransfer = computed(() => {
    const user = this.auth.user();
    const tr = this.transfer();
    return Boolean(user && tr && user.id === tr.from_user_id);
  });

  readonly isRecipientMismatch = computed(() => {
    const userEmail = this.auth.user()?.email?.trim().toLowerCase();
    const recipientEmail = this.transfer()?.recipient_email?.trim().toLowerCase();
    return Boolean(userEmail && recipientEmail && userEmail !== recipientEmail);
  });

  readonly totalTicketCount = computed(() => {
    const items = this.transfer()?.order.items || [];
    return items.reduce((sum, item) => sum + (item.quantity || 0), 0) || 1;
  });

  readonly statusLabel = computed(() => {
    const tr = this.transfer();
    if (!tr) return '';
    switch (tr.status) {
      case 'pending':
        return tr.can_accept ? 'Disponible para aceptar' : 'No disponible';
      case 'accepted':
        return 'Aceptada';
      case 'cancelled':
        return 'Cancelada';
      case 'expired':
        return 'Expirada';
      default:
        return tr.status;
    }
  });

  readonly statusIconClass = computed(() => {
    const tr = this.transfer();
    if (!tr) return 'fa-circle-info';
    switch (tr.status) {
      case 'pending':
        return tr.can_accept ? 'fa-clock' : 'fa-circle-exclamation';
      case 'accepted':
        return 'fa-circle-check';
      case 'cancelled':
        return 'fa-ban';
      case 'expired':
        return 'fa-hourglass-end';
      default:
        return 'fa-circle-info';
    }
  });

  readonly statusBadgeClass = computed(() => {
    const tr = this.transfer();
    if (!tr) return '';
    if (tr.status === 'pending' && tr.can_accept) {
      return 'bg-light-tertiary text-light-on-tertiary';
    }
    if (tr.status === 'accepted') {
      return 'bg-light-tertiary-container text-light-on-tertiary-container';
    }
    return 'bg-light-error-container text-light-on-error-container';
  });

  async ngOnInit(): Promise<void> {
    const routeToken = (this.route.snapshot.paramMap.get('token') || '').trim();
    this.token.set(routeToken);

    if (!routeToken) {
      this.loadError.set('El enlace de transferencia está incompleto.');
      this.isLoading.set(false);
      return;
    }

    await Promise.all([
      this.auth.waitForAuthReady(),
      this.loadTransfer(routeToken),
    ]);
  }

  private async loadTransfer(token: string): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);

    try {
      const res = await this.transferService.getTransferByToken(token);
      if (!res.found || !res.transfer) {
        this.transfer.set(null);
        this.loadError.set(
          res.error || 'No encontramos una transferencia válida con este enlace.'
        );
      } else {
        this.transfer.set(res.transfer);
      }
    } catch (err: unknown) {
      console.error('Error loading ticket transfer:', err);
      this.transfer.set(null);
      this.loadError.set(
        'Ocurrió un error al consultar la transferencia. Intenta nuevamente.'
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async onSwitchAccount(): Promise<void> {
    const currentToken = this.token();
    await this.auth.logout();
    await this.router.navigate(['/login'], {
      queryParams: currentToken
        ? { returnUrl: `/transfer/${currentToken}` }
        : undefined,
    });
  }

  async onAcceptClick(): Promise<void> {
    if (this.isAccepting() || this.isRecipientMismatch()) return;

    const currentToken = this.token();
    if (!currentToken) return;

    await this.auth.waitForAuthReady();

    if (!this.auth.isAuthenticated()) {
      await this.router.navigate(['/login'], {
        queryParams: { returnUrl: `/transfer/${currentToken}` },
      });
      return;
    }

    this.isAccepting.set(true);
    this.actionError.set(null);

    try {
      const res = await this.transferService.acceptTransfer(currentToken);
      if (res.success) {
        await this.router.navigate(['/my-tickets']);
        return;
      }

      this.actionError.set(
        res.error || 'No fue posible aceptar la transferencia del boleto.'
      );
      await this.loadTransfer(currentToken);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error inesperado al aceptar el boleto.';
      this.actionError.set(msg);
    } finally {
      this.isAccepting.set(false);
    }
  }

  formatEventDate(isoDate: string | null): string {
    if (!isoDate) return 'Fecha por confirmar';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return (
      d.toLocaleDateString('es-MX', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' hrs'
    );
  }

  formatTotal(amount: number): string {
    const val = Number(amount ?? 0);
    if (val === 0) return 'Cortesía ($0.00 MXN)';
    return `${this.formatCurrency(val)} MXN`;
  }

  formatCurrency(amount: number): string {
    const val = Number(amount ?? 0);
    return `$${val.toLocaleString('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}
