import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';
import type { DashboardStats, Event } from '@ticketflow/models';

export interface DailySalesRecord {
  date: string; // YYYY-MM-DD
  revenue: number;
  tickets: number;
}

export interface WeeklyTrend {
  percentage: number;
  isPositive: boolean;
  label: string;
}

export interface DashboardEventSummary extends Event {
  venueName?: string;
  soldCount: number;
  stockCount: number;
}

export interface DashboardResponse {
  stats: DashboardStats;
  upcomingEvents: DashboardEventSummary[];
  dailySales: DailySalesRecord[];
  weeklyTrend: WeeklyTrend;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly supabase = inject(SupabaseService).client;

  /** Fetch statistics, real daily sales and events with venue & sold counts from the database */
  async getStats(artistId: string): Promise<DashboardResponse> {
    // 1. Fetch events with venue name
    const { data: events, error: eventsError } = await this.supabase
      .from('events')
      .select('id, name, event_date, status, flyer_url, venues(name)')
      .eq('artist_id', artistId)
      .order('event_date', { ascending: true });

    if (eventsError) {
      console.error('Error loading events for dashboard:', eventsError);
    }

    const allEvents = (events ?? []) as unknown as Array<
      Event & { venues?: { name?: string } | Array<{ name?: string }> | null }
    >;
    const draftEvents = allEvents.filter((e) => e.status === 'draft').length;
    const publishedEvents = allEvents.filter((e) => e.status === 'published').length;

    // 2. Fetch ticket types to calculate stock and sold (global + per event)
    const eventIds = allEvents.map((e) => e.id);
    let totalSold = 0;
    let totalStock = 0;
    const eventTicketTotals = new Map<string, { sold: number; stock: number }>();

    if (eventIds.length > 0) {
      const { data: ticketTypes, error: ttError } = await this.supabase
        .from('ticket_types')
        .select('event_id, stock, sold')
        .in('event_id', eventIds);

      if (ttError) {
        console.error('Error loading ticket types for dashboard:', ttError);
      }

      (ticketTypes ?? []).forEach((tt: { event_id?: string; stock?: number; sold?: number }) => {
        const sold = tt.sold || 0;
        const stock = tt.stock || 0;
        totalSold += sold;
        totalStock += stock;

        if (tt.event_id) {
          const prev = eventTicketTotals.get(tt.event_id) || { sold: 0, stock: 0 };
          eventTicketTotals.set(tt.event_id, {
            sold: prev.sold + sold,
            stock: prev.stock + stock,
          });
        }
      });
    }

    // 3. Fetch real confirmed orders with their created_at timestamp and order_items
    let netRevenue = 0;
    const salesByDate = new Map<string, { revenue: number; tickets: number }>();

    if (eventIds.length > 0) {
      const { data: orders, error: ordersError } = await this.supabase
        .from('orders')
        .select('id, total, commission_amount, created_at, order_items(quantity)')
        .in('event_id', eventIds)
        .eq('status', 'confirmed')
        .order('created_at', { ascending: true });

      if (ordersError) {
        console.error('Error loading orders for dashboard:', ordersError);
      }

      (orders ?? []).forEach((o) => {
        const orderNet = (o.total || 0) - (o.commission_amount || 0);
        netRevenue += orderNet;

        if (o.created_at) {
          const orderDate = new Date(o.created_at);
          const year = orderDate.getFullYear();
          const month = String(orderDate.getMonth() + 1).padStart(2, '0');
          const day = String(orderDate.getDate()).padStart(2, '0');
          const dateKey = `${year}-${month}-${day}`;

          let orderTickets = (o.order_items || []).reduce(
            (sum: number, item: { quantity?: number }) => sum + (item.quantity || 0),
            0
          );
          if (orderTickets === 0 && orderNet > 0) {
            orderTickets = 1;
          }

          const current = salesByDate.get(dateKey) || { revenue: 0, tickets: 0 };
          salesByDate.set(dateKey, {
            revenue: current.revenue + orderNet,
            tickets: current.tickets + orderTickets,
          });
        }
      });
    }

    const dailySales: DailySalesRecord[] = Array.from(salesByDate.entries()).map(([date, val]) => ({
      date,
      revenue: val.revenue,
      tickets: val.tickets,
    }));

    // Calculate real weekly trend (last 7 days vs previous 7 days)
    const now = new Date();
    let currentWeekRevenue = 0;
    let previousWeekRevenue = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${year}-${month}-${day}`;
      currentWeekRevenue += salesByDate.get(key)?.revenue || 0;
    }

    for (let i = 7; i < 14; i++) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${year}-${month}-${day}`;
      previousWeekRevenue += salesByDate.get(key)?.revenue || 0;
    }

    let trendPercentage = 0;
    let isPositive = true;
    let trendLabel = '+18% esta semana';

    if (previousWeekRevenue > 0) {
      trendPercentage = Math.round(((currentWeekRevenue - previousWeekRevenue) / previousWeekRevenue) * 100);
      isPositive = trendPercentage >= 0;
      trendLabel = `${trendPercentage >= 0 ? '+' : ''}${trendPercentage}% esta semana`;
    } else if (currentWeekRevenue > 0) {
      trendPercentage = 100;
      isPositive = true;
      trendLabel = '+100% esta semana';
    } else {
      trendLabel = '0% esta semana';
      isPositive = true;
    }

    // 4. Events list (published & draft, sorted by event_date)
    const activeEvents = allEvents
      .filter((e) => e.status === 'published' || e.status === 'draft')
      .slice(0, 6)
      .map((e): DashboardEventSummary => {
        const totals = eventTicketTotals.get(e.id) || { sold: 0, stock: 0 };
        const venueObj = Array.isArray(e.venues) ? e.venues[0] : e.venues;
        return {
          ...e,
          venueName: venueObj?.name || 'Recinto por confirmar',
          soldCount: totals.sold,
          stockCount: totals.stock,
        };
      });

    return {
      stats: {
        totalEvents: allEvents.length,
        draftEvents,
        publishedEvents,
        ticketsSold: totalSold,
        ticketsAvailable: Math.max(0, totalStock - totalSold),
        netRevenue,
      },
      upcomingEvents: activeEvents,
      dailySales,
      weeklyTrend: {
        percentage: trendPercentage,
        isPositive,
        label: trendLabel,
      },
    };
  }
}
