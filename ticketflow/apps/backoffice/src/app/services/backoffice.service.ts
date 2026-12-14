import { Injectable, inject } from '@angular/core';
import {
  API_VERSION,
  PaginatedResult,
  PaginationParams,
  SupabaseService,
  buildPaginatedResult,
  normalizePagination,
} from '@ticketflow/data-access';
import type {
  PlatformGlobalMetrics,
  SuperAdminUserItem,
  AdminVenueModerationItem,
  AdminArtistFinancialItem,
  RefundRequestWithRelations,
  RoleType,
} from '@ticketflow/models';

export interface BackofficeEventItem {
  id: string;
  name: string;
  artist_name: string;
  venue_name: string;
  event_date: string;
  status: string;
  flyer_url?: string;
  tickets_sold: number;
  total_gross: number;
}

export type SecurityAuditSeverity = 'info' | 'warn' | 'high' | 'critical';

export interface SecurityAuditLog {
  id: string;
  created_at: string;
  severity: SecurityAuditSeverity;
  event_type: string;
  actor_user_id: string | null;
  actor_ip: string | null;
  target_table: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
}

export interface SecurityAuditFilter {
  severity?: SecurityAuditSeverity | 'all';
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  page?: number;
  pageSize?: number;
}

export interface SecurityAnomalyCheckResult {
  checked_at: string;
  window_minutes: number;
  alerts_created: number;
  alerts: Array<{
    log_id: string;
    event_type: string;
    target_id: string;
    count?: number;
    locked_pct?: number;
  }>;
}

@Injectable({ providedIn: 'root' })
export class BackofficeService {
  private readonly supabase = inject(SupabaseService).client;

  /** Fetch global platform business KPIs */
  async getGlobalMetrics(): Promise<PlatformGlobalMetrics> {
    const { data, error } = await this.supabase.rpc('get_global_platform_metrics');

    if (error) {
      console.error('Error fetching global platform metrics:', error);
      throw error;
    }

    return (data || {
      total_gmv: 0,
      total_platform_commission: 0,
      total_orders_count: 0,
      total_tickets_sold: 0,
      total_events_count: 0,
      active_events_count: 0,
      total_venues_count: 0,
      verified_venues_count: 0,
      total_artists_count: 0,
      total_users_count: 0,
    }) as PlatformGlobalMetrics;
  }

  /** Fetch all registered users with their roles */
  async getAllUsers(): Promise<SuperAdminUserItem[]> {
    const { data, error } = await this.supabase.rpc('get_all_users_with_roles');

    if (error) {
      console.error('Error fetching users with roles:', error);
      throw error;
    }

    return (data || []) as SuperAdminUserItem[];
  }

  /** Assign or revoke a specific role for a target user */
  async setUserRole(
    targetUserId: string,
    role: RoleType,
    shouldHave: boolean
  ): Promise<void> {
    const { error } = await this.supabase.rpc('admin_set_user_role', {
      p_target_user_id: targetUserId,
      p_role: role,
      p_should_have: shouldHave,
    });

    if (error) {
      console.error(`Error updating role ${role} for user ${targetUserId}:`, error);
      throw error;
    }
  }

  /** Fetch all venues across all artists with aggregate stats for moderation */
  async getVenuesForModeration(): Promise<AdminVenueModerationItem[]> {
    const { data, error } = await this.supabase.rpc('get_all_venues_for_moderation');

    if (error) {
      console.error('Error fetching venues for moderation:', error);
      throw error;
    }

    return (data || []) as AdminVenueModerationItem[];
  }

  /** Toggle venue verified status */
  async toggleVenueVerification(
    venueId: string,
    verified: boolean
  ): Promise<void> {
    const { error } = await this.supabase.rpc('admin_toggle_venue_verification', {
      p_venue_id: venueId,
      p_verified: verified,
    });

    if (error) {
      console.error(`Error updating venue verification for ${venueId}:`, error);
      throw error;
    }
  }

  /** Fetch financial breakdown of all artists */
  async getAllArtistsFinancialOverview(): Promise<AdminArtistFinancialItem[]> {
    const { data, error } = await this.supabase.rpc('get_all_artists_financial_overview');

    if (error) {
      console.error('Error fetching artists financial overview:', error);
      throw error;
    }

    return (data || []) as AdminArtistFinancialItem[];
  }

  /** Create Payout Record */
  async createPayoutRecord(payload: {
    artist_id: string;
    event_id?: string | null;
    amount: number;
    method: string;
    reference?: string | null;
    notes?: string | null;
    receipt_url?: string | null;
  }): Promise<void> {
    const { data, error } = await this.supabase.rpc('create_payout_record', {
      p_artist_id: payload.artist_id,
      p_event_id: payload.event_id || null,
      p_amount: payload.amount,
      p_method: payload.method,
      p_reference: payload.reference || null,
      p_notes: payload.notes || null,
      p_receipt_url: payload.receipt_url || null,
    });

    if (error) {
      console.error('Error creating payout record:', error);
      throw error;
    }

    if (data && data.success === false) {
      throw new Error(data.error || 'Error al procesar el pago');
    }
  }

  /** Fetch paginated global list of events for Backoffice (uses SQL aggregation RPC when deployed) */
  async getAllEventsPaginated(
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<BackofficeEventItem>> {
    const { page, pageSize, from, to } = normalizePagination(pagination, 50, 200);

    // Prefer SQL-aggregated RPC (Migration 033) to avoid pulling every order row to the client
    const { data: rpcData, error: rpcError } = await this.supabase.rpc(
      'get_backoffice_events_summary',
      { p_page: page, p_page_size: pageSize },
    );

    if (!rpcError && rpcData && Array.isArray((rpcData as { items?: unknown }).items)) {
      const payload = rpcData as { items: BackofficeEventItem[]; total?: number };
      return buildPaginatedResult(
        payload.items,
        payload.total ?? payload.items.length,
        page,
        pageSize,
      );
    }

    // Fallback when migration 033 has not been applied yet
    const { data, count, error } = await this.supabase
      .from('events')
      .select(`
        id,
        name,
        event_date,
        status,
        flyer_url,
        artists ( name ),
        venues ( name ),
        orders ( total, status ),
        ticket_types ( sold )
      `, { count: 'exact' })
      .order('event_date', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Error fetching backoffice events:', error);
      throw error;
    }

    const items = (data || []).map((e: any) => {
      const confirmedOrders = (e.orders || []).filter((o: any) => o.status === 'confirmed');
      const total_gross = confirmedOrders.reduce((sum: number, o: any) => sum + (o.total || 0), 0);
      const tickets_sold = (e.ticket_types || []).reduce((sum: number, t: any) => sum + (t.sold || 0), 0);

      return {
        id: e.id,
        name: e.name,
        artist_name: e.artists?.name || 'Sin Artista',
        venue_name: e.venues?.name || 'Sin Recinto',
        event_date: e.event_date,
        status: e.status,
        flyer_url: e.flyer_url,
        tickets_sold,
        total_gross,
      };
    });

    return buildPaginatedResult(items, count ?? items.length, page, pageSize);
  }

  /** Fetch global list of events for Backoffice (bounded default page for backwards compatibility) */
  async getAllEvents(pagination: PaginationParams = { page: 1, pageSize: 200 }): Promise<BackofficeEventItem[]> {
    const result = await this.getAllEventsPaginated(pagination);
    return result.items;
  }

  /** Fetch all refund requests platform-wide */
  async getAllRefundRequests(): Promise<RefundRequestWithRelations[]> {
    const { data, error } = await this.supabase.rpc('get_all_refund_requests');

    if (error) {
      console.error('Error fetching global refund requests:', error);
      throw error;
    }

    return (data || []) as RefundRequestWithRelations[];
  }

  /** Process refund request (Approve / Reject) with PayPal Refund API integration */
  async processRefundRequest(
    refundRequestId: string,
    status: 'approved' | 'rejected',
    notes?: string
  ): Promise<void> {
    const { data, error } = await this.supabase.functions.invoke('process-refund', {
      headers: {
        'X-API-Version': API_VERSION,
      },
      body: {
        requestId: refundRequestId,
        approved: status === 'approved',
        adminNotes: notes || null,
      },
    });

    if (error) {
      console.error('Error processing refund request:', error);
      throw error;
    }

    if (data && data.success === false) {
      throw new Error(data.error || 'Error al procesar el reembolso');
    }
  }

  /** Fetch paginated security audit logs (Super-Admin only via RLS) */
  async getSecurityAuditLogs(
    filter: SecurityAuditFilter = {}
  ): Promise<{
    logs: SecurityAuditLog[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  }> {
    const requestedSize = filter.pageSize ?? filter.limit ?? 200;
    const { page, pageSize, from, to } = normalizePagination(
      { page: filter.page ?? 1, pageSize: requestedSize, maxPageSize: 500 },
      200,
      500,
    );

    let query = this.supabase
      .from('security_audit_logs')
      .select(
        'id, created_at, severity, event_type, actor_user_id, actor_ip, target_table, target_id, metadata',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, to);

    if (filter.severity && filter.severity !== 'all') {
      query = query.eq('severity', filter.severity);
    }

    if (filter.dateFrom) {
      const start = new Date(`${filter.dateFrom}T00:00:00`);
      if (!isNaN(start.getTime())) {
        query = query.gte('created_at', start.toISOString());
      }
    }

    if (filter.dateTo) {
      const end = new Date(`${filter.dateTo}T23:59:59.999`);
      if (!isNaN(end.getTime())) {
        query = query.lte('created_at', end.toISOString());
      }
    }

    const { data, count, error } = await query;

    if (error) {
      console.error('Error fetching security audit logs:', error);
      throw error;
    }

    const logs = (data || []) as SecurityAuditLog[];
    const paginated = buildPaginatedResult(logs, count ?? logs.length, page, pageSize);

    return {
      logs: paginated.items,
      total: paginated.total,
      page: paginated.page,
      pageSize: paginated.pageSize,
      totalPages: paginated.totalPages,
      hasNextPage: paginated.hasNextPage,
      hasPreviousPage: paginated.hasPreviousPage,
    };
  }

  /** Trigger server-side intrusion & anomaly detection scan (last 5 minutes) */
  async runSecurityAnomalyCheck(): Promise<SecurityAnomalyCheckResult> {
    const { data, error } = await this.supabase.rpc('check_security_anomalies');

    if (error) {
      console.error('Error running security anomaly check:', error);
      throw error;
    }

    return (data || {
      checked_at: new Date().toISOString(),
      window_minutes: 5,
      alerts_created: 0,
      alerts: [],
    }) as SecurityAnomalyCheckResult;
  }
}
