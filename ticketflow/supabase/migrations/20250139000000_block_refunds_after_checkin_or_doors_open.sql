-- =============================================================================
-- TicketFlow / BoletoCoqueto — Migration 039: Block refunds after check-in or doors_open
-- 20250139000000_block_refunds_after_checkin_or_doors_open.sql
-- =============================================================================
-- 1. Exposes `checked_in_at` and `event.doors_open` in `get_order_by_access_token`
--    so guest ticket views accurately hide refund actions after scan / doors open.
-- 2. Hardens `request_order_refund` to reject refund requests when:
--    - `orders.checked_in_at IS NOT NULL`, OR
--    - a `valid` entry exists in `public.ticket_validations`, OR
--    - `COALESCE(events.doors_open, events.event_date) <= NOW()` (closes the
--      offline door-scan window once doors are open).
-- 3. Hardens `process_refund_request` to double-check both `orders.checked_in_at`
--    and `public.ticket_validations` (`result = 'valid'`) before approving.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_order_by_access_token(
  p_order_id UUID,
  p_token    TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id',              o.id,
    'status',          o.status,
    'checked_in_at',   o.checked_in_at,
    'guest_name',      o.guest_name,
    'guest_email',     o.guest_email,
    'qr_token',        o.qr_token,
    'qr_version',      o.qr_version,
    'subtotal',        o.subtotal,
    'discount_amount', o.discount_amount,
    'total',           o.total,
    'created_at',      o.created_at,
    'event', jsonb_build_object(
      'id',          e.id,
      'name',        e.name,
      'title',       e.name,
      'event_date',  e.event_date,
      'doors_open',  e.doors_open,
      'flyer_url',   e.flyer_url,
      'cover_image', e.flyer_url,
      'venue',       jsonb_build_object(
        'name',      v.name
      )
    ),
    'artist', jsonb_build_object(
      'id',   a.id,
      'name', a.name
    ),
    'items', (
      SELECT jsonb_agg(jsonb_build_object(
        'id',          oi.id,
        'quantity',    oi.quantity,
        'unit_price',  oi.unit_price,
        'total',       oi.total,
        'ticket_type', jsonb_build_object(
          'id',   tt.id,
          'name', tt.name
        )
      ))
      FROM public.order_items oi
      JOIN public.ticket_types tt ON tt.id = oi.ticket_type_id
      WHERE oi.order_id = o.id
    ),
    'refund_request', (
      SELECT jsonb_build_object(
        'id',          rr.id,
        'status',      rr.status,
        'reason',      rr.reason,
        'admin_notes', rr.admin_notes,
        'created_at',  rr.created_at,
        'reviewed_at', rr.reviewed_at
      )
      FROM public.refund_requests rr
      WHERE rr.order_id = o.id
      LIMIT 1
    )
  )
  INTO v_result
  FROM public.orders o
  JOIN public.events  e ON e.id = o.event_id
  JOIN public.artists a ON a.id = e.artist_id
  LEFT JOIN public.venues v ON v.id = e.venue_id
  WHERE o.id           = p_order_id
    AND o.access_token = p_token
    AND o.status IN ('confirmed', 'refunded');

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Order not found or access token invalid'
      USING ERRCODE = 'P0404';
  END IF;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_by_access_token(UUID, TEXT)
  TO anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION public.request_order_refund(
  p_order_id     UUID,
  p_reason       TEXT,
  p_access_token TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_order       RECORD;
  v_request_id  UUID;
  v_has_checkin BOOLEAN := FALSE;
BEGIN
  SELECT o.*, e.event_date, e.doors_open
  INTO v_order
  FROM public.orders o
  JOIN public.events e ON e.id = o.event_id
  WHERE o.id = p_order_id
    AND (
      (auth.uid() IS NOT NULL AND o.customer_id = auth.uid())
      OR (p_access_token IS NOT NULL AND o.access_token = p_access_token)
    );

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'No se encontró la orden o no tienes autorización.');
  END IF;

  IF v_order.status != 'confirmed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Solo se pueden solicitar reembolsos de órdenes confirmadas.');
  END IF;

  SELECT (
    v_order.checked_in_at IS NOT NULL
    OR EXISTS (
      SELECT 1
      FROM public.ticket_validations tv
      WHERE tv.order_id = v_order.id
        AND tv.result = 'valid'
    )
  ) INTO v_has_checkin;

  IF v_has_checkin THEN
    RETURN jsonb_build_object('success', false, 'error', 'No se puede solicitar reembolso de un boleto que ya fue utilizado en el acceso.');
  END IF;

  IF COALESCE(v_order.doors_open, v_order.event_date) <= NOW() OR v_order.event_date <= NOW() THEN
    RETURN jsonb_build_object('success', false, 'error', 'No se puede solicitar reembolso una vez abiertas las puertas o iniciado el evento.');
  END IF;

  IF TRIM(COALESCE(p_reason, '')) = '' OR LENGTH(TRIM(p_reason)) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Por favor describe el motivo de tu solicitud con mayor detalle.');
  END IF;

  INSERT INTO public.refund_requests (
    order_id,
    user_id,
    event_id,
    amount,
    reason,
    status
  )
  VALUES (
    p_order_id,
    v_order.customer_id,
    v_order.event_id,
    v_order.total,
    TRIM(p_reason),
    'pending'
  )
  RETURNING id INTO v_request_id;

  RETURN jsonb_build_object('success', true, 'request_id', v_request_id);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ya existe una solicitud de reembolso para esta orden.');
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.request_order_refund(UUID, TEXT, TEXT)
  TO anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION public.process_refund_request(
  p_request_id  UUID,
  p_approved    BOOLEAN,
  p_admin_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_req         RECORD;
  v_order       RECORD;
  v_item        RECORD;
  v_has_checkin BOOLEAN := FALSE;
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error',   'Solo el Super-Admin de la plataforma puede aprobar o rechazar reembolsos.'
    );
  END IF;

  SELECT rr.*
  INTO v_req
  FROM public.refund_requests rr
  WHERE rr.id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Solicitud de reembolso no encontrada.');
  END IF;

  IF v_req.status != 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Esta solicitud ya ha sido procesada previamente.');
  END IF;

  IF p_approved THEN
    SELECT *
    INTO v_order
    FROM public.orders
    WHERE id = v_req.order_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'error', 'La orden asociada no existe.');
    END IF;

    SELECT (
      v_order.checked_in_at IS NOT NULL
      OR EXISTS (
        SELECT 1
        FROM public.ticket_validations tv
        WHERE tv.order_id = v_order.id
          AND tv.result = 'valid'
      )
    ) INTO v_has_checkin;

    IF v_has_checkin THEN
      RETURN jsonb_build_object(
        'success', false,
        'error',   'No se puede aprobar el reembolso: el boleto ya fue escaneado en puerta.'
      );
    END IF;

    IF v_order.status = 'refunded' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Esta orden ya fue reembolsada.');
    END IF;

    IF v_order.status <> 'confirmed' THEN
      RETURN jsonb_build_object(
        'success', false,
        'error',   'Solo se pueden reembolsar órdenes confirmadas (estado actual: ' || v_order.status || ').'
      );
    END IF;

    UPDATE public.refund_requests
    SET status      = 'approved',
        admin_notes = p_admin_notes,
        reviewed_by = auth.uid(),
        reviewed_at = NOW(),
        updated_at  = NOW()
    WHERE id = p_request_id;

    UPDATE public.orders
    SET status     = 'refunded',
        updated_at = NOW()
    WHERE id = v_req.order_id;

    UPDATE public.ticket_transfers
    SET status = 'cancelled'
    WHERE order_id = v_req.order_id
      AND status = 'pending';

    UPDATE public.ticket_validations
    SET result  = 'refunded',
        message = COALESCE(message, '') || ' [Orden reembolsada]'
    WHERE order_id = v_req.order_id;

    FOR v_item IN
      SELECT ticket_type_id, quantity
      FROM public.order_items
      WHERE order_id = v_req.order_id
    LOOP
      UPDATE public.ticket_types
      SET sold       = GREATEST(0, sold - v_item.quantity),
          updated_at = NOW()
      WHERE id = v_item.ticket_type_id;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'status', 'approved');
  ELSE
    UPDATE public.refund_requests
    SET status      = 'rejected',
        admin_notes = p_admin_notes,
        reviewed_by = auth.uid(),
        reviewed_at = NOW(),
        updated_at  = NOW()
    WHERE id = p_request_id;

    RETURN jsonb_build_object('success', true, 'status', 'rejected');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.process_refund_request(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_refund_request(UUID, BOOLEAN, TEXT) TO authenticated, service_role;
