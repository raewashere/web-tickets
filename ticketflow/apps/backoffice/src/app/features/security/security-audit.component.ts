import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  BackofficeService,
  SecurityAuditLog,
  SecurityAuditSeverity,
} from '../../services/backoffice.service';
import {
  DateTimeInputComponent,
  SpinnerComponent,
  ToastService,
} from '@ticketflow/shared-ui';
import { reportError, toUserMessage } from '@ticketflow/data-access';

const EVENT_TYPE_LABELS: Record<string, string> = {
  signup_role_escalation_blocked: 'Intento de escalación de rol en registro',
  admin_role_granted: 'Rol Admin asignado',
  admin_role_revoked: 'Rol Admin revocado',
  role_changed: 'Cambio de rol de usuario',
  unauthorized_qr_scan: 'Escaneo QR sin autorización',
  forged_or_revoked_qr: 'Código QR falsificado o revocado',
  revoked_legacy_qr_attempt: 'Intento con QR legado revocado',
  order_checkin_reset: 'Reinicio sospechoso de check-in en orden',
  refunded_order_reactivated: 'Reactivación de orden reembolsada',
  unauthorized_offline_manifest: 'Descarga no autorizada de manifiesto offline',
  ticket_transfer_email_mismatch: 'Correo no coincide en transferencia de boleto',
  staff_invite_email_mismatch: 'Correo no coincide en invitación de staff',
  webhook_signature_failed: 'Firma inválida en webhook de PayPal',
  anomaly_qr_validation_spike: 'Anomalía: pico de escaneos QR fallidos',
  anomaly_webhook_signature_spike: 'Anomalía: pico de firmas webhook inválidas',
  anomaly_ticket_lock_hoarding: 'Anomalía: acaparamiento de inventario (>30%)',
  payout_created: 'Liquidación / payout registrado',
  payout_updated: 'Liquidación / payout modificado',
  platform_settings_updated: 'Configuración global modificada',
  refund_status_changed: 'Estado de reembolso actualizado',
  artist_meta_pixel_updated: 'Meta Pixel de artista actualizado',
  security_alert_smoke_test: 'Prueba de alerta de seguridad',
};

const SEVERITY_META: Record<
  SecurityAuditSeverity,
  { label: string; icon: string; badgeClass: string }
> = {
  critical: {
    label: 'Crítico',
    icon: 'fa-skull-crossbones',
    badgeClass:
      'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-bold',
  },
  high: {
    label: 'Alto',
    icon: 'fa-triangle-exclamation',
    badgeClass:
      'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container font-bold',
  },
  warn: {
    label: 'Advertencia',
    icon: 'fa-circle-exclamation',
    badgeClass:
      'bg-light-tertiary text-light-on-tertiary font-semibold',
  },
  info: {
    label: 'Info',
    icon: 'fa-circle-info',
    badgeClass:
      'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-medium',
  },
};

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatMxTimestamp(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

@Component({
  selector: 'app-security-audit',
  standalone: true,
  imports: [FormsModule, SpinnerComponent, DateTimeInputComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-xl">
      <!-- Header -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div>
          <span class="inline-flex items-center gap-1.5 mb-2 px-3 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm uppercase tracking-wider font-bold">
            <i class="fa-solid fa-shield-halved text-xs" aria-hidden="true"></i>
            <span>Centro de Seguridad e Intrusión</span>
          </span>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Auditoría de Seguridad
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Registro inmutable de incidentes, alertas de detección de intrusión y cambios sensibles de la plataforma.
          </p>
        </div>
    
        <div class="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
          <!-- Auto-refresh toggle -->
          <button
            type="button"
            (click)="toggleAutoRefresh()"
            [attr.aria-pressed]="autoRefreshEnabled()"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border font-label text-label-sm transition-colors"
            [ngClass]="
              autoRefreshEnabled()
                ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-secondary dark:border-dark-secondary text-light-on-secondary-container dark:text-dark-on-secondary-container font-semibold'
                : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
            "
            >
            <span
              class="inline-block w-2 h-2 rounded-full"
              [ngClass]="
                autoRefreshEnabled()
                  ? 'bg-light-secondary dark:bg-dark-secondary animate-pulse'
                  : 'bg-light-outline dark:bg-dark-outline'
              "
              aria-hidden="true"
            ></span>
            <span>{{ autoRefreshEnabled() ? 'Auto 30s activo' : 'Auto 30s' }}</span>
          </button>
    
          <!-- Run anomaly scan -->
          <button
            type="button"
            (click)="runAnomalyScan()"
            [disabled]="isScanningAnomalies()"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
            <i
              class="fa-solid"
              [ngClass]="isScanningAnomalies() ? 'fa-spinner fa-spin' : 'fa-magnifying-glass-chart'"
              aria-hidden="true"
            ></i>
            <span>{{ isScanningAnomalies() ? 'Escaneando...' : 'Detectar Anomalías' }}</span>
          </button>
    
          <!-- Export CSV -->
          <button
            type="button"
            (click)="exportCsv()"
            [disabled]="filteredLogs().length === 0"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-40"
            >
            <i class="fa-solid fa-file-csv" aria-hidden="true"></i>
            <span>Exportar CSV</span>
          </button>
    
          <!-- Manual Refresh -->
          <button
            type="button"
            (click)="loadLogs()"
            [disabled]="isLoading()"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors disabled:opacity-50"
            >
            <i class="fa-solid fa-arrows-rotate" [class.animate-spin]="isLoading()" aria-hidden="true"></i>
            <span>Actualizar</span>
          </button>
        </div>
      </div>
    
      <!-- KPI Summary Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">Críticos</span>
            <i class="fa-solid fa-skull-crossbones text-light-error dark:text-dark-error text-sm" aria-hidden="true"></i>
          </div>
          <span class="font-mono text-headline-md font-bold text-light-error dark:text-dark-error tabular-nums">
            {{ severityCounts().critical }}
          </span>
          <span class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Envían correo inmediato
          </span>
        </div>
    
        <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">Altos</span>
            <i class="fa-solid fa-triangle-exclamation text-light-error dark:text-dark-error text-sm" aria-hidden="true"></i>
          </div>
          <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {{ severityCounts().high }}
          </span>
          <span class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Envían correo inmediato
          </span>
        </div>
    
        <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">Advertencias</span>
            <i class="fa-solid fa-circle-exclamation text-light-tertiary text-sm" aria-hidden="true"></i>
          </div>
          <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {{ severityCounts().warn }}
          </span>
          <span class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Intentos bloqueados / avisos
          </span>
        </div>
    
        <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">Total en consulta</span>
            <i class="fa-solid fa-list-check text-light-primary dark:text-dark-primary text-sm" aria-hidden="true"></i>
          </div>
          <span class="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {{ totalRecords() }}
          </span>
          <span class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Mostrando {{ filteredLogs().length }} evento(s)
          </span>
        </div>
      </div>
    
      <!-- Filters Bar -->
      <div class="p-4 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <!-- Search input -->
          <div class="w-full lg:max-w-md relative">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline text-xs" aria-hidden="true">
              <i class="fa-solid fa-magnifying-glass"></i>
            </span>
            <input
              type="text"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              aria-label="Buscar por tipo de evento, IP, tabla o ID"
              placeholder="Buscar por evento, IP, tabla, usuario o target ID..."
              class="w-full pl-9 pr-3.5 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm"
              />
          </div>
    
          <!-- Severity Filter Pills -->
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="selectSeverity('all')"
              [ngClass]="selectedSeverity() === 'all'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
              class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
              >
              Todos
            </button>
            <button
              type="button"
              (click)="selectSeverity('critical')"
              [ngClass]="selectedSeverity() === 'critical'
                ? 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
              class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
              >
              Críticos
            </button>
            <button
              type="button"
              (click)="selectSeverity('high')"
              [ngClass]="selectedSeverity() === 'high'
                ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
              class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
              >
              Altos
            </button>
            <button
              type="button"
              (click)="selectSeverity('warn')"
              [ngClass]="selectedSeverity() === 'warn'
                ? 'bg-light-tertiary text-light-on-tertiary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
              class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
              >
              Advertencias
            </button>
            <button
              type="button"
              (click)="selectSeverity('info')"
              [ngClass]="selectedSeverity() === 'info'
                ? 'bg-light-secondary text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary font-bold'
                : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:opacity-90'"
              class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap"
              >
              Info
            </button>
          </div>
        </div>
    
        <!-- Date Range Row (dd/MM/yyyy) -->
        <div class="pt-3 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-12 gap-3 items-end">
          <div class="lg:col-span-3">
            <span class="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Desde (dd/MM/aaaa)
            </span>
            <tf-date-time-input [ngModel]="dateFrom()"
              (ngModelChange)="onDateFromChange($event)"
              [includeTime]="false"
              ariaLabel="Filtrar logs desde fecha dd/MM/aaaa"
             />
          </div>
    
          <div class="lg:col-span-3">
            <span class="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Hasta (dd/MM/aaaa)
            </span>
            <tf-date-time-input [ngModel]="dateTo()"
              (ngModelChange)="onDateToChange($event)"
              [includeTime]="false"
              ariaLabel="Filtrar logs hasta fecha dd/MM/aaaa"
             />
          </div>
    
          <div class="lg:col-span-3 flex items-center gap-2">
            <button
              type="button"
              (click)="applyDateFilters()"
              class="px-4 py-2.5 rounded-md bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-semibold hover:border-light-primary dark:hover:border-dark-primary transition-colors"
              >
              Aplicar fechas
            </button>
            @if (dateFrom() || dateTo() || searchQuery() || selectedSeverity() !== 'all') {
              <button
                type="button"
                (click)="clearFilters()"
                class="px-3 py-2.5 rounded-md font-label text-label-sm text-light-error dark:text-dark-error hover:underline"
                >
                Limpiar
              </button>
            }
          </div>
    
          <div class="lg:col-span-3 text-left lg:text-right">
            @if (lastUpdatedAt()) {
              <span class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Actualizado: {{ formatTimestamp(lastUpdatedAt()!) }}
              </span>
            }
          </div>
        </div>
      </div>
    
      <!-- Error Banner -->
      @if (errorMessage()) {
        <div
          role="alert"
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 flex items-center gap-3"
          >
          <i class="fa-solid fa-circle-exclamation shrink-0" aria-hidden="true"></i>
          <span class="font-body text-body-sm">{{ errorMessage() }}</span>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Consultando bitácora de seguridad...
          </p>
        </div>
      }
    
      <!-- Empty State -->
      @if (!isLoading() && !errorMessage() && filteredLogs().length === 0) {
        <div
          class="py-16 px-6 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-3"
          >
          <span class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
            <i class="fa-solid fa-shield-halved text-xl" aria-hidden="true"></i>
          </span>
          <h2 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Sin incidentes con los filtros actuales
          </h2>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            No se encontraron eventos registrados en <code>security_audit_logs</code> para los criterios seleccionados.
          </p>
        </div>
      }
    
      <!-- Audit Logs Table -->
      @if (!isLoading() && filteredLogs().length > 0) {
        <div
          class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th class="py-3 px-4">Fecha / Hora</th>
                  <th class="py-3 px-4">Severidad</th>
                  <th class="py-3 px-4">Evento</th>
                  <th class="py-3 px-4">Objetivo</th>
                  <th class="py-3 px-4">Actor / IP</th>
                  <th class="py-3 px-4 text-right">Detalle</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                @for (log of filteredLogs(); track trackByLogId($index, log)) {
                  <tr
                    (click)="toggleRow(log.id)"
                    class="cursor-pointer hover:bg-light-surface-variant/50 dark:hover:bg-dark-surface-variant/40 transition-colors"
                    >
                    <td class="py-3 px-4 font-mono text-xs text-light-on-surface dark:text-dark-on-surface whitespace-nowrap tabular-nums">
                      {{ formatTimestamp(log.created_at) }}
                    </td>
                    <td class="py-3 px-4 whitespace-nowrap">
                      <span
                        class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm"
                        [ngClass]="getSeverityMeta(log.severity).badgeClass"
                        >
                        <i [class]="'fa-solid ' + getSeverityMeta(log.severity).icon + ' text-[11px]'" aria-hidden="true"></i>
                        <span>{{ getSeverityMeta(log.severity).label }}</span>
                      </span>
                    </td>
                    <td class="py-3 px-4">
                      <div class="font-label text-label-md text-light-on-surface dark:text-dark-on-surface font-semibold">
                        {{ getEventLabel(log.event_type) }}
                      </div>
                      <div class="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {{ log.event_type }}
                      </div>
                    </td>
                    <td class="py-3 px-4 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      @if (log.target_table) {
                        <div class="font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {{ log.target_table }}
                        </div>
                      }
                      @if (log.target_id) {
                        <div class="truncate max-w-[180px]" [title]="log.target_id">
                          {{ log.target_id }}
                        </div>
                      }
                      @if (!log.target_table && !log.target_id) {
                        <span>—</span>
                      }
                    </td>
                    <td class="py-3 px-4 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      @if (log.actor_ip) {
                        <div class="text-light-on-surface dark:text-dark-on-surface">
                          {{ log.actor_ip }}
                        </div>
                      }
                      @if (log.actor_user_id) {
                        <div class="truncate max-w-[160px]" [title]="log.actor_user_id">
                          {{ log.actor_user_id }}
                        </div>
                      }
                      @if (!log.actor_ip && !log.actor_user_id) {
                        <span>Sistema / Anónimo</span>
                      }
                    </td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        (click)="$event.stopPropagation(); toggleRow(log.id)"
                        [attr.aria-expanded]="expandedLogId() === log.id"
                        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-sm transition-colors"
                        >
                        <span>{{ expandedLogId() === log.id ? 'Ocultar' : 'JSON' }}</span>
                        <i
                          class="fa-solid fa-chevron-down text-[10px] transition-transform duration-200"
                          [class.rotate-180]="expandedLogId() === log.id"
                          aria-hidden="true"
                        ></i>
                      </button>
                    </td>
                  </tr>
                  <!-- Expanded Metadata Drawer -->
                  @if (expandedLogId() === log.id) {
                    <tr class="bg-light-surface dark:bg-dark-surface-container-low">
                      <td colspan="6" class="p-4 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                        <div class="flex flex-col gap-3">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-4 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              <span><strong>Log ID:</strong> {{ log.id }}</span>
                              @if (log.actor_user_id) {
                                <span><strong>Actor UID:</strong> {{ log.actor_user_id }}</span>
                              }
                              @if (log.target_id) {
                                <span><strong>Target ID:</strong> {{ log.target_id }}</span>
                              }
                            </div>
                            <button
                              type="button"
                              (click)="copyMetadata(log)"
                              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:border-light-primary transition-colors"
                              >
                              <i class="fa-regular fa-copy text-xs" aria-hidden="true"></i>
                              <span>Copiar JSON</span>
                            </button>
                          </div>
                          <pre class="p-3 rounded-lg bg-light-inverse-surface text-light-inverse-on-surface font-mono text-xs overflow-x-auto max-h-72">{{ formatMetadataJson(log.metadata) }}</pre>
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
    `,
})
export class SecurityAuditComponent implements OnInit, OnDestroy {
  private readonly backofficeService = inject(BackofficeService);
  private readonly toast = inject(ToastService);

  readonly logs = signal<SecurityAuditLog[]>([]);
  readonly totalRecords = signal(0);
  readonly isLoading = signal(true);
  readonly isScanningAnomalies = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly lastUpdatedAt = signal<string | null>(null);
  readonly expandedLogId = signal<string | null>(null);

  readonly selectedSeverity = signal<SecurityAuditSeverity | 'all'>('all');
  readonly searchQuery = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly autoRefreshEnabled = signal(false);

  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly severityCounts = computed(() => {
    const counts = { critical: 0, high: 0, warn: 0, info: 0 };
    for (const log of this.logs()) {
      if (log.severity in counts) {
        counts[log.severity] += 1;
      }
    }
    return counts;
  });

  readonly filteredLogs = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.logs();

    return this.logs().filter((log) => {
      const label = this.getEventLabel(log.event_type).toLowerCase();
      const metaText = JSON.stringify(log.metadata || {}).toLowerCase();
      return (
        log.event_type.toLowerCase().includes(q) ||
        label.includes(q) ||
        (log.actor_ip || '').toLowerCase().includes(q) ||
        (log.actor_user_id || '').toLowerCase().includes(q) ||
        (log.target_table || '').toLowerCase().includes(q) ||
        (log.target_id || '').toLowerCase().includes(q) ||
        metaText.includes(q)
      );
    });
  });

  async ngOnInit(): Promise<void> {
    await this.loadLogs();
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
  }

  private consecutiveLoadFailures = 0;
  private readonly MAX_AUTO_REFRESH_FAILURES = 3;

  async loadLogs(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const result = await this.backofficeService.getSecurityAuditLogs({
        severity: this.selectedSeverity(),
        dateFrom: this.dateFrom() || undefined,
        dateTo: this.dateTo() || undefined,
        limit: 250,
      });
      this.logs.set(result.logs);
      this.totalRecords.set(result.total);
      this.lastUpdatedAt.set(new Date().toISOString());
      this.consecutiveLoadFailures = 0;
    } catch (err: unknown) {
      this.consecutiveLoadFailures += 1;
      const classified = reportError(err, {
        operation: 'backoffice.securityAudit.loadLogs',
        severity: this.selectedSeverity(),
        consecutiveFailures: this.consecutiveLoadFailures,
      });
      this.errorMessage.set(
        toUserMessage(classified, 'No se pudo cargar la bitácora de seguridad.'),
      );
      // Circuit breaker for polling: stop hammering a failing endpoint (Rule 9)
      if (
        this.autoRefreshEnabled() &&
        this.consecutiveLoadFailures >= this.MAX_AUTO_REFRESH_FAILURES
      ) {
        this.stopAutoRefresh();
        this.toast.warning(
          'Actualización automática pausada',
          'Se detuvo el refresco automático tras varios errores consecutivos. Reintenta manualmente.',
        );
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  async selectSeverity(severity: SecurityAuditSeverity | 'all'): Promise<void> {
    this.selectedSeverity.set(severity);
    await this.loadLogs();
  }

  onDateFromChange(isoDate: string): void {
    this.dateFrom.set(isoDate || '');
  }

  onDateToChange(isoDate: string): void {
    this.dateTo.set(isoDate || '');
  }

  async applyDateFilters(): Promise<void> {
    await this.loadLogs();
  }

  async clearFilters(): Promise<void> {
    this.selectedSeverity.set('all');
    this.searchQuery.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    await this.loadLogs();
  }

  async runAnomalyScan(): Promise<void> {
    if (this.isScanningAnomalies()) return;
    this.isScanningAnomalies.set(true);

    try {
      const res = await this.backofficeService.runSecurityAnomalyCheck();
      if (res.alerts_created > 0) {
        this.toast.warning(
          'Anomalías detectadas',
          `Se registraron ${res.alerts_created} alerta(s) nueva(s) en los últimos ${res.window_minutes} minutos.`
        );
      } else {
        this.toast.success(
          'Sin anomalías activas',
          `Escaneo completado (ventana de ${res.window_minutes} min): no se detectaron picos anómalos.`
        );
      }
      await this.loadLogs();
    } catch (err: unknown) {
      const classified = reportError(err, {
        operation: 'backoffice.securityAudit.runAnomalyScan',
      });
      this.toast.error(
        'Error en escaneo',
        toUserMessage(classified, 'Error al ejecutar detección de anomalías.'),
      );
    } finally {
      this.isScanningAnomalies.set(false);
    }
  }

  toggleAutoRefresh(): void {
    if (this.autoRefreshEnabled()) {
      this.stopAutoRefresh();
    } else {
      this.autoRefreshEnabled.set(true);
      this.refreshTimer = setInterval(() => {
        void this.loadLogs();
      }, 30000);
    }
  }

  private stopAutoRefresh(): void {
    this.autoRefreshEnabled.set(false);
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  toggleRow(id: string): void {
    this.expandedLogId.set(this.expandedLogId() === id ? null : id);
  }

  trackByLogId(_index: number, item: SecurityAuditLog): string {
    return item.id;
  }

  getEventLabel(eventType: string): string {
    return (
      EVENT_TYPE_LABELS[eventType] ||
      eventType.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
    );
  }

  getSeverityMeta(severity: SecurityAuditSeverity) {
    return SEVERITY_META[severity] || SEVERITY_META.info;
  }

  formatTimestamp(iso: string): string {
    return formatMxTimestamp(iso);
  }

  formatMetadataJson(metadata: Record<string, unknown>): string {
    try {
      return JSON.stringify(metadata ?? {}, null, 2);
    } catch {
      return '{}';
    }
  }

  async copyMetadata(log: SecurityAuditLog): Promise<void> {
    const payload = JSON.stringify(log, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      this.toast.success('Copiado', 'Detalle del evento de seguridad copiado al portapapeles.');
    } catch {
      this.toast.info('Portapapeles no disponible', 'Selecciona el texto del bloque JSON para copiarlo.');
    }
  }

  exportCsv(): void {
    const rows = this.filteredLogs();
    if (rows.length === 0) return;

    const headers = [
      'Fecha (dd/MM/aaaa HH:mm:ss)',
      'Severidad',
      'Evento',
      'Descripción',
      'Tabla Objetivo',
      'Target ID',
      'Actor UID',
      'Actor IP',
      'Metadata JSON',
    ];

    const lines = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((log) =>
        [
          formatMxTimestamp(log.created_at),
          log.severity,
          log.event_type,
          this.getEventLabel(log.event_type),
          log.target_table || '',
          log.target_id || '',
          log.actor_user_id || '',
          log.actor_ip || '',
          JSON.stringify(log.metadata || {}),
        ]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `boletocoqueto-auditoria-seguridad-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
