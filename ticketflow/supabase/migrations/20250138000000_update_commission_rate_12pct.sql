-- =============================================================================
-- TicketFlow / BoletoCoqueto — Migration 038: Update platform commission to 12%
-- 20250138000000_update_commission_rate_12pct.sql
-- =============================================================================
-- Updates the retained platform commission rate in public.platform_settings
-- from 20% (0.20) to 12% (0.12). Existing historical orders preserve their
-- recorded platform_commission / commission_rate columns.
-- =============================================================================

INSERT INTO public.platform_settings (key, value, description, updated_at)
VALUES (
  'commission_rate',
  '0.12'::jsonb,
  'Retained platform commission rate (12% all-inclusive; buyer pays $0 extra)',
  now()
)
ON CONFLICT (key) DO UPDATE
SET
  value       = EXCLUDED.value,
  description = EXCLUDED.description,
  updated_at  = now();
