import { Injectable, inject } from '@angular/core';
import {
  SupabaseService,
  AuthService,
  reportError,
  toUserMessage,
} from '@ticketflow/data-access';
import type { Event } from '@ticketflow/models';

export interface ValidationItem {
  ticket_type_name: string;
  quantity: number;
  sku: string;
}

export interface ValidationResponse {
  success: boolean;
  result:
    | 'valid'
    | 'already_used'
    | 'invalid_event'
    | 'not_found'
    | 'unpaid'
    | 'doors_not_open'
    | 'event_ended'
    | 'auth_error'
    | 'network_error';
  message: string;
  order_id?: string;
  customer_name?: string;
  checked_in_at?: string;
  items?: ValidationItem[];
  total?: number;
}

export interface CheckInStats {
  totalSoldTickets: number;
  totalCheckedIn: number;
  totalOrders: number;
  checkedInOrders: number;
}

export interface ValidationLog {
  id: string;
  scanned_code: string;
  result: string;
  message: string;
  created_at: string;
  order_id?: string;
}

@Injectable({ providedIn: 'root' })
export class AccessControlService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);

  /**
   * Get all published/active events the current user is authorized to validate:
   * - Admin: all events
   * - Artist: only their own events (if they have an artist profile)
   * - Doorman: ONLY events where they have an accepted `event_staff` assignment
   * Never executes an unfiltered query for non-admins (prevents leaking public events).
   */
  async getEvents(): Promise<Event[]> {
    const roles = this.auth.roles();
    const isAdmin = this.auth.isAdmin();
    const isArtist = this.auth.isArtist();
    const isDoorman = roles.includes('doorman');
    const isDoormanOnly = isDoorman && !isAdmin && !isArtist;
    const userId = this.auth.user()?.id ?? null;

    if (isAdmin) {
      const { data, error } = await this.supabase
        .from('events')
        .select('*, venues(name), venue_configurations(name, capacity)')
        .order('event_date', { ascending: false });

      if (error) {
        reportError(error, { operation: 'accessControl.getEvents.admin', userId });
        return [];
      }
      return (data || []) as Event[];
    }

    if (!userId) {
      return [];
    }

    const eventsById = new Map<string, Event>();

    // 1. Artist's own events (strictly scoped to artist_id)
    if (isArtist) {
      const artistId = await this.auth.getCurrentArtistId();
      if (artistId) {
        const { data, error } = await this.supabase
          .from('events')
          .select('*, venues(name), venue_configurations(name, capacity)')
          .eq('artist_id', artistId)
          .order('event_date', { ascending: false });

        if (error) {
          reportError(error, {
            operation: 'accessControl.getEvents.artist',
            userId,
            artistId,
          });
        } else {
          for (const ev of (data || []) as Event[]) {
            eventsById.set(ev.id, ev);
          }
        }
      }
    }

    // 2. Doorman's invited/accepted events (strictly scoped to event_staff.status = 'accepted')
    if (isDoorman) {
      const invitedEventIds = await this.getAcceptedDoormanEventIds(userId, isDoormanOnly);
      const missingIds = invitedEventIds.filter((id) => !eventsById.has(id));

      if (missingIds.length > 0) {
        const { data, error } = await this.supabase
          .from('events')
          .select('*, venues(name), venue_configurations(name, capacity)')
          .in('id', missingIds)
          .order('event_date', { ascending: false });

        if (error) {
          reportError(error, {
            operation: 'accessControl.getEvents.doorman',
            userId,
          });
        } else {
          for (const ev of (data || []) as Event[]) {
            eventsById.set(ev.id, ev);
          }
        }
      }
    }

    return Array.from(eventsById.values()).sort(
      (a, b) => new Date(b.event_date ?? 0).getTime() - new Date(a.event_date ?? 0).getTime(),
    );
  }

  /**
   * Returns event IDs where the user holds an accepted doorman assignment.
   */
  private async getAcceptedDoormanEventIds(
    userId: string,
    useRpcFallback: boolean,
  ): Promise<string[]> {
    const { data: staffRows, error: staffErr } = await this.supabase
      .from('event_staff')
      .select('event_id')
      .eq('user_id', userId)
      .eq('status', 'accepted');

    if (staffErr) {
      reportError(staffErr, { operation: 'accessControl.getEvents.staffLookup', userId });
    }

    let eventIds = (staffRows || [])
      .map((r: { event_id?: string | null }) => r.event_id)
      .filter((id): id is string => Boolean(id));

    if (eventIds.length === 0 && useRpcFallback) {
      const doormanEventId = await this.getDoormanEventId();
      if (doormanEventId) {
        eventIds = [doormanEventId];
      }
    }

    return Array.from(new Set(eventIds));
  }

  /**
   * Verify whether the current user is allowed to validate tickets for a specific event.
   * Used by `doormanGuard` to fail fast on `/events/:id/access-control`.
   */
  async canAccessEvent(eventId: string): Promise<boolean> {
    if (!eventId) return false;
    if (this.auth.isAdmin()) return true;

    const userId = this.auth.user()?.id;
    if (!userId) return false;

    const roles = this.auth.roles();

    if (roles.includes('artist')) {
      const artistId = await this.auth.getCurrentArtistId();
      if (artistId) {
        const { data: ownEvent, error } = await this.supabase
          .from('events')
          .select('id')
          .eq('id', eventId)
          .eq('artist_id', artistId)
          .maybeSingle();

        if (error) {
          reportError(error, {
            operation: 'accessControl.canAccessEvent.artist',
            userId,
            eventId,
          });
        } else if (ownEvent?.id) {
          return true;
        }
      }
    }

    if (roles.includes('doorman')) {
      const { data: staffRow, error } = await this.supabase
        .from('event_staff')
        .select('event_id')
        .eq('event_id', eventId)
        .eq('user_id', userId)
        .eq('status', 'accepted')
        .maybeSingle();

      if (error) {
        reportError(error, {
          operation: 'accessControl.canAccessEvent.doorman',
          userId,
          eventId,
        });
        return false;
      }

      return Boolean(staffRow?.event_id);
    }

    return false;
  }

  /**
   * Fetch the event ID assigned to the current doorman.
   */
  async getDoormanEventId(): Promise<string | null> {
    const { data, error } = await this.supabase.rpc('get_doorman_event_id');
    if (error || !data) {
      // Fallback direct query on event_staff
      const userId = this.auth.user()?.id;
      if (!userId) return null;
      const { data: staffData, error: staffErr } = await this.supabase
        .from('event_staff')
        .select('event_id')
        .eq('user_id', userId)
        .eq('status', 'accepted')
        .limit(1)
        .maybeSingle();
      if (staffErr) {
        reportError(staffErr, { operation: 'accessControl.getDoormanEventId', userId });
      }
      return staffData?.event_id ?? null;
    }
    return data as string;
  }

  /**
   * Validate QR or auth code against the database.
   */
  async validateTicket(scannedCode: string, eventId: string): Promise<ValidationResponse> {
    const user = this.auth.user();
    if (!user) {
      return {
        success: false,
        result: 'auth_error',
        message: 'Sesión no autenticada para validar boletos. Inicia sesión nuevamente.',
      };
    }

    try {
      const { data, error } = await this.supabase.rpc('validate_ticket_qr', {
        p_scanned_code: scannedCode.trim(),
        p_event_id: eventId,
        p_staff_id: user.id,
      });

      if (error) {
        const classified = reportError(error, {
          operation: 'accessControl.validateTicket',
          eventId,
          userId: user.id,
        });
        return {
          success: false,
          result: classified.code === 'AUTH_ERROR' || classified.code === 'FORBIDDEN'
            ? 'auth_error'
            : 'network_error',
          message: toUserMessage(classified, 'Error al validar el código. Intenta de nuevo.'),
        };
      }

      return data as ValidationResponse;
    } catch (err) {
      const classified = reportError(err, {
        operation: 'accessControl.validateTicket',
        eventId,
        userId: user.id,
      });
      return {
        success: false,
        result: 'network_error',
        message: toUserMessage(classified, 'Error de conexión al validar el acceso.'),
      };
    }
  }

  /**
   * Fetch live statistics of checked-in tickets for an event.
   */
  async getStats(eventId: string): Promise<CheckInStats> {
    try {
      // Doorman-only accounts cannot SELECT directly from `orders` under RLS;
      // use the SECURITY DEFINER manifest RPC (migration 029) when available.
      if (this.auth.isDoormanOnly()) {
        const rpcStats = await this.getStatsViaManifestRpc(eventId);
        if (rpcStats) {
          return rpcStats;
        }
      }

      const { data: orders, error } = await this.supabase
        .from('orders')
        .select('id, status, checked_in_at, order_items(quantity)')
        .eq('event_id', eventId)
        .eq('status', 'confirmed');

      if (error || !orders) {
        const rpcStats = await this.getStatsViaManifestRpc(eventId);
        return (
          rpcStats ?? {
            totalSoldTickets: 0,
            totalCheckedIn: 0,
            totalOrders: 0,
            checkedInOrders: 0,
          }
        );
      }

      let totalSoldTickets = 0;
      let totalCheckedIn = 0;
      let checkedInOrders = 0;

      for (const o of orders) {
        const orderQty = (o.order_items || []).reduce(
          (sum: number, item: { quantity: number }) => sum + (item.quantity || 0),
          0
        );
        totalSoldTickets += orderQty;

        if (o.checked_in_at) {
          checkedInOrders++;
          totalCheckedIn += orderQty;
        }
      }

      return {
        totalSoldTickets,
        totalCheckedIn,
        totalOrders: orders.length,
        checkedInOrders,
      };
    } catch (err) {
      console.error('getStats error:', err);
      return { totalSoldTickets: 0, totalCheckedIn: 0, totalOrders: 0, checkedInOrders: 0 };
    }
  }

  private async getStatsViaManifestRpc(eventId: string): Promise<CheckInStats | null> {
    try {
      const { data, error } = await this.supabase.rpc(
        'get_event_offline_access_manifest',
        { p_event_id: eventId }
      );
      const manifest = data as {
        authorized?: boolean;
        orders?: Array<{
          checked_in_at?: string | null;
          items?: Array<{ quantity?: number }>;
        }>;
      } | null;

      if (error || !manifest?.authorized || !Array.isArray(manifest.orders)) {
        return null;
      }

      let totalSoldTickets = 0;
      let totalCheckedIn = 0;
      let checkedInOrders = 0;

      for (const o of manifest.orders) {
        const qty =
          Array.isArray(o.items) && o.items.length > 0
            ? o.items.reduce((sum, item) => sum + (item.quantity || 0), 0)
            : 1;
        totalSoldTickets += qty;
        if (o.checked_in_at) {
          checkedInOrders++;
          totalCheckedIn += qty;
        }
      }

      return {
        totalSoldTickets,
        totalCheckedIn,
        totalOrders: manifest.orders.length,
        checkedInOrders,
      };
    } catch {
      return null;
    }
  }

  /**
   * Fetch recent validation logs for an event.
   */
  async getRecentLogs(eventId: string): Promise<ValidationLog[]> {
    const { data, error } = await this.supabase
      .from('ticket_validations')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) {
      console.error('Error fetching logs:', error);
      return [];
    }
    return (data || []) as ValidationLog[];
  }
}
