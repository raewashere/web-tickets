import { TestBed } from '@angular/core/testing';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  OfflineAccessCacheService,
  sha256FallbackHex,
} from './offline-access-cache.service';

describe('OfflineAccessCacheService', () => {
  let service: OfflineAccessCacheService;
  const eventId = 'evt-offline-001';
  const orderId1 = 'a1b2c3d4-1111-2222-3333-444455556666';
  const orderId2 = 'f0e1d2c3-7777-8888-9999-aaaabbbbcccc';
  const orderIdUsed = 'deadbeef-0000-1111-2222-333344445555';

  const createMockSupabase = (
    orders: Array<{
      id: string;
      checked_in_at: string | null;
      guest_name?: string | null;
      guest_email?: string | null;
      profiles?: { display_name?: string | null } | null;
      order_items?: Array<{
        quantity: number;
        ticket_types: { name: string; sku: string };
      }>;
    }>,
    eventRow: { id: string; name: string; doors_open: string | null } = {
      id: eventId,
      name: 'Noche de Stand-Up',
      doors_open: null,
    }
  ): SupabaseClient => {
    const fromMock = jest.fn((table: string) => {
      if (table === 'events') {
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({ data: eventRow, error: null }),
            }),
          }),
        };
      }
      if (table === 'orders') {
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ data: orders, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    return { from: fromMock } as unknown as SupabaseClient;
  };

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();

    TestBed.configureTestingModule({
      providers: [OfflineAccessCacheService],
    });
    service = TestBed.inject(OfflineAccessCacheService);
  });

  afterEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  describe('Deterministic hashing of TICKETFLOW-AUTH-<id>', () => {
    it('should normalize prefixes and produce deterministic 64-char SHA-256 hex hashes', async () => {
      const canonical1 = service.buildCanonicalCode(`TICKETFLOW-AUTH-${orderId1}`);
      const canonical2 = service.buildCanonicalCode(`ticketflow-auth-${orderId1.toUpperCase()}`);
      const canonical3 = service.buildCanonicalCode(`BOLETOCOQUETO-AUTH-${orderId1}`);
      const canonical4 = service.buildCanonicalCode(orderId1);

      expect(canonical1).toBe(`TICKETFLOW-AUTH-${orderId1}`);
      expect(canonical2).toBe(canonical1);
      expect(canonical3).toBe(canonical1);
      expect(canonical4).toBe(canonical1);

      const hashA = await service.hashCode(canonical1);
      const hashB = await service.hashCode(canonical2);
      const fallbackHash = sha256FallbackHex(canonical1);

      expect(hashA).toMatch(/^[0-9a-f]{64}$/);
      expect(hashA).toBe(hashB);
      expect(hashA).toBe(fallbackHash);

      const otherHash = await service.hashCode(`TICKETFLOW-AUTH-${orderId2}`);
      expect(otherHash).not.toBe(hashA);
    });
  });

  describe('Offline cache download & validation flows', () => {
    beforeEach(async () => {
      const supabase = createMockSupabase([
        {
          id: orderId1,
          checked_in_at: null,
          profiles: { display_name: 'Carlos Méndez' },
          order_items: [
            { quantity: 2, ticket_types: { name: 'VIP', sku: 'SKU-VIP-01' } },
          ],
        },
        {
          id: orderId2,
          checked_in_at: null,
          guest_name: 'Lucía Vega',
          order_items: [
            { quantity: 1, ticket_types: { name: 'General', sku: 'SKU-GEN-01' } },
          ],
        },
        {
          id: orderIdUsed,
          checked_in_at: '2026-12-06T19:05:00.000Z',
          guest_email: 'usado@correo.com',
          order_items: [
            { quantity: 1, ticket_types: { name: 'General', sku: 'SKU-GEN-01' } },
          ],
        },
      ]);

      await service.downloadEventCache(eventId, supabase);
    });

    it('should validate a legitimate QR code offline, update local stats, and enqueue pending scan', async () => {
      const qrCode = `TICKETFLOW-AUTH-${orderId1}`;
      const scanTime = new Date('2026-12-06T20:15:00.000Z');

      const res = await service.validateOffline(eventId, qrCode, scanTime);

      expect(res.success).toBe(true);
      expect(res.result).toBe('valid');
      expect(res.offline).toBe(true);
      expect(res.customer_name).toBe('Carlos Méndez');
      expect(res.checked_in_at).toBe(scanTime.toISOString());
      expect(res.items).toEqual([
        { ticket_type_name: 'VIP', quantity: 2, sku: 'SKU-VIP-01' },
      ]);

      expect(service.getPendingQueueCount(eventId)).toBe(1);
      expect(service.getPendingQueue(eventId)[0]).toEqual({
        code: qrCode,
        eventId,
        scannedAt: scanTime.toISOString(),
      });

      const stats = service.computeOfflineStats(eventId);
      expect(stats).toEqual({
        totalSoldTickets: 4,
        totalCheckedIn: 3, // 1 pre-used + 2 newly checked-in
        totalOrders: 3,
        checkedInOrders: 2,
      });
    });

    it('should reject duplicate offline scan of the same code with already_used', async () => {
      const qrCode = `TICKETFLOW-AUTH-${orderId1}`;
      const firstScan = new Date('2026-12-06T20:00:00.000Z');
      const secondScan = new Date('2026-12-06T20:02:00.000Z');

      const res1 = await service.validateOffline(eventId, qrCode, firstScan);
      expect(res1.success).toBe(true);
      expect(res1.result).toBe('valid');

      const res2 = await service.validateOffline(eventId, qrCode, secondScan);
      expect(res2.success).toBe(false);
      expect(res2.result).toBe('already_used');
      expect(res2.offline).toBe(true);
      expect(res2.customer_name).toBe('Carlos Méndez');
      expect(res2.checked_in_at).toBe(firstScan.toISOString());

      // Duplicate scan must NOT be added to the pending queue a second time
      expect(service.getPendingQueueCount(eventId)).toBe(1);
    });

    it('should reject a ticket already marked checked_in_at in the downloaded cache', async () => {
      const res = await service.validateOffline(
        eventId,
        `TICKETFLOW-AUTH-${orderIdUsed}`
      );

      expect(res.success).toBe(false);
      expect(res.result).toBe('already_used');
      expect(res.offline).toBe(true);
      expect(service.getPendingQueueCount(eventId)).toBe(0);
    });

    it('should reject an unknown code with not_found and not enqueue it', async () => {
      const res = await service.validateOffline(
        eventId,
        'TICKETFLOW-AUTH-00000000-0000-0000-0000-000000000000'
      );

      expect(res.success).toBe(false);
      expect(res.result).toBe('not_found');
      expect(res.offline).toBe(true);
      expect(service.getPendingQueueCount(eventId)).toBe(0);
    });

    it('should return not_found when event cache has not been downloaded', async () => {
      const res = await service.validateOffline(
        'evt-missing-cache',
        `TICKETFLOW-AUTH-${orderId1}`
      );

      expect(res.success).toBe(false);
      expect(res.result).toBe('not_found');
      expect(res.offline).toBe(true);
    });

    it('should enforce doorsOpen restriction before opening time', async () => {
      const doorsEventId = 'evt-doors-001';
      const supabase = createMockSupabase(
        [
          {
            id: orderId1,
            checked_in_at: null,
            guest_name: 'Temprano',
            order_items: [
              { quantity: 1, ticket_types: { name: 'General', sku: 'SKU-GEN' } },
            ],
          },
        ],
        {
          id: doorsEventId,
          name: 'Show Nocturno',
          doors_open: '2026-12-06T20:00:00.000Z',
        }
      );

      await service.downloadEventCache(doorsEventId, supabase);

      const tooEarly = new Date('2026-12-06T19:30:00.000Z');
      const res = await service.validateOffline(
        doorsEventId,
        `TICKETFLOW-AUTH-${orderId1}`,
        tooEarly
      );

      expect(res.success).toBe(false);
      expect(res.result).toBe('doors_not_open');
      expect(res.offline).toBe(true);
      expect(service.getPendingQueueCount(doorsEventId)).toBe(0);
    });
  });

  describe('Pending queue synchronization (syncPendingScans)', () => {
    beforeEach(async () => {
      const supabase = createMockSupabase([
        {
          id: orderId1,
          checked_in_at: null,
          guest_name: 'Asistente 1',
          order_items: [
            { quantity: 1, ticket_types: { name: 'General', sku: 'SKU-GEN' } },
          ],
        },
        {
          id: orderId2,
          checked_in_at: null,
          guest_name: 'Asistente 2',
          order_items: [
            { quantity: 1, ticket_types: { name: 'VIP', sku: 'SKU-VIP' } },
          ],
        },
      ]);

      await service.downloadEventCache(eventId, supabase);
    });

    it('should sync all queued scans against mock validateFn and clear the queue', async () => {
      const code1 = `TICKETFLOW-AUTH-${orderId1}`;
      const code2 = `TICKETFLOW-AUTH-${orderId2}`;

      await service.validateOffline(eventId, code1);
      await service.validateOffline(eventId, code2);
      expect(service.getPendingQueueCount(eventId)).toBe(2);

      const validateFn = jest
        .fn()
        .mockResolvedValueOnce({ success: true, result: 'valid', message: 'OK' })
        .mockResolvedValueOnce({ success: false, result: 'already_used', message: 'Ya sincronizado' });

      const syncResult = await service.syncPendingScans(eventId, validateFn);

      expect(validateFn).toHaveBeenCalledTimes(2);
      expect(validateFn).toHaveBeenNthCalledWith(1, code1, eventId);
      expect(validateFn).toHaveBeenNthCalledWith(2, code2, eventId);
      expect(syncResult).toEqual({ synced: 2, failed: 0 });
      expect(service.getPendingQueueCount(eventId)).toBe(0);
      expect(service.getPendingQueue(eventId)).toEqual([]);
    });

    it('should retain only failed scans in the queue for later retry', async () => {
      const code1 = `TICKETFLOW-AUTH-${orderId1}`;
      const code2 = `TICKETFLOW-AUTH-${orderId2}`;

      await service.validateOffline(eventId, code1);
      await service.validateOffline(eventId, code2);

      const validateFn = jest
        .fn()
        .mockResolvedValueOnce({ success: true, result: 'valid', message: 'OK' })
        .mockRejectedValueOnce(new Error('Network timeout'));

      const syncResult = await service.syncPendingScans(eventId, validateFn);

      expect(syncResult).toEqual({ synced: 1, failed: 1 });
      expect(service.getPendingQueueCount(eventId)).toBe(1);
      expect(service.getPendingQueue(eventId)[0].code).toBe(code2);
    });

    it('should normalize BC- short manual codes when enqueuing so online sync matches validate_ticket_qr', async () => {
      const shortHex = orderId1.slice(0, 8).toUpperCase();
      const res = await service.validateOffline(eventId, `BC-${shortHex}`);

      expect(res.success).toBe(true);
      expect(res.result).toBe('valid');
      expect(service.getPendingQueue(eventId)[0].code).toBe(shortHex);

      const validateFn = jest
        .fn()
        .mockResolvedValueOnce({ success: true, result: 'valid', message: 'OK' });
      const syncResult = await service.syncPendingScans(eventId, validateFn);

      expect(validateFn).toHaveBeenCalledWith(shortHex, eventId);
      expect(syncResult).toEqual({ synced: 1, failed: 0 });
    });

    it('should download offline manifest via SECURITY DEFINER RPC for doorman role', async () => {
      const rpcEventId = 'evt-doorman-rpc';
      const rpcMock = jest.fn().mockResolvedValue({
        data: {
          authorized: true,
          event_id: rpcEventId,
          event_name: 'Show Doorman',
          doors_open: null,
          orders: [
            {
              id: orderId1,
              checked_in_at: null,
              customer_name: 'Ana Portería',
              items: [{ ticket_type_name: 'General', quantity: 1, sku: 'SKU-GEN' }],
            },
          ],
        },
        error: null,
      });
      const supabaseWithRpc = { rpc: rpcMock } as unknown as SupabaseClient;

      const cache = await service.downloadEventCache(rpcEventId, supabaseWithRpc);

      expect(rpcMock).toHaveBeenCalledWith('get_event_offline_access_manifest', {
        p_event_id: rpcEventId,
      });
      expect(cache.eventName).toBe('Show Doorman');
      expect(cache.tickets).toHaveLength(1);
      expect(cache.tickets[0].customerName).toBe('Ana Portería');
    });
  });
});
