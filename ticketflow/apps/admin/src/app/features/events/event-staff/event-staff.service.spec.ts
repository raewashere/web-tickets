import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '@ticketflow/data-access';
import { EventStaffService } from './event-staff.service';

describe('EventStaffService', () => {
  let service: EventStaffService;
  let rpcMock: jest.Mock;

  beforeEach(() => {
    rpcMock = jest.fn();

    const mockSupabase = {
      client: {
        from: jest.fn(),
        rpc: rpcMock,
        functions: {
          invoke: jest.fn(),
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [
        EventStaffService,
        { provide: SupabaseService, useValue: mockSupabase },
      ],
    });

    service = TestBed.inject(EventStaffService);
  });

  describe('getInvitationByToken', () => {
    it('returns null when RPC responds with { found: false }', async () => {
      rpcMock.mockResolvedValue({ data: { found: false }, error: null });

      const result = await service.getInvitationByToken('non-existent-token');

      expect(rpcMock).toHaveBeenCalledWith('get_staff_invitation_by_token', {
        p_token: 'non-existent-token',
      });
      expect(result).toBeNull();
    });

    it('returns null when RPC responds with [{ found: false }]', async () => {
      rpcMock.mockResolvedValue({ data: [{ found: false }], error: null });

      const result = await service.getInvitationByToken('');

      expect(result).toBeNull();
    });

    it('returns null when RPC responds with null data', async () => {
      rpcMock.mockResolvedValue({ data: null, error: null });

      const result = await service.getInvitationByToken('missing');

      expect(result).toBeNull();
    });

    it('returns invitation data when RPC responds with { found: true, ... }', async () => {
      const payload = {
        found: true,
        id: 'inv-1',
        event_id: 'evt-1',
        email: 'staff@example.com',
        status: 'pending',
        expires_at: '2099-01-01T00:00:00.000Z',
        events: {
          id: 'evt-1',
          name: 'Concierto Test',
          event_date: '2099-01-02T20:00:00.000Z',
          flyer_url: null,
        },
      };
      rpcMock.mockResolvedValue({ data: payload, error: null });

      const result = await service.getInvitationByToken('valid-token');

      expect(result).toEqual(payload);
    });
  });
});
