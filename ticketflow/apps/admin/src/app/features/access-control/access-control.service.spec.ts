import { TestBed } from '@angular/core/testing';
import { AuthService, SupabaseService } from '@ticketflow/data-access';
import { AccessControlService } from './access-control.service';

interface MockAuth {
  roles: () => string[];
  isAdmin: () => boolean;
  isArtist: () => boolean;
  isDoormanOnly: () => boolean;
  user: () => { id: string } | null;
  getCurrentArtistId: () => Promise<string | null>;
}

describe('AccessControlService — Doorman Event Scoping', () => {
  const setup = (authMock: MockAuth, supabaseMock: unknown) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AccessControlService,
        { provide: AuthService, useValue: authMock },
        { provide: SupabaseService, useValue: { client: supabaseMock } },
      ],
    });
    return TestBed.inject(AccessControlService);
  };

  it('returns ONLY events where a doorman has an accepted event_staff assignment', async () => {
    const queriedTables: string[] = [];
    const inCalls: Array<{ col: string; vals: unknown[] }> = [];

    const supabaseMock = {
      from: (table: string) => {
        queriedTables.push(table);
        if (table === 'event_staff') {
          return {
            select: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [{ event_id: 'evt-invited-1' }],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            in: (col: string, vals: unknown[]) => {
              inCalls.push({ col, vals });
              return {
                order: async () => ({
                  data: [
                    { id: 'evt-invited-1', name: 'Invited Show', event_date: '2026-12-20T20:00:00Z' },
                  ],
                  error: null,
                }),
              };
            },
          }),
        };
      },
      rpc: async () => ({ data: null, error: null }),
    };

    const service = setup(
      {
        roles: () => ['doorman'],
        isAdmin: () => false,
        isArtist: () => false,
        isDoormanOnly: () => true,
        user: () => ({ id: 'doorman-1' }),
        getCurrentArtistId: async () => null,
      },
      supabaseMock,
    );

    const events = await service.getEvents();
    expect(events.map((e) => e.id)).toEqual(['evt-invited-1']);
    expect(queriedTables).toEqual(['event_staff', 'events']);
    expect(inCalls).toEqual([{ col: 'id', vals: ['evt-invited-1'] }]);
  });

  it('never executes an unfiltered events query for non-admin without artist profile or invitations', async () => {
    const queriedTables: string[] = [];

    const supabaseMock = {
      from: (table: string) => {
        queriedTables.push(table);
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        };
      },
      rpc: async () => ({ data: null, error: null }),
    };

    const service = setup(
      {
        roles: () => ['artist', 'doorman'],
        isAdmin: () => false,
        isArtist: () => true,
        isDoormanOnly: () => false,
        user: () => ({ id: 'user-no-artist-no-invite' }),
        getCurrentArtistId: async () => null,
      },
      supabaseMock,
    );

    const events = await service.getEvents();
    expect(events).toEqual([]);
    expect(queriedTables).toEqual(['event_staff']);
    expect(queriedTables).not.toContain('events');
  });

  it('canAccessEvent returns true ONLY for invited event and false for uninvited event', async () => {
    const supabaseMock = {
      from: (table: string) => {
        if (table !== 'event_staff') throw new Error(`Unexpected table: ${table}`);
        return {
          select: () => ({
            eq: (_c1: string, eventId: string) => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: eventId === 'evt-invited' ? { event_id: 'evt-invited' } : null,
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      },
    };

    const service = setup(
      {
        roles: () => ['doorman'],
        isAdmin: () => false,
        isArtist: () => false,
        isDoormanOnly: () => true,
        user: () => ({ id: 'doorman-1' }),
        getCurrentArtistId: async () => null,
      },
      supabaseMock,
    );

    expect(await service.canAccessEvent('evt-invited')).toBe(true);
    expect(await service.canAccessEvent('evt-other')).toBe(false);
  });
});
