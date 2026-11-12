-- =============================================================================
-- dealox · 08 · LIVE PRODUCTS VIEW
-- The single definition of a "live" deal used by every public listing:
-- active, available, started, not expired (and, through RLS, brand active).
-- security_invoker = on → the products RLS policies still apply.
-- =============================================================================

create or replace view public.live_products
with (security_invoker = on) as
select p.*
  from public.products p
 where p.status = 'active'
   and p.is_available
   and (p.deal_starts_at is null or p.deal_starts_at <= now())
   and (p.deal_expires_at is null or p.deal_expires_at > now());

grant select on public.live_products to anon, authenticated;

notify pgrst, 'reload schema';
