import { TestBed } from '@angular/core/testing';
import {
  SecurityAuditComponent,
  formatMxTimestamp,
  sanitizeCsvCell,
} from './security-audit.component';
import {
  BackofficeService,
  SecurityAuditLog,
} from '../../services/backoffice.service';
import { ToastService } from '@ticketflow/shared-ui';

const MOCK_LOGS: SecurityAuditLog[] = [
  {
    id: 'log-1',
    created_at: '2026-12-06T22:15:30.000Z',
    severity: 'critical',
    event_type: 'unauthorized_qr_scan',
    actor_user_id: 'user-111',
    actor_ip: '203.0.113.10',
    target_table: 'orders',
    target_id: 'ord-999',
    metadata: { reason: 'not_assigned_doorman' },
  },
  {
    id: 'log-2',
    created_at: '2026-12-06T21:00:00.000Z',
    severity: 'high',
    event_type: 'forged_or_revoked_qr',
    actor_user_id: 'user-222',
    actor_ip: '198.51.100.7',
    target_table: 'orders',
    target_id: 'ord-888',
    metadata: { format: 'BC2' },
  },
  {
    id: 'log-3',
    created_at: '2026-12-06T20:00:00.000Z',
    severity: 'warn',
    event_type: 'ticket_transfer_email_mismatch',
    actor_user_id: 'user-333',
    actor_ip: null,
    target_table: 'ticket_transfers',
    target_id: 'tr-777',
    metadata: {},
  },
];

describe('SecurityAuditComponent', () => {
  let backofficeSpy: {
    getSecurityAuditLogs: jest.Mock;
    runSecurityAnomalyCheck: jest.Mock;
  };
  let toastSpy: {
    success: jest.Mock;
    warning: jest.Mock;
    error: jest.Mock;
    info: jest.Mock;
  };

  beforeEach(async () => {
    backofficeSpy = {
      getSecurityAuditLogs: jest.fn().mockResolvedValue({
        logs: MOCK_LOGS,
        total: MOCK_LOGS.length,
      }),
      runSecurityAnomalyCheck: jest.fn().mockResolvedValue({
        checked_at: '2026-12-06T22:20:00.000Z',
        window_minutes: 5,
        alerts_created: 1,
        alerts: [
          {
            log_id: 'log-4',
            event_type: 'anomaly_qr_validation_spike',
            target_id: 'evt-1',
            count: 14,
          },
        ],
      }),
    };

    toastSpy = {
      success: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SecurityAuditComponent],
      providers: [
        { provide: BackofficeService, useValue: backofficeSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();
  });

  it('loads audit logs, computes severity KPIs, and filters by search query', async () => {
    const fixture = TestBed.createComponent(SecurityAuditComponent);
    const component = fixture.componentInstance;

    await component.ngOnInit();

    expect(backofficeSpy.getSecurityAuditLogs).toHaveBeenCalled();
    expect(component.totalRecords()).toBe(3);
    expect(component.severityCounts()).toEqual({
      critical: 1,
      high: 1,
      warn: 1,
      info: 0,
    });

    component.searchQuery.set('203.0.113.10');
    expect(component.filteredLogs().length).toBe(1);
    expect(component.filteredLogs()[0].id).toBe('log-1');

    component.toggleRow('log-1');
    expect(component.expandedLogId()).toBe('log-1');
    component.toggleRow('log-1');
    expect(component.expandedLogId()).toBeNull();
  });

  it('runs server-side anomaly detection scan and notifies admin', async () => {
    const fixture = TestBed.createComponent(SecurityAuditComponent);
    const component = fixture.componentInstance;

    await component.runAnomalyScan();

    expect(backofficeSpy.runSecurityAnomalyCheck).toHaveBeenCalled();
    expect(toastSpy.warning).toHaveBeenCalledWith(
      'Anomalías detectadas',
      expect.stringContaining('1 alerta(s)')
    );
    expect(backofficeSpy.getSecurityAuditLogs).toHaveBeenCalled();
  });

  it('sanitizes CSV cells against formula injection and formats dd/MM/yyyy timestamps', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+123')).toBe('"\'+123"');
    expect(sanitizeCsvCell('normal_event')).toBe('"normal_event"');
    expect(formatMxTimestamp('2026-12-06T22:15:30.000Z')).toMatch(
      /^\d{2}\/\d{2}\/2026 \d{2}:\d{2}:\d{2}$/
    );
  });
});
