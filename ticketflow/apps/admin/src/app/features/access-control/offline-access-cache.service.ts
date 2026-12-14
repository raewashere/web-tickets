import { Injectable, OnDestroy, signal } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { reportError, reportWarn } from '@ticketflow/data-access';
import type {
  CheckInStats,
  ValidationItem,
  ValidationResponse,
} from './access-control.service';

export interface OfflineCachedTicket {
  codeHash: string;
  legacyCodeHash?: string | null;
  orderShort: string;
  customerName: string;
  items: ValidationItem[];
  checkedInAt: string | null;
}

export interface OfflineEventCache {
  cachedAt: string;
  eventId: string;
  eventName: string;
  doorsOpen: string | null;
  tickets: OfflineCachedTicket[];
}

export interface PendingOfflineScan {
  code: string;
  eventId: string;
  scannedAt: string;
  attempts?: number;
}

export interface OfflineValidationResponse extends ValidationResponse {
  offline: true;
}

export interface OfflineCacheSummary {
  eventId: string;
  eventName: string;
  cachedAt: string;
  doorsOpen: string | null;
  totalOrders: number;
  totalTickets: number;
  checkedInOrders: number;
  checkedInTickets: number;
}

export interface SyncOfflineResult {
  synced: number;
  failed: number;
  conflicts: number;
}

export interface OfflineEventMetadata {
  eventName?: string;
  doorsOpen?: string | null;
}

export type OfflineSyncValidateFn = (
  code: string,
  eventId: string
) => Promise<ValidationResponse | { success?: boolean; result?: string }>;

interface OrderItemRow {
  quantity: number | null;
  ticket_types?:
    | { name?: string | null; sku?: string | null }
    | Array<{ name?: string | null; sku?: string | null }>
    | null;
}

interface OrderCacheRow {
  id: string;
  qr_token?: string | null;
  checked_in_at: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  profiles?:
    | { display_name?: string | null }
    | Array<{ display_name?: string | null }>
    | null;
  order_items?: OrderItemRow[] | null;
}

const CACHE_KEY_PREFIX = 'bc_offline_event_';
const QUEUE_KEY_PREFIX = 'bc_offline_queue_';

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function encodeUtf8(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let codePoint = input.charCodeAt(i);
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if ((codePoint & 0xfc00) === 0xd800 && i + 1 < input.length) {
      const next = input.charCodeAt(++i);
      codePoint = 0x10000 + (((codePoint & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    } else {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Pure TypeScript FIPS 180-4 SHA-256 fallback for environments where
 * `crypto.subtle` is unavailable (e.g., Jest/JSDOM, Node without WebCrypto, or non-HTTPS).
 * Produces the exact same 64-character lowercase hex digest as Web Crypto SHA-256.
 */
export function sha256FallbackHex(input: string): string {
  const bytes = encodeUtf8(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

@Injectable({ providedIn: 'root' })
export class OfflineAccessCacheService implements OnDestroy {
  private readonly _isOnline = signal<boolean>(
    OfflineAccessCacheService.readInitialOnlineState()
  );

  /** Reactive online/offline state synchronized with browser network events. */
  readonly isOnline = this._isOnline.asReadonly();

  private readonly handleOnline = (): void => {
    this._isOnline.set(true);
  };

  private readonly handleOffline = (): void => {
    this._isOnline.set(false);
  };

  constructor() {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
  }

  private static readInitialOnlineState(): boolean {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }

  getCacheStorageKey(eventId: string): string {
    return `${CACHE_KEY_PREFIX}${eventId}`;
  }

  getQueueStorageKey(eventId: string): string {
    return `${QUEUE_KEY_PREFIX}${eventId}`;
  }

  /**
   * Extracts the underlying order identifier from a QR or manual code string.
   */
  extractOrderIdentifier(rawCode: string): string {
    const trimmed = (rawCode || '').trim();
    if (!trimmed) return '';
    if (/^TICKETFLOW-AUTH-/i.test(trimmed)) {
      return trimmed.slice('TICKETFLOW-AUTH-'.length).trim();
    }
    if (/^BOLETOCOQUETO-AUTH-/i.test(trimmed)) {
      return trimmed.slice('BOLETOCOQUETO-AUTH-'.length).trim();
    }
    if (/^AUTH:/i.test(trimmed)) {
      return trimmed.slice('AUTH:'.length).trim();
    }
    return trimmed;
  }

  /**
   * Builds the canonical auth code used for SHA-256 hashing.
   * Preserves signed `BC2.<uuid>.<ver>.<sig>` tokens verbatim without prefixing,
   * and normalizes legacy codes to `TICKETFLOW-AUTH-<order_id>`.
   */
  buildCanonicalCode(rawCodeOrOrderId: string): string {
    const trimmed = (rawCodeOrOrderId || '').trim();
    if (!trimmed) return '';
    if (/^BC2\./.test(trimmed)) {
      return trimmed;
    }
    const id = this.extractOrderIdentifier(trimmed);
    if (!id) return '';
    return `TICKETFLOW-AUTH-${id.toLowerCase()}`;
  }

  /**
   * Computes a lowercase hex SHA-256 hash using Web Crypto (`crypto.subtle.digest`)
   * with a deterministic pure-TS SHA-256 fallback when `crypto.subtle` is unavailable.
   */
  async hashCode(value: string): Promise<string> {
    const subtle =
      typeof globalThis !== 'undefined'
        ? globalThis.crypto?.subtle
        : undefined;

    if (subtle && typeof subtle.digest === 'function') {
      try {
        const encoded = encodeUtf8(value);
        const buffer = await subtle.digest(
          'SHA-256',
          encoded as BufferSource
        );
        const bytes = new Uint8Array(buffer);
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return hex;
      } catch {
        // Fall through to deterministic pure-TS SHA-256 fallback
      }
    }

    return sha256FallbackHex(value);
  }

  /**
   * Downloads confirmed orders for an event from Supabase, hashes each
   * `TICKETFLOW-AUTH-<order_id>`, and stores only hashes + minimal metadata
   * in `localStorage` under `bc_offline_event_<eventId>`.
   */
  async downloadEventCache(
    eventId: string,
    supabaseClient: SupabaseClient,
    eventMeta?: OfflineEventMetadata
  ): Promise<OfflineEventCache> {
    let eventName = eventMeta?.eventName || 'Evento';
    let doorsOpen: string | null = eventMeta?.doorsOpen ?? null;
    const tickets: OfflineCachedTicket[] = [];

    // Prefer SECURITY DEFINER RPC so accepted doormen (event_staff) can prepare
    // the offline cache even when direct `orders` SELECT RLS is restricted.
    let loadedFromRpc = false;
    if (typeof (supabaseClient as { rpc?: unknown }).rpc === 'function') {
      try {
        const rpcRes = await supabaseClient.rpc(
          'get_event_offline_access_manifest',
          { p_event_id: eventId }
        );
        const manifest = rpcRes.data as {
          authorized?: boolean;
          error?: string;
          event_name?: string;
          doors_open?: string | null;
          orders?: Array<{
            id?: string;
            qr_token?: string | null;
            code_hash?: string | null;
            legacy_code_hash?: string | null;
            order_short?: string | null;
            checked_in_at: string | null;
            customer_name?: string | null;
            items?: ValidationItem[];
          }>;
        } | null;

        if (!rpcRes.error && manifest) {
          if (manifest.authorized === false) {
            throw new Error(
              manifest.error ||
                'No tienes permiso para preparar el modo offline de este evento.'
            );
          }
          if (manifest.authorized === true && Array.isArray(manifest.orders)) {
            eventName = manifest.event_name || eventName;
            if (manifest.doors_open !== undefined) {
              doorsOpen = manifest.doors_open;
            }
            for (const row of manifest.orders) {
              let codeHash: string | null = null;
              let legacyCodeHash: string | null = null;

              if (row.code_hash && typeof row.code_hash === 'string') {
                codeHash = row.code_hash.trim().toLowerCase();
                legacyCodeHash =
                  row.legacy_code_hash && typeof row.legacy_code_hash === 'string'
                    ? row.legacy_code_hash.trim().toLowerCase()
                    : null;
              } else if (row.legacy_code_hash && typeof row.legacy_code_hash === 'string') {
                const normalizedLegacy = row.legacy_code_hash.trim().toLowerCase();
                codeHash = normalizedLegacy;
                legacyCodeHash = normalizedLegacy;
              } else if (row.id) {
                const legacyCanonical = this.buildCanonicalCode(row.id);
                const computedLegacyHash = await this.hashCode(legacyCanonical);
                legacyCodeHash = computedLegacyHash;
                codeHash = row.qr_token
                  ? await this.hashCode(row.qr_token.trim())
                  : computedLegacyHash;
              }

              if (!codeHash) continue;

              const orderShort = (
                row.order_short ||
                (row.id ? row.id.slice(0, 8) : '')
              ).toUpperCase();

              tickets.push({
                codeHash,
                legacyCodeHash,
                orderShort,
                customerName: row.customer_name || 'Asistente',
                items: Array.isArray(row.items) ? row.items : [],
                checkedInAt: row.checked_in_at ?? null,
              });
            }
            loadedFromRpc = true;
          }
        }
      } catch (err: unknown) {
        if (
          err instanceof Error &&
          err.message.includes('No tienes permiso')
        ) {
          throw err;
        }
        // Fallback to direct table queries when RPC migration 029 is not yet deployed
      }
    }

    if (!loadedFromRpc) {
      // Fetch up-to-date event metadata when available
      try {
        const { data: eventRow } = await supabaseClient
          .from('events')
          .select('id, name, doors_open')
          .eq('id', eventId)
          .maybeSingle();

        if (eventRow) {
          eventName = (eventRow as { name?: string }).name || eventName;
          const rowDoors = (eventRow as { doors_open?: string | null }).doors_open;
          if (rowDoors !== undefined) {
            doorsOpen = rowDoors;
          }
        }
      } catch {
        // Retain caller-supplied metadata if events lookup is unavailable
      }

      const primaryQuery = await supabaseClient
        .from('orders')
        .select(
          'id, checked_in_at, guest_name, guest_email, profiles!orders_customer_id_fkey(display_name), order_items(quantity, ticket_types(name, sku))'
        )
        .eq('event_id', eventId)
        .eq('status', 'confirmed');

      let rows: OrderCacheRow[] = [];
      if (!primaryQuery.error) {
        rows = (primaryQuery.data || []) as unknown as OrderCacheRow[];
      } else {
        // Retry without profiles join in case of RLS or FK alias mismatch
        const fallbackQuery = await supabaseClient
          .from('orders')
          .select(
            'id, checked_in_at, guest_name, guest_email, order_items(quantity, ticket_types(name, sku))'
          )
          .eq('event_id', eventId)
          .eq('status', 'confirmed');

        if (fallbackQuery.error) {
          throw new Error(
            fallbackQuery.error.message ||
              'No se pudieron descargar las órdenes confirmadas del evento.'
          );
        }
        rows = (fallbackQuery.data || []) as unknown as OrderCacheRow[];
      }

      for (const row of rows) {
        const legacyCanonical = this.buildCanonicalCode(row.id);
        const legacyCodeHash = await this.hashCode(legacyCanonical);
        const codeHash = row.qr_token
          ? await this.hashCode(row.qr_token.trim())
          : legacyCodeHash;

        const profileObj = Array.isArray(row.profiles)
          ? row.profiles[0]
          : row.profiles;
        const customerName =
          profileObj?.display_name ||
          row.guest_name ||
          row.guest_email ||
          'Asistente';

        const items: ValidationItem[] = (row.order_items || []).map((item) => {
          const tt = Array.isArray(item.ticket_types)
            ? item.ticket_types[0]
            : item.ticket_types;
          return {
            ticket_type_name: tt?.name || 'Boleto',
            quantity: item.quantity ?? 1,
            sku: tt?.sku || '',
          };
        });

        tickets.push({
          codeHash,
          legacyCodeHash,
          orderShort: row.id.slice(0, 8).toUpperCase(),
          customerName,
          items,
          checkedInAt: row.checked_in_at ?? null,
        });
      }
    }

    const cache: OfflineEventCache = {
      cachedAt: new Date().toISOString(),
      eventId,
      eventName,
      doorsOpen,
      tickets,
    };

    this.writeStorage(this.getCacheStorageKey(eventId), cache);
    return cache;
  }

  /**
   * Reads the cached event payload from `localStorage`.
   */
  getEventCache(eventId: string): OfflineEventCache | null {
    if (!eventId) return null;
    const parsed = this.readStorage<OfflineEventCache>(
      this.getCacheStorageKey(eventId)
    );
    if (!parsed || !Array.isArray(parsed.tickets)) return null;
    return parsed;
  }

  /**
   * Returns a lightweight summary of the cached orders and tickets for an event.
   */
  getCacheSummary(eventId: string): OfflineCacheSummary | null {
    const cache = this.getEventCache(eventId);
    if (!cache) return null;

    let totalTickets = 0;
    let checkedInOrders = 0;
    let checkedInTickets = 0;

    for (const ticket of cache.tickets) {
      const qty = this.sumTicketQuantity(ticket.items);
      totalTickets += qty;
      if (ticket.checkedInAt) {
        checkedInOrders++;
        checkedInTickets += qty;
      }
    }

    return {
      eventId: cache.eventId,
      eventName: cache.eventName,
      cachedAt: cache.cachedAt,
      doorsOpen: cache.doorsOpen,
      totalOrders: cache.tickets.length,
      totalTickets,
      checkedInOrders,
      checkedInTickets,
    };
  }

  /**
   * Computes live CheckInStats directly from the offline cache so KPIs stay accurate without network.
   */
  computeOfflineStats(eventId: string): CheckInStats | null {
    const summary = this.getCacheSummary(eventId);
    if (!summary) return null;
    return {
      totalSoldTickets: summary.totalTickets,
      totalCheckedIn: summary.checkedInTickets,
      totalOrders: summary.totalOrders,
      checkedInOrders: summary.checkedInOrders,
    };
  }

  /**
   * Removes the stored offline cache for an event.
   */
  clearEventCache(eventId: string): void {
    this.removeStorage(this.getCacheStorageKey(eventId));
  }

  /**
   * Validates a scanned or manually entered QR code against the local SHA-256 hash cache.
   * Enforces `doorsOpen`, detects `already_used` (from DB snapshot or local pending queue),
   * and enqueues valid scans into `bc_offline_queue_<eventId>` for later synchronization.
   */
  async validateOffline(
    eventId: string,
    rawCode: string,
    now: Date = new Date()
  ): Promise<OfflineValidationResponse> {
    const cache = this.getEventCache(eventId);
    if (!cache) {
      return {
        success: false,
        result: 'not_found',
        message:
          'No hay caché offline descargado para este evento. Pulsa "Preparar modo offline" con conexión primero.',
        offline: true,
      };
    }

    if (cache.doorsOpen) {
      const doorsDate = this.parseDoorsOpen(cache.doorsOpen, now);
      if (doorsDate && now.getTime() < doorsDate.getTime()) {
        return {
          success: false,
          result: 'doors_not_open',
          message: `Las puertas aún no han abierto. Apertura programada: ${this.formatDoorsTimestamp(doorsDate)}.`,
          offline: true,
        };
      }
    }

    const trimmedRaw = (rawCode || '').trim();
    const canonical = this.buildCanonicalCode(trimmedRaw);
    if (!canonical) {
      return {
        success: false,
        result: 'not_found',
        message: 'Código de boleto vacío o inválido.',
        offline: true,
      };
    }

    const isSignedCode = /^BC2\./.test(trimmedRaw);
    const codeHash = await this.hashCode(canonical);
    const ticketIndex = cache.tickets.findIndex((t) =>
      isSignedCode
        ? t.codeHash === codeHash
        : t.codeHash === codeHash ||
          (Boolean(t.legacyCodeHash) && t.legacyCodeHash === codeHash)
    );
    const codeToQueue = trimmedRaw;

    if (ticketIndex === -1) {
      return {
        success: false,
        result: 'not_found',
        message: 'Boleto no encontrado en el caché offline de este evento.',
        offline: true,
      };
    }

    const ticket = cache.tickets[ticketIndex];
    const pendingQueue = this.getPendingQueue(eventId);
    const queuedEntry = await this.findMatchingQueueEntry(pendingQueue, ticket);

    const existingCheckIn = ticket.checkedInAt || queuedEntry?.scannedAt || null;
    if (existingCheckIn) {
      return {
        success: false,
        result: 'already_used',
        message: `Este boleto ya fue utilizado${
          queuedEntry ? ' en modo offline' : ''
        } (${this.formatShortTime(existingCheckIn)}).`,
        customer_name: ticket.customerName,
        checked_in_at: existingCheckIn,
        items: ticket.items,
        offline: true,
      };
    }

    const scannedAt = now.toISOString();
    cache.tickets[ticketIndex] = {
      ...ticket,
      checkedInAt: scannedAt,
    };
    this.writeStorage(this.getCacheStorageKey(eventId), cache);

    const updatedQueue: PendingOfflineScan[] = [
      ...pendingQueue,
      {
        code: codeToQueue,
        eventId,
        scannedAt,
      },
    ];
    this.writeStorage(this.getQueueStorageKey(eventId), updatedQueue);

    return {
      success: true,
      result: 'valid',
      message: 'Acceso concedido (Validado Offline — pendiente de sincronización).',
      customer_name: ticket.customerName,
      checked_in_at: scannedAt,
      items: ticket.items,
      offline: true,
    };
  }

  /**
   * Returns all pending offline scans queued for an event.
   */
  getPendingQueue(eventId: string): PendingOfflineScan[] {
    if (!eventId) return [];
    const parsed = this.readStorage<PendingOfflineScan[]>(
      this.getQueueStorageKey(eventId)
    );
    return Array.isArray(parsed) ? parsed : [];
  }

  /**
   * Returns the number of pending offline scans waiting to be synced for an event.
   */
  getPendingQueueCount(eventId: string): number {
    return this.getPendingQueue(eventId).length;
  }

  /**
   * Replays queued offline scans against Supabase using `validateFn(code, eventId)`.
   * Removes successfully synced entries (including server-confirmed `already_used`),
   * removes `refunded` conflicts without retrying forever, and keeps failed entries
   * in the queue for retry.
   */
  async syncPendingScans(
    eventId: string,
    validateFn: OfflineSyncValidateFn
  ): Promise<SyncOfflineResult> {
    const queue = this.getPendingQueue(eventId);
    if (queue.length === 0) {
      return { synced: 0, failed: 0, conflicts: 0 };
    }

    let synced = 0;
    let failed = 0;
    let conflicts = 0;
    const remaining: PendingOfflineScan[] = [];

    const MAX_SYNC_ATTEMPTS = 5;

    for (const entry of queue) {
      const nextAttempts = (entry.attempts ?? 0) + 1;
      try {
        const res = await validateFn(entry.code, entry.eventId);
        const isConflict = Boolean(res) && res.result === 'refunded';
        const isSynced =
          Boolean(res) &&
          (res.success === true ||
            res.result === 'valid' ||
            res.result === 'already_used');

        if (isSynced) {
          synced++;
        } else if (isConflict) {
          conflicts++;
        } else {
          failed++;
          if (nextAttempts < MAX_SYNC_ATTEMPTS) {
            remaining.push({ ...entry, attempts: nextAttempts });
          } else {
            reportWarn('Dropping offline scan after max sync attempts', {
              operation: 'offlineCache.syncQueue',
              eventId: entry.eventId,
              attempts: nextAttempts,
              result: res?.result,
            });
          }
        }
      } catch (err) {
        failed++;
        reportError(err, {
          operation: 'offlineCache.syncQueue',
          eventId: entry.eventId,
          attempts: nextAttempts,
        });
        if (nextAttempts < MAX_SYNC_ATTEMPTS) {
          remaining.push({ ...entry, attempts: nextAttempts });
        }
      }
    }

    if (remaining.length === 0) {
      this.removeStorage(this.getQueueStorageKey(eventId));
    } else {
      this.writeStorage(this.getQueueStorageKey(eventId), remaining);
    }

    return { synced, failed, conflicts };
  }

  private async findMatchingQueueEntry(
    queue: PendingOfflineScan[],
    ticket: OfflineCachedTicket
  ): Promise<PendingOfflineScan | null> {
    for (const entry of queue) {
      const canonical = this.buildCanonicalCode(entry.code);
      if (canonical) {
        const entryHash = await this.hashCode(canonical);
        if (
          entryHash === ticket.codeHash ||
          (Boolean(ticket.legacyCodeHash) && entryHash === ticket.legacyCodeHash)
        ) {
          return entry;
        }
      }
    }
    return null;
  }

  private sumTicketQuantity(items: ValidationItem[]): number {
    if (!items || items.length === 0) return 1;
    return items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  private parseDoorsOpen(doorsOpen: string, referenceNow: Date): Date | null {
    const parsed = new Date(doorsOpen);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
    const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(doorsOpen.trim());
    if (timeMatch) {
      const dt = new Date(referenceNow);
      dt.setHours(
        Number(timeMatch[1]),
        Number(timeMatch[2]),
        Number(timeMatch[3] || 0),
        0
      );
      return dt;
    }
    return null;
  }

  private formatDoorsTimestamp(date: Date): string {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} a las ${hh}:${min} hrs`;
  }

  private formatShortTime(isoDate: string): string {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${min} hrs`;
  }

  private getLocalStorage(): Storage | null {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage;
      }
    } catch {
      // Storage blocked or unavailable (SSR / private browsing restrictions)
    }
    return null;
  }

  private readStorage<T>(key: string): T | null {
    const storage = this.getLocalStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, value: unknown): void {
    const storage = this.getLocalStorage();
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('OfflineAccessCacheService storage write failed:', err);
    }
  }

  private removeStorage(key: string): void {
    const storage = this.getLocalStorage();
    if (!storage) return;
    try {
      storage.removeItem(key);
    } catch {
      // Ignore removal errors
    }
  }
}
