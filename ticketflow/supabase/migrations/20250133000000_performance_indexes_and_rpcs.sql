-- =============================================================================
-- TicketFlow / BoletoCoqueto — Migration 033: Performance Indexes & N+1 RPCs
-- Can be applied via `supabase db push` or executed directly in SQL Editor.
-- All statements are idempotent (IF NOT EXISTS / CREATE OR REPLACE).
-- =============================================================================

-- 1. Enable trigram extension for fast ILIKE '%query%' searches
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Composite indexes for frequent storefront, admin, doorman & security queries
CREATE INDEX IF NOT EXISTS idx_events_status_event_date
  ON public.events (status, event_date);

CREATE INDEX IF NOT EXISTS idx_events_artist_event_date
  ON public.events (artist_id, event_date DESC);

CREATE INDEX IF NOT EXISTS idx_orders_event_status
  ON public.orders (event_id, status);

CREATE INDEX IF NOT EXISTS idx_event_staff_user_status
  ON public.event_staff (user_id, status);

CREATE INDEX IF NOT EXISTS idx_event_staff_event_user_status
  ON public.event_staff (event_id, user_id, status);

CREATE INDEX IF NOT EXISTS idx_ticket_locks_session_id
  ON public.ticket_locks (session_id);

CREATE INDEX IF NOT EXISTS idx_ticket_validations_event_created
  ON public.ticket_validations (event_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created_severity
  ON public.security_audit_logs (created_at DESC, severity);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_rate_window
  ON public.security_audit_logs (event_type, actor_ip, created_at DESC);

-- 3. Trigram GIN indexes for ILIKE search on events & artists
CREATE INDEX IF NOT EXISTS idx_events_name_trgm
  ON public.events USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_artists_name_trgm
  ON public.artists USING gin (name gin_trgm_ops);

-- 4. Aggregated Backoffice Events Summary RPC (eliminates pulling all orders to client)
CREATE OR REPLACE FUNCTION public.get_backoffice_events_summary(
  p_page      INT DEFAULT 1,
  p_page_size INT DEFAULT 50
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_page      INT := GREATEST(1, COALESCE(p_page, 1));
  v_page_size INT := LEAST(200, GREATEST(1, COALESCE(p_page_size, 50)));
  v_offset    INT := (v_page - 1) * v_page_size;
  v_total     BIGINT := 0;
  v_items     JSONB := '[]'::jsonb;
BEGIN
  IF v_caller_id IS NULL OR NOT public.is_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Forbidden: Super-Admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_total FROM public.events;

  SELECT COALESCE(
    jsonb_agg(row_obj ORDER BY row_obj->>'event_date' DESC),
    '[]'::jsonb
  )
  INTO v_items
  FROM (
    SELECT jsonb_build_object(
      'id',           e.id,
      'name',         e.name,
      'artist_name',  COALESCE(a.name, 'Sin Artista'),
      'venue_name',   COALESCE(v.name, 'Sin Recinto'),
      'event_date',   e.event_date,
      'status',       e.status,
      'flyer_url',    e.flyer_url,
      'tickets_sold', COALESCE(tt.total_sold, 0),
      'total_gross',  COALESCE(ord.total_gross, 0)
    ) AS row_obj
    FROM public.events e
    LEFT JOIN public.artists a ON a.id = e.artist_id
    LEFT JOIN public.venues  v ON v.id = e.venue_id
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(sold), 0)::BIGINT AS total_sold
      FROM public.ticket_types
      WHERE event_id = e.id
    ) tt ON TRUE
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(total), 0)::NUMERIC AS total_gross
      FROM public.orders
      WHERE event_id = e.id AND status = 'confirmed'
    ) ord ON TRUE
    ORDER BY e.event_date DESC NULLS LAST
    LIMIT v_page_size
    OFFSET v_offset
  ) sub;

  RETURN jsonb_build_object(
    'items',      v_items,
    'total',      v_total,
    'page',       v_page,
    'pageSize',   v_page_size
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_backoffice_events_summary(INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_backoffice_events_summary(INT, INT) TO authenticated, service_role;
