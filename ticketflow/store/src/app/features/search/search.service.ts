import { Injectable, inject } from '@angular/core';
import { RequestCacheService, SupabaseService, reportWarn } from '@ticketflow/data-access';
import type { EventType } from '@ticketflow/models';
import type { StoreEventItem } from '../../shared/ui/event-card.component';

/** Strip characters that have syntactic meaning in PostgREST `.or()` filter lists (Rule 2). */
function sanitizePostgrestFilterTerm(raw: string): string {
  return raw.replace(/[,()*\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface SearchFilterParams {
  query?: string;
  eventTypeId?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: 'date_asc' | 'date_desc' | 'name_asc';
  page?: number;
  pageSize?: number;
}

export interface SearchResult {
  events: StoreEventItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly cache = inject(RequestCacheService);

  /**
   * Search published events with filters and pagination.
   */
  async searchEvents(params: SearchFilterParams): Promise<SearchResult> {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.max(1, params.pageSize || 12);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = this.supabase
      .from('events')
      .select('*, artists(id, name, photo_url, description, gallery_urls), venues(id, name, latitude, longitude, map_url, verified), venue_configurations(id, name, capacity), event_types(*), ticket_types(*)', { count: 'exact' })
      .eq('status', 'published');

    if (params.query && params.query.trim()) {
      const q = sanitizePostgrestFilterTerm(params.query);
      if (q) {
        // Find matching artists to allow searching by artist name as well as event name
        try {
          const { data: matchingArtists, error: artistErr } = await this.supabase
            .from('artists')
            .select('id')
            .ilike('name', `%${q}%`);

          if (artistErr) {
            reportWarn('Artist search lookup failed; falling back to event fields', {
              operation: 'search.searchEvents.artists',
              queryLength: q.length,
            }, artistErr);
          }

          if (matchingArtists && matchingArtists.length > 0) {
            const artistConditions = matchingArtists.map((a) => `artist_id.eq.${a.id}`).join(',');
            query = query.or(`name.ilike.%${q}%,address.ilike.%${q}%,description.ilike.%${q}%,${artistConditions}`);
          } else {
            query = query.or(`name.ilike.%${q}%,address.ilike.%${q}%,description.ilike.%${q}%`);
          }
        } catch (err) {
          reportWarn('Artist search threw exception; falling back to event fields', {
            operation: 'search.searchEvents.artists',
            queryLength: q.length,
          }, err);
          query = query.or(`name.ilike.%${q}%,address.ilike.%${q}%`);
        }
      }
    }

    if (params.eventTypeId) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          params.eventTypeId
        );
      if (isUuid) {
        query = query.eq('event_type_id', params.eventTypeId);
      } else {
        try {
          const { data: matchedType, error: typeErr } = await this.supabase
            .from('event_types')
            .select('id')
            .ilike('name', `%${params.eventTypeId}%`)
            .limit(1)
            .maybeSingle();

          if (typeErr) {
            reportWarn('Event type lookup failed; falling back to name filter', {
              operation: 'search.searchEvents.eventType',
              eventTypeId: params.eventTypeId,
            }, typeErr);
          }

          if (matchedType?.id) {
            query = query.eq('event_type_id', matchedType.id);
          } else {
            query = query.ilike('name', `%${params.eventTypeId}%`);
          }
        } catch (err) {
          reportWarn('Event type lookup threw exception; falling back to name filter', {
            operation: 'search.searchEvents.eventType',
            eventTypeId: params.eventTypeId,
          }, err);
          query = query.ilike('name', `%${params.eventTypeId}%`);
        }
      }
    }

    if (params.dateFrom) {
      query = query.gte('event_date', params.dateFrom);
    } else if (!params.query) {
      // Default: future events from start of today if not searching specifically
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      query = query.gte('event_date', startOfToday.toISOString());
    }

    if (params.dateTo) {
      query = query.lte('event_date', params.dateTo);
    }

    if (params.sort === 'date_desc') {
      query = query.order('event_date', { ascending: false });
    } else if (params.sort === 'name_asc') {
      query = query.order('name', { ascending: true });
    } else {
      query = query.order('event_date', { ascending: true });
    }

    const { data, count, error } = await query.range(from, to);

    if (error) {
      console.error('Error searching events:', error);
      throw error;
    }

    const now = Date.now();
    let events = (data || []) as StoreEventItem[];
    if (!params.dateTo && !params.dateFrom) {
      events = events.filter((ev) => {
        if (!ev.event_date) return false;
        const eventTime = new Date(ev.event_date).getTime();
        const durationMs = (ev.duration_minutes || 120) * 60 * 1000;
        return eventTime + durationMs >= now;
      });
    }

    const total = count || 0;
    const totalPages = Math.ceil(total / pageSize);

    return {
      events,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  /**
   * Fetch all event types for the filter panel (cached 10 min + deduplicated).
   */
  async getEventTypes(): Promise<EventType[]> {
    return this.cache.getOrFetch(
      'catalog:event_types',
      async () => {
        const { data, error } = await this.supabase
          .from('event_types')
          .select('*')
          .order('name', { ascending: true });

        if (error) {
          console.error('Error fetching event types for search:', error);
          throw error;
        }

        return (data || []) as EventType[];
      },
      10 * 60_000,
    );
  }
}
