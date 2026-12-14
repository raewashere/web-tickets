import { Injectable, inject } from '@angular/core';
import { SupabaseService, optimizeImageToWebp } from '@ticketflow/data-access';
import type {
  Event,
  EventLineupItem,
  EventType,
  EventStatus,
  EventWithRelations,
  LineupRole,
  TicketType,
  Coupon,
} from '@ticketflow/models';
import { STORAGE_BUCKETS } from '@ticketflow/models';

export interface UpsertEventDto {
  artist_id: string;
  name: string;
  flyer_url?: string | null;
  description?: string | null;
  event_type_id: string;
  venue_id: string;
  venue_configuration_id: string;
  event_date: string;
  doors_open?: string | null;
  duration_minutes?: number | null;
  shared?: boolean;
  status?: EventStatus;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  series_id?: string | null;
  series_title?: string | null;
}

export interface EventLineupInput {
  artist_id?: string | null;
  artist_name: string;
  role: LineupRole;
  stage_name?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  sort_order?: number;
}

export interface EventDetailWithAll extends EventWithRelations {
  ticket_types?: TicketType[];
  coupons?: Coupon[];
  event_lineup?: EventLineupItem[];
}

@Injectable({ providedIn: 'root' })
export class EventsService {
  private readonly supabase = inject(SupabaseService).client;

  /**
   * Fetch all events for a given artist (or all if admin), with relations.
   */
  async getMyEvents(artistId?: string, statusFilter?: string): Promise<EventWithRelations[]> {
    let query = this.supabase
      .from('events')
      .select('*, artists(id, name, photo_url), event_types(*), venues(id, name, latitude, longitude, map_url, verified, address), venue_configurations(id, name, capacity)')
      .order('event_date', { ascending: false });

    if (artistId) {
      query = query.eq('artist_id', artistId);
    }

    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching events:', error);
      throw error;
    }

    return (data || []) as EventWithRelations[];
  }

  /**
   * Fetch a single event by ID with all relations, ticket types, coupons, and lineup.
   */
  async getEvent(id: string): Promise<EventDetailWithAll | null> {
    const { data, error } = await this.supabase
      .from('events')
      .select('*, artists(id, name, photo_url), event_types(*), venues(id, name, latitude, longitude, map_url, verified, address), venue_configurations(id, name, capacity), ticket_types(*), coupons(*), event_lineup(*)')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error(`Error fetching event ${id}:`, error);
      throw error;
    }

    if (!data) return null;

    const eventData = data as EventDetailWithAll;
    if (eventData.event_lineup && Array.isArray(eventData.event_lineup)) {
      eventData.event_lineup = [...eventData.event_lineup].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );
    }

    return eventData;
  }

  /**
   * Fetch all available event types from catalog.
   */
  async getEventTypes(): Promise<EventType[]> {
    const { data, error } = await this.supabase
      .from('event_types')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching event types:', error);
      throw error;
    }

    return (data || []) as EventType[];
  }

  /**
   * Create a new event.
   */
  async createEvent(
    dto: UpsertEventDto,
    flyerFile?: File,
    userId?: string
  ): Promise<Event> {
    let flyerUrl = dto.flyer_url;

    if (flyerFile) {
      flyerUrl = await this.uploadFlyer(flyerFile, dto.artist_id);
    }

    const { data, error } = await this.supabase
      .from('events')
      .insert({
        artist_id: dto.artist_id,
        name: dto.name.trim(),
        flyer_url: flyerUrl || null,
        description: dto.description?.trim() || null,
        event_type_id: dto.event_type_id,
        venue_id: dto.venue_id,
        venue_configuration_id: dto.venue_configuration_id,
        address: dto.address?.trim() || null,
        latitude: dto.latitude ?? null,
        longitude: dto.longitude ?? null,
        event_date: dto.event_date,
        doors_open: dto.doors_open || null,
        duration_minutes: dto.duration_minutes ?? null,
        shared: dto.shared || false,
        status: dto.status || 'draft',
        series_id: dto.series_id ?? null,
        series_title: dto.series_title?.trim() || null,
        created_by: userId || null,
        updated_by: userId || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating event:', error);
      throw error;
    }

    return data as Event;
  }

  /**
   * Update an existing event.
   */
  async updateEvent(
    id: string,
    dto: Partial<UpsertEventDto>,
    flyerFile?: File,
    userId?: string
  ): Promise<Event> {
    let flyerUrl = dto.flyer_url;

    if (flyerFile && dto.artist_id) {
      flyerUrl = await this.uploadFlyer(flyerFile, dto.artist_id);
    }

    const updatePayload: Record<string, unknown> = {
      updated_by: userId || null,
    };

    if (dto.name !== undefined) updatePayload['name'] = dto.name.trim();
    if (dto.description !== undefined) updatePayload['description'] = dto.description?.trim() || null;
    if (flyerUrl !== undefined) updatePayload['flyer_url'] = flyerUrl;
    if (dto.event_type_id !== undefined) updatePayload['event_type_id'] = dto.event_type_id;
    if (dto.venue_id !== undefined) updatePayload['venue_id'] = dto.venue_id;
    if (dto.venue_configuration_id !== undefined) updatePayload['venue_configuration_id'] = dto.venue_configuration_id;
    if (dto.event_date !== undefined) updatePayload['event_date'] = dto.event_date;
    if (dto.doors_open !== undefined) updatePayload['doors_open'] = dto.doors_open || null;
    if (dto.duration_minutes !== undefined) updatePayload['duration_minutes'] = dto.duration_minutes;
    if (dto.shared !== undefined) updatePayload['shared'] = dto.shared;
    if (dto.status !== undefined) updatePayload['status'] = dto.status;
    if (dto.address !== undefined) updatePayload['address'] = dto.address?.trim() || null;
    if (dto.latitude !== undefined) updatePayload['latitude'] = dto.latitude;
    if (dto.longitude !== undefined) updatePayload['longitude'] = dto.longitude;
    if (dto.series_id !== undefined) updatePayload['series_id'] = dto.series_id;
    if (dto.series_title !== undefined) updatePayload['series_title'] = dto.series_title?.trim() || null;

    const { data, error } = await this.supabase
      .from('events')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error(`Error updating event ${id}:`, error);
      throw error;
    }

    return data as Event;
  }

  /**
   * Publish an event.
   */
  async publishEvent(id: string, userId?: string): Promise<Event> {
    const { data, error } = await this.supabase
      .from('events')
      .update({
        status: 'published',
        updated_by: userId || null,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error(`Error publishing event ${id}:`, error);
      throw error;
    }

    return data as Event;
  }

  /**
   * Cancel an event.
   */
  async cancelEvent(id: string, userId?: string): Promise<Event> {
    const { data, error } = await this.supabase
      .from('events')
      .update({
        status: 'cancelled',
        updated_by: userId || null,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error(`Error cancelling event ${id}:`, error);
      throw error;
    }

    return data as Event;
  }

  /**
   * Delete a draft event.
   * Validates: no confirmed orders exist and event is in draft/cancelled state.
   */
  async deleteEvent(id: string): Promise<void> {
    // Check for confirmed orders
    const { count, error: countError } = await this.supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', id)
      .eq('status', 'confirmed');

    if (countError) {
      console.error(`Error checking orders for event ${id}:`, countError);
      throw countError;
    }

    if (count && count > 0) {
      throw new Error(
        `No se puede eliminar el evento: tiene ${count} orden(es) confirmada(s). Cancela el evento en su lugar.`
      );
    }

    // Only allow deleting draft or cancelled events
    const { data: eventData, error: fetchError } = await this.supabase
      .from('events')
      .select('status')
      .eq('id', id)
      .single();

    if (fetchError || !eventData) {
      throw fetchError || new Error('Evento no encontrado.');
    }

    if (!['draft', 'cancelled'].includes(eventData.status)) {
      throw new Error(
        `Solo se pueden eliminar eventos en borrador o cancelados. Estado actual: "${eventData.status}".`
      );
    }

    const { error } = await this.supabase
      .from('events')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(`Error deleting event ${id}:`, error);
      throw error;
    }
  }

  private static readonly ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
  private static readonly IMAGE_CONTENT_TYPES: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };

  private getValidatedImageExtension(file: File): string {
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? (parts.pop() || '').trim().toLowerCase() : '';
    if (!EventsService.ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      throw new Error(
        'Formato de imagen no permitido. Solo se aceptan archivos JPG, JPEG, PNG o WEBP.'
      );
    }
    return ext;
  }

  /**
   * Upload flyer image to Supabase Storage bucket `event-flyers` (converted to WebP client-side).
   */
  async uploadFlyer(rawFile: File, artistId: string): Promise<string> {
    this.getValidatedImageExtension(rawFile);
    const file = await optimizeImageToWebp(rawFile, { maxWidth: 1600, quality: 0.82 });
    const ext = this.getValidatedImageExtension(file);
    const filePath = `${artistId}/${Date.now()}.${ext}`;

    const { data, error } = await this.supabase.storage
      .from(STORAGE_BUCKETS.EVENT_FLYERS)
      .upload(filePath, file, {
        upsert: true,
        cacheControl: '31536000',
        contentType: EventsService.IMAGE_CONTENT_TYPES[ext],
      });

    if (error) {
      console.error('Error uploading flyer:', error);
      throw error;
    }

    const { data: urlData } = this.supabase.storage
      .from(STORAGE_BUCKETS.EVENT_FLYERS)
      .getPublicUrl(data.path);

    return urlData.publicUrl;
  }

  /**
   * Replace/save the multi-artist lineup for a given event.
   */
  async syncEventLineup(
    eventId: string,
    items: EventLineupInput[]
  ): Promise<EventLineupItem[]> {
    const { error: deleteError } = await this.supabase
      .from('event_lineup')
      .delete()
      .eq('event_id', eventId);

    if (deleteError) {
      console.error(`Error clearing lineup for event ${eventId}:`, deleteError);
      throw deleteError;
    }

    const validRows = items
      .filter((item) => item.artist_name && item.artist_name.trim().length > 0)
      .map((item, idx) => ({
        event_id: eventId,
        artist_id: item.artist_id || null,
        artist_name: item.artist_name.trim(),
        role: item.role || 'support',
        stage_name: item.stage_name?.trim() || null,
        starts_at: item.starts_at?.trim() || null,
        ends_at: item.ends_at?.trim() || null,
        sort_order: item.sort_order ?? idx,
      }));

    if (validRows.length === 0) {
      return [];
    }

    const { data, error: insertError } = await this.supabase
      .from('event_lineup')
      .insert(validRows)
      .select();

    if (insertError) {
      console.error(`Error saving lineup for event ${eventId}:`, insertError);
      throw insertError;
    }

    return (data || []) as EventLineupItem[];
  }

  /**
   * Assign a series_id to the base event and clone the event + ticket_types + event_lineup
   * for each additional date in the recurring series.
   */
  async createRecurringEvents(
    baseEventId: string,
    extraDatesIso: string[],
    seriesTitle: string,
    userId?: string
  ): Promise<Event[]> {
    const validDates = Array.from(
      new Set(
        extraDatesIso
          .map((d) => d?.trim())
          .filter((d): d is string => Boolean(d) && !isNaN(new Date(d).getTime()))
      )
    );

    if (validDates.length === 0) {
      return [];
    }

    const baseEvent = await this.getEvent(baseEventId);
    if (!baseEvent) {
      throw new Error('No se encontró el evento base para crear la serie.');
    }

    const seriesId = baseEvent.series_id || crypto.randomUUID();
    const cleanSeriesTitle = seriesTitle?.trim() || baseEvent.series_title || baseEvent.name;

    // Assign series_id and series_title to the base event
    const { error: baseUpdateError } = await this.supabase
      .from('events')
      .update({
        series_id: seriesId,
        series_title: cleanSeriesTitle,
        updated_by: userId || null,
      })
      .eq('id', baseEventId);

    if (baseUpdateError) {
      console.error(`Error assigning series_id to base event ${baseEventId}:`, baseUpdateError);
      throw baseUpdateError;
    }

    // Preserve offset between doors_open and event_date when cloning
    let doorsOffsetMs: number | null = null;
    if (baseEvent.event_date && baseEvent.doors_open) {
      const baseStart = new Date(baseEvent.event_date).getTime();
      const baseDoors = new Date(baseEvent.doors_open).getTime();
      if (!isNaN(baseStart) && !isNaN(baseDoors)) {
        doorsOffsetMs = baseDoors - baseStart;
      }
    }

    const createdEvents: Event[] = [];
    const baseTicketTypes = baseEvent.ticket_types || [];
    const baseLineup = baseEvent.event_lineup || [];

    for (const dateIso of validDates) {
      const targetStartMs = new Date(dateIso).getTime();
      const clonedDoorsOpen =
        doorsOffsetMs !== null
          ? new Date(targetStartMs + doorsOffsetMs).toISOString()
          : null;

      const { data: clonedEvent, error: cloneError } = await this.supabase
        .from('events')
        .insert({
          artist_id: baseEvent.artist_id,
          name: baseEvent.name,
          flyer_url: baseEvent.flyer_url,
          description: baseEvent.description,
          event_type_id: baseEvent.event_type_id,
          venue_id: baseEvent.venue_id,
          venue_configuration_id: baseEvent.venue_configuration_id,
          address: baseEvent.address,
          latitude: baseEvent.latitude,
          longitude: baseEvent.longitude,
          event_date: dateIso,
          doors_open: clonedDoorsOpen,
          duration_minutes: baseEvent.duration_minutes,
          shared: baseEvent.shared,
          status: baseEvent.status,
          series_id: seriesId,
          series_title: cleanSeriesTitle,
          created_by: userId || null,
          updated_by: userId || null,
        })
        .select()
        .single();

      if (cloneError || !clonedEvent) {
        console.error(`Error cloning event for date ${dateIso}:`, cloneError);
        throw cloneError || new Error(`No se pudo clonar el evento para la fecha ${dateIso}.`);
      }

      if (baseTicketTypes.length > 0) {
        const ticketPayloads = baseTicketTypes.map((tt) => ({
          event_id: clonedEvent.id,
          sku: tt.sku,
          name: tt.name,
          description: tt.description,
          price: tt.price,
          stock: tt.stock,
          reserved: 0,
          sold: 0,
          is_active: tt.is_active,
          created_by: userId || null,
          updated_by: userId || null,
        }));

        const { error: ttError } = await this.supabase
          .from('ticket_types')
          .insert(ticketPayloads);

        if (ttError) {
          console.error(`Error cloning ticket_types for event ${clonedEvent.id}:`, ttError);
          throw ttError;
        }
      }

      if (baseLineup.length > 0) {
        const lineupPayloads = baseLineup.map((item, idx) => ({
          event_id: clonedEvent.id,
          artist_id: item.artist_id || null,
          artist_name: item.artist_name,
          role: item.role,
          stage_name: item.stage_name || null,
          starts_at: item.starts_at || null,
          ends_at: item.ends_at || null,
          sort_order: item.sort_order ?? idx,
        }));

        const { error: lineupError } = await this.supabase
          .from('event_lineup')
          .insert(lineupPayloads);

        if (lineupError) {
          console.error(`Error cloning event_lineup for event ${clonedEvent.id}:`, lineupError);
          throw lineupError;
        }
      }

      createdEvents.push(clonedEvent as Event);
    }

    return createdEvents;
  }
}
