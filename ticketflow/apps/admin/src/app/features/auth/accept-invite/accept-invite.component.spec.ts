import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { AuthService } from '@ticketflow/data-access';
import type { StaffInvitationWithRelations } from '@ticketflow/models';
import { EventStaffService } from '../../events/event-staff/event-staff.service';
import { AcceptInviteComponent } from './accept-invite.component';

describe('AcceptInviteComponent', () => {
  let getInvitationByTokenMock: jest.Mock;
  let acceptInvitationMock: jest.Mock;

  const createComponent = async (token: string | null) => {
    getInvitationByTokenMock = jest.fn();
    acceptInvitationMock = jest.fn();

    const mockAuth = {
      waitForAuthReady: jest.fn().mockResolvedValue(undefined),
      isAuthenticated: signal(false),
      user: signal(null),
      signInWithGoogle: jest.fn(),
    };

    const mockStaffService = {
      getInvitationByToken: getInvitationByTokenMock,
      acceptInvitation: acceptInvitationMock,
    };

    await TestBed.configureTestingModule({
      imports: [AcceptInviteComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(token !== null ? { token } : {}),
            },
          },
        },
        { provide: AuthService, useValue: mockAuth },
        { provide: EventStaffService, useValue: mockStaffService },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AcceptInviteComponent);
    return { fixture, component: fixture.componentInstance };
  };

  it('shows error state when invitation is not found (null)', async () => {
    const { component } = await createComponent('invalid-token');
    getInvitationByTokenMock.mockResolvedValue(null);

    await component.ngOnInit();

    expect(component.invitation()).toBeNull();
    expect(component.errorMessage()).toBe('Esta invitación no existe o el enlace es incorrecto.');
    expect(component.isLoading()).toBe(false);
  });

  it('shows error state when invitation status is revoked', async () => {
    const { component } = await createComponent('revoked-token');
    getInvitationByTokenMock.mockResolvedValue({
      id: 'inv-1',
      event_id: 'evt-1',
      email: 'staff@example.com',
      token: 'revoked-token',
      invited_by: null,
      status: 'revoked',
      expires_at: '2099-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    } satisfies StaffInvitationWithRelations);

    await component.ngOnInit();

    expect(component.invitation()).toBeNull();
    expect(component.errorMessage()).toBe('Esta invitación fue cancelada o revocada por el organizador.');
  });

  it('shows error state when invitation status is accepted', async () => {
    const { component } = await createComponent('accepted-token');
    getInvitationByTokenMock.mockResolvedValue({
      id: 'inv-2',
      event_id: 'evt-1',
      email: 'staff@example.com',
      token: 'accepted-token',
      invited_by: null,
      status: 'accepted',
      expires_at: '2099-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    } satisfies StaffInvitationWithRelations);

    await component.ngOnInit();

    expect(component.invitation()).toBeNull();
    expect(component.errorMessage()).toBe('Esta invitación ya fue aceptada anteriormente.');
  });

  it('shows error state when invitation status is expired', async () => {
    const { component } = await createComponent('expired-token');
    getInvitationByTokenMock.mockResolvedValue({
      id: 'inv-3',
      event_id: 'evt-1',
      email: 'staff@example.com',
      token: 'expired-token',
      invited_by: null,
      status: 'expired',
      expires_at: '2099-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
    } satisfies StaffInvitationWithRelations);

    await component.ngOnInit();

    expect(component.invitation()).toBeNull();
    expect(component.errorMessage()).toBe('Esta invitación ha expirado.');
  });

  it('shows error state when invitation expires_at is in the past', async () => {
    const { component } = await createComponent('past-token');
    getInvitationByTokenMock.mockResolvedValue({
      id: 'inv-4',
      event_id: 'evt-1',
      email: 'staff@example.com',
      token: 'past-token',
      invited_by: null,
      status: 'pending',
      expires_at: '2020-01-01T00:00:00.000Z',
      created_at: '2020-01-01T00:00:00.000Z',
    } satisfies StaffInvitationWithRelations);

    await component.ngOnInit();

    expect(component.invitation()).toBeNull();
    expect(component.errorMessage()).toBe('Esta invitación ha expirado.');
  });

  it('loads valid pending invitation', async () => {
    const { component } = await createComponent('valid-token');
    const validInvite: StaffInvitationWithRelations = {
      id: 'inv-5',
      event_id: 'evt-1',
      email: 'staff@example.com',
      token: 'valid-token',
      invited_by: null,
      status: 'pending',
      expires_at: '2099-01-01T00:00:00.000Z',
      created_at: '2026-01-01T00:00:00.000Z',
      events: {
        id: 'evt-1',
        name: 'Concierto Oficial',
        event_date: '2099-01-02T20:00:00.000Z',
        flyer_url: null,
      },
    };
    getInvitationByTokenMock.mockResolvedValue(validInvite);

    await component.ngOnInit();

    expect(component.errorMessage()).toBeNull();
    expect(component.invitation()).toEqual(validInvite);
    expect(component.isLoading()).toBe(false);
  });
});
