-- =============================================================================
-- dealox · 17 · OFFERS: "BUY X GET Y" (e.g. Buy 1 Get 1 Free, Buy 2 Get 2)
-- * public.offers: admin-managed rules. Free, or a % off the "get" items.
--   Apply to all own products, chosen products, or chosen categories
--   (a main category includes its Men / Women / Kids subcategories).
-- * offer_discounts(): the ONE place discounts are calculated. Used by
--   quote_cart() (cart preview) and place_order() (the real order), so the
--   browser never decides a discount.
-- * Mix & match: units of every product under the same offer are pooled,
--   sorted by price (highest first) and grouped in sets of X+Y; in each full
--   set the Y cheapest units get the discount.
-- * Each product uses at most one offer: the live one with the highest
--   priority (then the newest).
-- Safe to re-run.
-- =============================================================================

create table if not exists public.offers (
  id                    uuid primary key default gen_random_uuid(),
  name_en               text check (name_en is null or char_length(name_en) <= 120),
  name_ar               text check (name_ar is null or char_length(name_ar) <= 120),
  buy_qty               integer not null check (buy_qty between 1 and 10),
  get_qty               integer not null check (get_qty between 1 and 10),
  get_discount_percent  integer not null default 100 check (get_discount_percent between 1 and 100),
  applies_to            text not null default 'all' check (applies_to in ('all', 'products', 'categories')),
  product_ids           uuid[] not null default '{}',
  category_ids          uuid[] not null default '{}',
  is_active             boolean not null default true,
  starts_at             timestamptz,
  ends_at               timestamptz,
  priority              integer not null default 0 check (priority between -1000 and 1000),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint offers_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint offers_scope_check check (
    (applies_to = 'all')
    or (applies_to = 'products' and cardinality(product_ids) between 1 and 500)
    or (applies_to = 'categories' and cardinality(category_ids) between 1 and 100))
);
create index if not exists offers_live_idx on public.offers (is_active, priority desc, created_at desc);

drop trigger if exists offers_updated_at on public.offers;
create trigger offers_updated_at before update on public.offers
  for each row execute function public.set_updated_at();

alter table public.offers enable row level security;
drop policy if exists "offers: public read live" on public.offers;
create policy "offers: public read live" on public.offers
  for select to anon, authenticated
  using (
    (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
    or (select public.is_admin())
  );
drop policy if exists "offers: admin insert" on public.offers;
create policy "offers: admin insert" on public.offers
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "offers: admin update" on public.offers;
create policy "offers: admin update" on public.offers
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "offers: admin delete" on public.offers;
create policy "offers: admin delete" on public.offers
  for delete to authenticated using ((select public.is_admin()));
grant select on public.offers to anon, authenticated;
grant insert, update, delete on public.offers to authenticated;
revoke insert, update, delete, truncate on public.offers from anon;
revoke truncate on public.offers from authenticated;

-- ---------------------------------------------------------------------------
-- Orders keep what was discounted (snapshots: later offer edits never change past orders)
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists discount_total numeric(12, 2) not null default 0;
alter table public.orders add column if not exists offers jsonb not null default '[]'::jsonb;
alter table public.order_items add column if not exists discount_amount numeric(12, 2) not null default 0;
alter table public.order_items add column if not exists offer_id uuid references public.offers (id) on delete set null;

do $$
declare r record;
begin
  -- old rule "total = subtotal + shipping_fee" → now minus the discount
  for r in select conname from pg_constraint
            where conrelid = 'public.orders'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%total = (subtotal + shipping_fee)%'
  loop
    execute format('alter table public.orders drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.orders drop constraint if exists orders_total_discount_check;
alter table public.orders add constraint orders_total_discount_check
  check (discount_total >= 0 and discount_total <= subtotal and total = subtotal + shipping_fee - discount_total);
alter table public.order_items drop constraint if exists order_items_discount_check;
alter table public.order_items add constraint order_items_discount_check
  check (discount_amount >= 0 and discount_amount <= line_total);
create index if not exists order_items_offer_idx on public.order_items (offer_id) where offer_id is not null;

-- ---------------------------------------------------------------------------
-- The live offer for one product (null when none applies)
-- ---------------------------------------------------------------------------
create or replace function public.live_offer_for(p_product_id uuid, p_category_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
    from public.offers o
   where o.is_active
     and (o.starts_at is null or o.starts_at <= now())
     and (o.ends_at is null or o.ends_at > now())
     and (o.applies_to = 'all'
          or (o.applies_to = 'products' and p_product_id = any (o.product_ids))
          or (o.applies_to = 'categories' and p_category_id is not null and (
                p_category_id = any (o.category_ids)
                or exists (select 1 from public.categories c
                            where c.id = p_category_id and c.parent_id = any (o.category_ids)))))
   order by o.priority desc, o.created_at desc
   limit 1;
$$;
revoke all on function public.live_offer_for(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- offer_discounts(lines) — lines: [{product_id, category_id, unit_price, quantity}]
-- (prices must already come from the database). Returns
-- { discount, lines: [{product_id, offer_id, discount}], offers: [{id, name_en, name_ar,
--   buy_qty, get_qty, get_discount_percent, units, discount}] }
-- ---------------------------------------------------------------------------
create or replace function public.offer_discounts(p_lines jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select (l->>'product_id')::uuid as pid,
           nullif(l->>'category_id', '')::uuid as cid,
           (l->>'unit_price')::numeric as price,
           (l->>'quantity')::integer as qty
      from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l
  ),
  tagged as (
    select l.*, public.live_offer_for(l.pid, l.cid) as oid from lines l
  ),
  units as (
    select t.pid, t.price, t.oid from tagged t cross join lateral generate_series(1, greatest(t.qty, 0)) g
     where t.oid is not null
  ),
  ranked as (
    select u.pid, u.price, u.oid, o.buy_qty, o.get_qty, o.get_discount_percent as pct,
           row_number() over (partition by u.oid order by u.price desc, u.pid) as rn,
           count(*) over (partition by u.oid) as n
      from units u join public.offers o on o.id = u.oid
  ),
  disc as (
    select r.pid, r.oid,
           case when (r.rn - 1) % (r.buy_qty + r.get_qty) >= r.buy_qty
                 and (r.rn - 1) / (r.buy_qty + r.get_qty) < r.n / (r.buy_qty + r.get_qty)
                then round(r.price * r.pct / 100.0, 2) else 0 end as d
      from ranked r
  ),
  per_line as (
    select t.pid, t.oid, coalesce((select sum(d.d) from disc d where d.pid = t.pid and d.oid = t.oid), 0) as discount
      from tagged t
  ),
  per_offer as (
    select o.id, o.name_en, o.name_ar, o.buy_qty, o.get_qty, o.get_discount_percent,
           (select coalesce(sum(t.qty), 0) from tagged t where t.oid = o.id) as units,
           (select coalesce(sum(d.d), 0) from disc d where d.oid = o.id) as discount
      from public.offers o
     where o.id in (select oid from tagged where oid is not null)
  )
  select jsonb_build_object(
    'discount', (select coalesce(sum(discount), 0) from per_line),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('product_id', pid, 'offer_id', oid, 'discount', discount)), '[]'::jsonb) from per_line),
    'offers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name_en', name_en, 'name_ar', name_ar,
                 'buy_qty', buy_qty, 'get_qty', get_qty, 'get_discount_percent', get_discount_percent,
                 'units', units, 'discount', discount) order by discount desc), '[]'::jsonb) from per_offer));
$$;
revoke all on function public.offer_discounts(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- quote_cart(items) — cart / checkout preview. Visitors send only product ids
-- and quantities; prices and offers are read from the database.
-- ---------------------------------------------------------------------------
create or replace function public.quote_cart(p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lines jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'category_id', p.category_id,
           'unit_price', coalesce(p.discounted_price, p.original_price), 'quantity', least(x.quantity, 20))), '[]'::jsonb)
    into v_lines
    from (select (i->>'product_id')::uuid as product_id, sum(greatest((i->>'quantity')::integer, 0)) as quantity
            from jsonb_array_elements(p_items) i group by 1) x
    join public.products p on p.id = x.product_id
   where x.quantity > 0
     and p.is_own_product and p.status = 'active' and p.is_available
     and (p.deal_starts_at is null or p.deal_starts_at <= now())
     and (p.deal_expires_at is null or p.deal_expires_at > now());
  return public.offer_discounts(v_lines);
end;
$$;
revoke all on function public.quote_cart(jsonb) from public;
grant execute on function public.quote_cart(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- place_order: same as migration 13, plus offer discounts (computed here).
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_idempotency_key uuid,
  p_customer jsonb,
  p_items jsonb,
  p_locale text default 'en'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing  public.orders;
  v_order     public.orders;
  v_phone     text;
  v_email     text;
  v_client    text := public.request_client_hash();
  v_item      record;
  v_product   record;
  v_subtotal  numeric(12, 2) := 0;
  v_count     integer := 0;
  v_ref       text;
  v_lines     jsonb := '[]'::jsonb;
  v_price     numeric(12, 2);
  v_offers    jsonb;
  v_discount  numeric(12, 2);
  c           jsonb := coalesce(p_customer, '{}'::jsonb);
  v_req       text;
begin
  if p_idempotency_key is null then
    raise exception 'missing_idempotency_key' using errcode = '22023';
  end if;

  -- 1. Duplicate submission → return the order that already exists for this key.
  select * into v_existing from public.orders where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('reference', v_existing.reference, 'duplicate', true,
      'subtotal', v_existing.subtotal, 'shipping_fee', v_existing.shipping_fee, 'discount', v_existing.discount_total,
      'offers', v_existing.offers, 'total', v_existing.total,
      'currency', v_existing.currency, 'created_at', v_existing.created_at,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name_en', oi.product_name_en, 'name_ar', oi.product_name_ar,
                 'image_url', oi.image_url, 'unit_price', oi.unit_price, 'quantity', oi.quantity, 'line_total', oi.line_total,
                 'discount', oi.discount_amount)
                 order by oi.created_at), '[]'::jsonb) from public.order_items oi where oi.order_id = v_existing.id));
  end if;

  -- 2. Customer validation (mirrors the table constraints, with friendly codes).
  foreach v_req in array array['full_name', 'phone', 'city', 'area', 'address', 'building'] loop
    if coalesce(btrim(c->>v_req), '') = '' then
      raise exception 'missing_field:%', v_req using errcode = '22023';
    end if;
  end loop;
  v_phone := public.normalize_egypt_mobile(c->>'phone');
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_email := nullif(lower(btrim(coalesce(c->>'email', ''))), '');
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  -- 3. Abuse limit: at most 10 orders per network per hour.
  if v_client is not null and (
    select count(*) from public.orders o where o.client_hash = v_client and o.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_orders' using errcode = '22023';
  end if;

  -- 4. Items: merge duplicates, bound quantities.
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_cart' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;

  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) x
     group by 1
     order by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 20 then
      raise exception 'invalid_quantity:%', v_item.product_id using errcode = '22023';
    end if;

    select p.id, p.slug, p.name_en, p.name_ar, p.cover_image_url, p.sku, p.currency, p.stock_quantity, p.category_id,
           coalesce(p.discounted_price, p.original_price) as price,
           (p.is_own_product and p.status = 'active' and p.is_available
             and (p.deal_starts_at is null or p.deal_starts_at <= now())
             and (p.deal_expires_at is null or p.deal_expires_at > now())
             and (p.brand_id is null or exists (select 1 from public.brands b where b.id = p.brand_id and b.is_active))) as sellable
      into v_product
      from public.products p
     where p.id = v_item.product_id
       for update of p;

    if not found or not v_product.sellable then
      raise exception 'product_unavailable:%', v_item.product_id using errcode = '22023';
    end if;
    if v_product.currency <> 'EGP' then
      raise exception 'product_unavailable:%', v_item.product_id using errcode = '22023';
    end if;
    if coalesce(v_product.stock_quantity, 0) < v_item.quantity then
      raise exception 'insufficient_stock:%:%', v_item.product_id, coalesce(v_product.stock_quantity, 0) using errcode = '22023';
    end if;

    v_price := v_product.price;
    v_subtotal := v_subtotal + v_price * v_item.quantity;
    v_count := v_count + v_item.quantity;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id, 'category_id', v_product.category_id, 'slug', v_product.slug,
      'name_en', v_product.name_en, 'name_ar', v_product.name_ar,
      'image_url', v_product.cover_image_url, 'sku', v_product.sku, 'unit_price', v_price,
      'quantity', v_item.quantity, 'line_total', v_price * v_item.quantity);
  end loop;

  -- 4b. Offers (Buy X Get Y), from the database prices above.
  v_offers := public.offer_discounts(v_lines);
  v_discount := least(coalesce((v_offers->>'discount')::numeric, 0), v_subtotal);
  select coalesce(jsonb_agg(l || jsonb_build_object(
           'discount', coalesce(d->>'discount', '0')::numeric,
           'offer_id', case when coalesce((d->>'discount')::numeric, 0) > 0 then d->>'offer_id' end)), '[]'::jsonb)
    into v_lines
    from jsonb_array_elements(v_lines) l
    left join lateral (select x from jsonb_array_elements(v_offers->'lines') x
                        where x->>'product_id' = l->>'product_id' limit 1) s(d) on true;

  -- 5. Unique, human-friendly reference: DLX-YYMMDD-XXXXXX
  loop
    v_ref := 'DLX-' || to_char(now() at time zone 'Africa/Cairo', 'YYMMDD') || '-' ||
             upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 6));
    exit when char_length(v_ref) = 17 and not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  -- 6. Write everything (single transaction: any error rolls all of it back).
  insert into public.orders (reference, idempotency_key, full_name, phone, email, city, area, address, building,
                             apartment, floor, landmark, notes, locale, subtotal, shipping_fee, discount_total, offers,
                             total, item_count, client_hash)
  values (v_ref, p_idempotency_key, btrim(c->>'full_name'), v_phone, v_email, btrim(c->>'city'), btrim(c->>'area'),
          btrim(c->>'address'), btrim(c->>'building'), nullif(btrim(coalesce(c->>'apartment', '')), ''),
          nullif(btrim(coalesce(c->>'floor', '')), ''), nullif(btrim(coalesce(c->>'landmark', '')), ''),
          nullif(btrim(coalesce(c->>'notes', '')), ''), case when p_locale = 'ar' then 'ar' else 'en' end,
          v_subtotal, 0, v_discount,
          (select coalesce(jsonb_agg(o), '[]'::jsonb) from jsonb_array_elements(v_offers->'offers') o
            where (o->>'discount')::numeric > 0),
          v_subtotal - v_discount, v_count, v_client)
  returning * into v_order;

  insert into public.order_items (order_id, product_id, product_slug, product_name_en, product_name_ar, image_url, sku,
                                  unit_price, quantity, line_total, discount_amount, offer_id)
  select v_order.id, (l->>'product_id')::uuid, l->>'slug', l->>'name_en', l->>'name_ar', l->>'image_url', l->>'sku',
         (l->>'unit_price')::numeric, (l->>'quantity')::integer, (l->>'line_total')::numeric,
         (l->>'discount')::numeric, nullif(l->>'offer_id', '')::uuid
    from jsonb_array_elements(v_lines) l;

  update public.products p
     set stock_quantity = p.stock_quantity - (l->>'quantity')::integer
    from jsonb_array_elements(v_lines) l
   where p.id = (l->>'product_id')::uuid;

  return jsonb_build_object('reference', v_order.reference, 'duplicate', false,
    'subtotal', v_order.subtotal, 'shipping_fee', v_order.shipping_fee, 'discount', v_order.discount_total,
    'offers', v_order.offers, 'total', v_order.total,
    'currency', v_order.currency, 'created_at', v_order.created_at,
    'items', (select jsonb_agg(jsonb_build_object('name_en', l->>'name_en', 'name_ar', l->>'name_ar', 'image_url', l->>'image_url',
               'unit_price', (l->>'unit_price')::numeric, 'quantity', (l->>'quantity')::integer,
               'line_total', (l->>'line_total')::numeric, 'discount', (l->>'discount')::numeric))
               from jsonb_array_elements(v_lines) l));
end;
$$;
revoke all on function public.place_order(uuid, jsonb, jsonb, text) from public;
grant execute on function public.place_order(uuid, jsonb, jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin: how much each offer was used (cancelled orders excluded)
-- ---------------------------------------------------------------------------
create or replace function public.admin_offer_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select coalesce(jsonb_object_agg(s.offer_id, jsonb_build_object('orders', s.orders, 'discount', s.discount)), '{}'::jsonb)
    into result
    from (select oi.offer_id, count(distinct oi.order_id) as orders, sum(oi.discount_amount) as discount
            from public.order_items oi join public.orders o on o.id = oi.order_id
           where oi.offer_id is not null and oi.discount_amount > 0 and o.status <> 'cancelled'
           group by oi.offer_id) s;
  return result;
end;
$$;
revoke all on function public.admin_offer_stats() from public, anon;
grant execute on function public.admin_offer_stats() to authenticated;

notify pgrst, 'reload schema';
