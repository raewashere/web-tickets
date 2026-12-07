import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';
import type {
  EventLineupItem,
  EventWithRelations,
  TicketTypeWithAvailability,
  ReserveTicketsResult,
} from '@ticketflow/models';

export interface EventDetailPublic extends EventWithRelations {
  ticket_types: TicketTypeWithAvailability[];
}

export interface CartTicketItem {
  ticketType: TicketTypeWithAvailability;
  quantity: number;
}

@Injectable({ providedIn: 'root' })
export class EventDetailService {
  private readonly supabase = inject(SupabaseService).client;

  /**
   * Fetch a single published event by ID with all details and active ticket types.
   */
  async getEvent(id: string): Promise<EventDetailPublic | null> {
    const { data, error } = await this.supabase
      .from('events')
      .select('*, artists(id, name, photo_url, description, gallery_urls, meta_pixel_id), venues(id, name, address, latitude, longitude, map_url, verified), venue_configurations(id, name, capacity), event_types(*), ticket_types(*), event_lineup(*)')
      .eq('id', id)
      .eq('status', 'published')
      .maybeSingle();

    if (error) {
      console.error(`Error fetching event detail for ${id}:`, error);
      throw error;
    }

    if (!data) return null;

    // Filter active tickets and calculate available
    const activeTickets = ((data.ticket_types || []) as TicketTypeWithAvailability[])
      .filter((t) => t.is_active)
      .map((t) => ({
        ...t,
        available: Math.max(0, (t.stock || 0) - (t.sold || 0) - (t.reserved || 0)),
      }))
      .sort((a, b) => Number(a.price) - Number(b.price));

    const sortedLineup = ((data.event_lineup || []) as EventLineupItem[])
      .slice()
      .sort((a, b) => {
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
        if (a.starts_at && b.starts_at) return a.starts_at.localeCompare(b.starts_at);
        if (a.starts_at) return -1;
        if (b.starts_at) return 1;
        return 0;
      });

    return {
      ...data,
      ticket_types: activeTickets,
      event_lineup: sortedLineup,
    } as EventDetailPublic;
  }

  /**
   * Reserve / Lock tickets using Supabase DB RPC `reserve_tickets`.
   */
  async reserveTickets(
    ticketTypeId: string,
    quantity: number,
    sessionId: string
  ): Promise<ReserveTicketsResult> {
    const { data, error } = await this.supabase.rpc('reserve_tickets', {
      p_ticket_type_id: ticketTypeId,
      p_quantity: quantity,
      p_session_id: sessionId,
    });

    if (error) {
      console.error('Error reserving tickets:', error);
      return { success: false, error: error.message };
    }

    return (data || { success: false }) as ReserveTicketsResult;
  }

  /**
   * Generate or retrieve a persistent session identifier for ticket locks.
   */
  getOrCreateSessionId(): string {
    const KEY = 'tf_session_id';
    let sid = localStorage.getItem(KEY);
    if (!sid) {
      sid = `sess_${this.generateSecureSessionToken()}`;
      localStorage.setItem(KEY, sid);
    }
    return sid;
  }

  private generateSecureSessionToken(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  }
}
