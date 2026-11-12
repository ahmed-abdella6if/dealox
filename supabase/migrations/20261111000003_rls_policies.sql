-- =============================================================================
-- dealox · 03 · ROW LEVEL SECURITY
-- Visitors (anon) can only READ published data. Every write requires an admin
-- (a row in public.admin_users). Tracking writes go through SECURITY DEFINER
-- RPCs defined in 02, never through direct table inserts.
-- =============================================================================

alter table public.admin_users            enable row level security;
alter table public.brands                 enable row level security;
alter table public.categories             enable row level security;
alter table public.integrations           enable row level security;
alter table public.sync_runs              enable row level security;
alter table public.products               enable row level security;
alter table public.product_images         enable row level security;
alter table public.product_sizes          enable row level security;
alter table public.product_colors         enable row level security;
alter table public.product_price_history  enable row level security;
alter table public.product_views          enable row level security;
alter table public.external_clicks        enable row level security;
alter table public.promotions             enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- Drop existing policies so the script can be re-run.
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
            where schemaname = 'public'
              and tablename in ('admin_users','brands','categories','integrations','sync_runs','products',
                                'product_images','product_sizes','product_colors','product_price_history',
                                'product_views','external_clicks','promotions','newsletter_subscribers')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- admin_users: a signed-in user can see whether they are an admin. No API writes.
create policy "admin_users: read self or admin" on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- brands
create policy "brands: public read active" on public.brands
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "brands: admin insert" on public.brands
  for insert to authenticated with check ((select public.is_admin()));
create policy "brands: admin update" on public.brands
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "brands: admin delete" on public.brands
  for delete to authenticated using ((select public.is_admin()));

-- categories
create policy "categories: public read active" on public.categories
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "categories: admin insert" on public.categories
  for insert to authenticated with check ((select public.is_admin()));
create policy "categories: admin update" on public.categories
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "categories: admin delete" on public.categories
  for delete to authenticated using ((select public.is_admin()));

-- products: published (active or expired, of an active brand) are public.
create policy "products: public read published" on public.products
  for select to anon, authenticated
  using (
    (status in ('active', 'expired')
      and (brand_id is null
           or exists (select 1 from public.brands b where b.id = brand_id and b.is_active)))
    or (select public.is_admin())
  );
create policy "products: admin insert" on public.products
  for insert to authenticated with check ((select public.is_admin()));
create policy "products: admin update" on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "products: admin delete" on public.products
  for delete to authenticated using ((select public.is_admin()));

-- product children
create policy "product_images: public read" on public.product_images
  for select to anon, authenticated
  using (public.is_product_public(product_id) or (select public.is_admin()));
create policy "product_images: admin write" on public.product_images
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_sizes: public read" on public.product_sizes
  for select to anon, authenticated
  using (public.is_product_public(product_id) or (select public.is_admin()));
create policy "product_sizes: admin write" on public.product_sizes
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_colors: public read" on public.product_colors
  for select to anon, authenticated
  using (public.is_product_public(product_id) or (select public.is_admin()));
create policy "product_colors: admin write" on public.product_colors
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- admin-only tables
create policy "price_history: admin read" on public.product_price_history
  for select to authenticated using ((select public.is_admin()));

create policy "integrations: admin all" on public.integrations
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "sync_runs: admin all" on public.sync_runs
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "product_views: admin read" on public.product_views
  for select to authenticated using ((select public.is_admin()));
create policy "product_views: admin delete" on public.product_views
  for delete to authenticated using ((select public.is_admin()));

create policy "external_clicks: admin read" on public.external_clicks
  for select to authenticated using ((select public.is_admin()));
create policy "external_clicks: admin delete" on public.external_clicks
  for delete to authenticated using ((select public.is_admin()));

-- promotions: live ones are public
create policy "promotions: public read live" on public.promotions
  for select to anon, authenticated
  using (
    (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
    or (select public.is_admin())
  );
create policy "promotions: admin insert" on public.promotions
  for insert to authenticated with check ((select public.is_admin()));
create policy "promotions: admin update" on public.promotions
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "promotions: admin delete" on public.promotions
  for delete to authenticated using ((select public.is_admin()));

-- newsletter: inserts only via subscribe_newsletter(); admins read/manage
create policy "newsletter: admin read" on public.newsletter_subscribers
  for select to authenticated using ((select public.is_admin()));
create policy "newsletter: admin update" on public.newsletter_subscribers
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "newsletter: admin delete" on public.newsletter_subscribers
  for delete to authenticated using ((select public.is_admin()));

-- Table privileges (RLS still applies on top of these).
revoke insert, update, delete on public.product_views, public.external_clicks,
  public.newsletter_subscribers, public.product_price_history, public.admin_users from anon;
revoke all on public.integrations, public.sync_runs from anon;
