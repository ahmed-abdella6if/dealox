-- =============================================================================
-- dealox · 13 · OWN PRODUCTS, STOCK & CASH-ON-DELIVERY ORDERS
-- * products.is_own_product (already existed) marks dealox-sold products;
--   adds products.stock_quantity for them. Affiliate products are unchanged.
-- * orders + order_items with product snapshots; guest checkout, COD only.
-- * place_order(): server-side prices/stock, row locks, idempotency, rate limit,
--   one transaction. admin_update_order(): status + payment, restock on cancel.
-- Safe to re-run.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PRODUCTS: stock for own products
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists stock_quantity integer;
-- Existing own products (demo items without stock) start as out of stock.
update public.products set stock_quantity = 0 where is_own_product and stock_quantity is null;
update public.products set stock_quantity = null where not is_own_product and stock_quantity is not null;

alter table public.products drop constraint if exists products_stock_quantity_check;
alter table public.products add constraint products_stock_quantity_check
  check (stock_quantity is null or stock_quantity between 0 and 1000000);
alter table public.products drop constraint if exists products_own_stock_check;
alter table public.products add constraint products_own_stock_check
  check ((is_own_product and stock_quantity is not null) or (not is_own_product and stock_quantity is null));
alter table public.products drop constraint if exists products_own_currency_check;
alter table public.products add constraint products_own_currency_check
  check (not is_own_product or currency = 'EGP');
create index if not exists products_own_idx on public.products (is_own_product) where is_own_product;

-- The live_products view must expose the new column (appended at the end).
create or replace view public.live_products
with (security_invoker = on) as
select p.*
  from public.products p
 where p.status = 'active'
   and p.is_available
   and (p.deal_starts_at is null or p.deal_starts_at <= now())
   and (p.deal_expires_at is null or p.deal_expires_at > now());
grant select on public.live_products to anon, authenticated;
revoke insert, update, delete, truncate on public.live_products from anon, authenticated;

-- ---------------------------------------------------------------------------
-- admin_save_product: same as migration 09 + stock_quantity for own products
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_product(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid := nullif(payload->>'id', '')::uuid;
  v_row    public.products;
  v_img    jsonb;
  v_color  jsonb;
  v_size   text;
  i        integer;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if coalesce(btrim(payload->>'name_en'), '') = '' then
    raise exception 'name_en is required' using errcode = '23514';
  end if;

  -- Own (dealox-sold) products need a stock quantity and are priced in EGP.
  if coalesce((payload->>'is_own_product')::boolean, false) then
    if nullif(payload->>'stock_quantity', '') is null or (payload->>'stock_quantity')::integer < 0 then
      raise exception 'stock_quantity is required for own products' using errcode = '23514';
    end if;
    if coalesce(nullif(upper(payload->>'currency'), ''), 'EGP') <> 'EGP' then
      raise exception 'own products must be priced in EGP' using errcode = '23514';
    end if;
  end if;

  if v_id is null then
    insert into public.products (
      slug, brand_id, category_id, name_en, name_ar, description_en, description_ar,
      currency, original_price, discounted_price, sku, external_id,
      product_source_url, product_destination_url, affiliate_url,
      status, is_featured, is_available, is_own_product, deal_starts_at, deal_expires_at,
      source_type, created_by, stock_quantity)
    values (
      nullif(payload->>'slug', ''),
      nullif(payload->>'brand_id', '')::uuid,
      nullif(payload->>'category_id', '')::uuid,
      btrim(payload->>'name_en'),
      nullif(btrim(payload->>'name_ar'), ''),
      nullif(payload->>'description_en', ''),
      nullif(payload->>'description_ar', ''),
      coalesce(nullif(upper(payload->>'currency'), ''), 'EGP'),
      (payload->>'original_price')::numeric,
      nullif(payload->>'discounted_price', '')::numeric,
      nullif(btrim(payload->>'sku'), ''),
      nullif(btrim(payload->>'external_id'), ''),
      nullif(btrim(payload->>'product_source_url'), ''),
      nullif(btrim(payload->>'product_destination_url'), ''),
      nullif(btrim(payload->>'affiliate_url'), ''),
      coalesce(nullif(payload->>'status', ''), 'active'),
      coalesce((payload->>'is_featured')::boolean, false),
      coalesce((payload->>'is_available')::boolean, true),
      coalesce((payload->>'is_own_product')::boolean, false),
      nullif(payload->>'deal_starts_at', '')::timestamptz,
      nullif(payload->>'deal_expires_at', '')::timestamptz,
      coalesce(nullif(payload->>'source_type', ''), 'manual'),
      (select auth.uid()),
      case when coalesce((payload->>'is_own_product')::boolean, false)
           then nullif(payload->>'stock_quantity', '')::integer end)
    returning * into v_row;
  else
    update public.products set
      slug                    = coalesce(nullif(payload->>'slug', ''), slug),
      brand_id                = nullif(payload->>'brand_id', '')::uuid,
      category_id             = nullif(payload->>'category_id', '')::uuid,
      name_en                 = btrim(payload->>'name_en'),
      name_ar                 = nullif(btrim(payload->>'name_ar'), ''),
      description_en          = nullif(payload->>'description_en', ''),
      description_ar          = nullif(payload->>'description_ar', ''),
      currency                = coalesce(nullif(upper(payload->>'currency'), ''), currency),
      original_price          = (payload->>'original_price')::numeric,
      discounted_price        = nullif(payload->>'discounted_price', '')::numeric,
      sku                     = nullif(btrim(payload->>'sku'), ''),
      product_source_url      = nullif(btrim(payload->>'product_source_url'), ''),
      product_destination_url = nullif(btrim(payload->>'product_destination_url'), ''),
      affiliate_url           = nullif(btrim(payload->>'affiliate_url'), ''),
      status                  = coalesce(nullif(payload->>'status', ''), status),
      is_featured             = coalesce((payload->>'is_featured')::boolean, is_featured),
      is_available            = coalesce((payload->>'is_available')::boolean, is_available),
      is_own_product          = coalesce((payload->>'is_own_product')::boolean, is_own_product),
      deal_starts_at          = nullif(payload->>'deal_starts_at', '')::timestamptz,
      deal_expires_at         = nullif(payload->>'deal_expires_at', '')::timestamptz,
      stock_quantity          = case when coalesce((payload->>'is_own_product')::boolean, is_own_product)
                                     then coalesce(nullif(payload->>'stock_quantity', '')::integer, stock_quantity)
                                     else null end
    where id = v_id
    returning * into v_row;

    if not found then
      raise exception 'product_not_found' using errcode = 'P0002';
    end if;
  end if;

  -- An active deal whose expiry is already in the past is stored as expired.
  if v_row.status = 'active' and v_row.deal_expires_at is not null and v_row.deal_expires_at <= now() then
    update public.products set status = 'expired' where id = v_row.id returning * into v_row;
  end if;

  if payload ? 'images' then
    delete from public.product_images where product_id = v_row.id;
    i := 0;
    for v_img in select * from jsonb_array_elements(coalesce(payload->'images', '[]'::jsonb)) loop
      insert into public.product_images (product_id, url, storage_path, alt_en, alt_ar, sort_order)
      values (v_row.id, v_img->>'url', nullif(v_img->>'storage_path', ''),
              nullif(v_img->>'alt_en', ''), nullif(v_img->>'alt_ar', ''), i);
      i := i + 1;
    end loop;
  end if;

  if payload ? 'sizes' then
    delete from public.product_sizes where product_id = v_row.id;
    i := 0;
    for v_size in
      select s.label from (
        select btrim(t.x) as label, min(t.ord) as first_pos
          from jsonb_array_elements_text(coalesce(payload->'sizes', '[]'::jsonb)) with ordinality as t(x, ord)
         where btrim(t.x) <> ''
         group by btrim(t.x)) s
      order by s.first_pos
    loop
      insert into public.product_sizes (product_id, label, sort_order) values (v_row.id, v_size, i);
      i := i + 1;
    end loop;
  end if;

  if payload ? 'colors' then
    delete from public.product_colors where product_id = v_row.id;
    i := 0;
    for v_color in select * from jsonb_array_elements(coalesce(payload->'colors', '[]'::jsonb)) loop
      continue when coalesce(btrim(v_color->>'name_en'), '') = '';
      insert into public.product_colors (product_id, name_en, name_ar, hex, image_url, sort_order)
      values (v_row.id, btrim(v_color->>'name_en'), nullif(btrim(v_color->>'name_ar'), ''),
              nullif(lower(v_color->>'hex'), ''), nullif(v_color->>'image_url', ''), i);
      i := i + 1;
    end loop;
  end if;

  return jsonb_build_object('id', v_row.id, 'slug', v_row.slug, 'status', v_row.status);
end;
$$;

revoke all on function public.admin_save_product(jsonb) from public, anon;
grant execute on function public.admin_save_product(jsonb) to authenticated;

-- ============================================================================
-- ORDERS (Cash on Delivery, guest checkout)
-- Customer PII lives only in these tables; only admins can read them.
-- ============================================================================

create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique check (reference ~ '^DLX-[0-9]{6}-[A-Z0-9]{6}$'),
  idempotency_key  uuid not null unique,               -- one checkout attempt = at most one order
  status           text not null default 'pending'
                     check (status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_method   text not null default 'cod' check (payment_method = 'cod'),
  payment_status   text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  -- customer & delivery
  full_name        text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone            text not null check (phone ~ '^01[0125][0-9]{8}$'),
  email            text check (email is null or (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254)),
  city             text not null check (char_length(btrim(city)) between 2 and 80),
  area             text not null check (char_length(btrim(area)) between 2 and 120),
  address          text not null check (char_length(btrim(address)) between 5 and 300),
  building         text not null check (char_length(btrim(building)) between 1 and 40),
  apartment        text check (apartment is null or char_length(apartment) <= 40),
  floor            text check (floor is null or char_length(floor) <= 20),
  landmark         text check (landmark is null or char_length(landmark) <= 200),
  notes            text check (notes is null or char_length(notes) <= 500),
  locale           text not null default 'en' check (locale in ('en', 'ar')),
  -- money (computed by the server, never by the browser)
  currency         text not null default 'EGP' check (currency = 'EGP'),
  subtotal         numeric(12, 2) not null check (subtotal >= 0),
  shipping_fee     numeric(12, 2) not null default 0 check (shipping_fee = 0),
  total            numeric(12, 2) not null check (total = subtotal + shipping_fee),
  item_count       integer not null check (item_count > 0),
  client_hash      text,                                 -- abuse prevention; purged after 48 h
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  status_changed_at timestamptz not null default now()
);

create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_payment_idx on public.orders (payment_status, created_at desc);
create index if not exists orders_phone_idx on public.orders (phone);
create index if not exists orders_client_idx on public.orders (client_hash, created_at desc) where client_hash is not null;

create table if not exists public.order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  product_id      uuid references public.products (id) on delete set null,
  -- snapshot at purchase time: later product edits never change past orders
  product_slug    text,
  product_name_en text not null,
  product_name_ar text,
  image_url       text,
  sku             text,
  unit_price      numeric(12, 2) not null check (unit_price >= 0),
  quantity        integer not null check (quantity between 1 and 20),
  line_total      numeric(12, 2) not null check (line_total = unit_price * quantity),
  created_at      timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_product_idx on public.order_items (product_id);

drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- RLS: admins read; nobody writes through the API (writes go through the RPCs below)
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
drop policy if exists "orders: admin read" on public.orders;
create policy "orders: admin read" on public.orders for select to authenticated using ((select public.is_admin()));
drop policy if exists "order_items: admin read" on public.order_items;
create policy "order_items: admin read" on public.order_items for select to authenticated using ((select public.is_admin()));
revoke all on public.orders, public.order_items from anon;
revoke insert, update, delete, truncate on public.orders, public.order_items from authenticated;

-- ---------------------------------------------------------------------------
-- Egyptian mobile numbers → 01XXXXXXXXX (accepts +20 / 0020 / 20 prefixes, spaces, dashes)
-- ---------------------------------------------------------------------------
create or replace function public.normalize_egypt_mobile(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when d ~ '^01[0125][0-9]{8}$' then d
    when d ~ '^201[0125][0-9]{8}$' then substr(d, 2)
    when d ~ '^00201[0125][0-9]{8}$' then substr(d, 4)
    else null end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) s;
$$;

-- ---------------------------------------------------------------------------
-- place_order: the ONLY way to create an order.
-- * Prices, totals and stock come from the database, never from the browser.
-- * Product rows are locked (FOR UPDATE, fixed order) so concurrent orders can't oversell.
-- * Everything (order, items, stock decrements) runs in one transaction.
-- * Same idempotency key → same order (double clicks / retries don't duplicate).
-- * Per-network rate limit against spam.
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
      'subtotal', v_existing.subtotal, 'shipping_fee', v_existing.shipping_fee, 'total', v_existing.total,
      'currency', v_existing.currency, 'created_at', v_existing.created_at,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name_en', oi.product_name_en, 'name_ar', oi.product_name_ar,
                 'image_url', oi.image_url, 'unit_price', oi.unit_price, 'quantity', oi.quantity, 'line_total', oi.line_total)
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

  -- 3. Abuse limit: at most 10 orders per network per hour (offices / mobile carriers share networks).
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

  -- Lock every product in the cart (sorted by id to avoid deadlocks), then validate.
  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) x
     group by 1
     order by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 20 then
      raise exception 'invalid_quantity:%', v_item.product_id using errcode = '22023';
    end if;

    select p.id, p.slug, p.name_en, p.name_ar, p.cover_image_url, p.sku, p.currency, p.stock_quantity,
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
      'product_id', v_product.id, 'slug', v_product.slug, 'name_en', v_product.name_en, 'name_ar', v_product.name_ar,
      'image_url', v_product.cover_image_url, 'sku', v_product.sku, 'unit_price', v_price,
      'quantity', v_item.quantity, 'line_total', v_price * v_item.quantity);
  end loop;

  -- 5. Unique, human-friendly reference: DLX-YYMMDD-XXXXXX
  loop
    v_ref := 'DLX-' || to_char(now() at time zone 'Africa/Cairo', 'YYMMDD') || '-' ||
             upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 6));
    exit when char_length(v_ref) = 17 and not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  -- 6. Write everything (single transaction: any error rolls all of it back).
  insert into public.orders (reference, idempotency_key, full_name, phone, email, city, area, address, building,
                             apartment, floor, landmark, notes, locale, subtotal, shipping_fee, total, item_count, client_hash)
  values (v_ref, p_idempotency_key, btrim(c->>'full_name'), v_phone, v_email, btrim(c->>'city'), btrim(c->>'area'),
          btrim(c->>'address'), btrim(c->>'building'), nullif(btrim(coalesce(c->>'apartment', '')), ''),
          nullif(btrim(coalesce(c->>'floor', '')), ''), nullif(btrim(coalesce(c->>'landmark', '')), ''),
          nullif(btrim(coalesce(c->>'notes', '')), ''), case when p_locale = 'ar' then 'ar' else 'en' end,
          v_subtotal, 0, v_subtotal, v_count, v_client)
  returning * into v_order;

  insert into public.order_items (order_id, product_id, product_slug, product_name_en, product_name_ar, image_url, sku,
                                  unit_price, quantity, line_total)
  select v_order.id, (l->>'product_id')::uuid, l->>'slug', l->>'name_en', l->>'name_ar', l->>'image_url', l->>'sku',
         (l->>'unit_price')::numeric, (l->>'quantity')::integer, (l->>'line_total')::numeric
    from jsonb_array_elements(v_lines) l;

  update public.products p
     set stock_quantity = p.stock_quantity - (l->>'quantity')::integer
    from jsonb_array_elements(v_lines) l
   where p.id = (l->>'product_id')::uuid;

  return jsonb_build_object('reference', v_order.reference, 'duplicate', false,
    'subtotal', v_order.subtotal, 'shipping_fee', v_order.shipping_fee, 'total', v_order.total,
    'currency', v_order.currency, 'created_at', v_order.created_at,
    'items', (select jsonb_agg(jsonb_build_object('name_en', l->>'name_en', 'name_ar', l->>'name_ar', 'image_url', l->>'image_url',
               'unit_price', (l->>'unit_price')::numeric, 'quantity', (l->>'quantity')::integer, 'line_total', (l->>'line_total')::numeric))
               from jsonb_array_elements(v_lines) l));
end;
$$;

revoke all on function public.place_order(uuid, jsonb, jsonb, text) from public;
grant execute on function public.place_order(uuid, jsonb, jsonb, text) to anon, authenticated;
revoke all on function public.normalize_egypt_mobile(text) from public;
grant execute on function public.normalize_egypt_mobile(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin: update order / payment status. Cancelling returns items to stock;
-- un-cancelling takes them again (and fails if stock is no longer there).
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_order(p_order_id uuid, p_status text default null, p_payment_status text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_new_status text;
  v_short text;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  v_new_status := coalesce(nullif(p_status, ''), v_order.status);
  if v_new_status not in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_payment_status is not null and p_payment_status not in ('unpaid', 'paid') then
    raise exception 'invalid_payment_status' using errcode = '22023';
  end if;

  if v_new_status = 'cancelled' and v_order.status <> 'cancelled' then
    -- give the items back
    update public.products p set stock_quantity = coalesce(p.stock_quantity, 0) + oi.quantity
      from public.order_items oi
     where oi.order_id = v_order.id and oi.product_id = p.id and p.is_own_product;
  elsif v_order.status = 'cancelled' and v_new_status <> 'cancelled' then
    -- re-reserve the items; refuse if stock was sold meanwhile
    perform 1 from public.products p join public.order_items oi on oi.product_id = p.id
     where oi.order_id = v_order.id order by p.id for update of p;
    select string_agg(oi.product_name_en, ', ') into v_short
      from public.order_items oi left join public.products p on p.id = oi.product_id
     where oi.order_id = v_order.id and (p.id is null or coalesce(p.stock_quantity, 0) < oi.quantity);
    if v_short is not null then
      raise exception 'insufficient_stock_to_restore:%', v_short using errcode = '22023';
    end if;
    update public.products p set stock_quantity = p.stock_quantity - oi.quantity
      from public.order_items oi
     where oi.order_id = v_order.id and oi.product_id = p.id;
  end if;

  update public.orders
     set status = v_new_status,
         payment_status = coalesce(nullif(p_payment_status, ''), payment_status),
         status_changed_at = case when v_new_status <> v_order.status then now() else status_changed_at end
   where id = v_order.id
   returning * into v_order;

  return jsonb_build_object('id', v_order.id, 'status', v_order.status, 'payment_status', v_order.payment_status);
end;
$$;
revoke all on function public.admin_update_order(uuid, text, text) from public, anon;
grant execute on function public.admin_update_order(uuid, text, text) to authenticated;

-- Admin: order counts and sales for the Orders dashboard (optionally within a date range)
create or replace function public.admin_orders_summary(p_from timestamptz default null, p_to timestamptz default null)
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
  select jsonb_build_object(
    'orders', count(*),
    'pending', count(*) filter (where status = 'pending'),
    'active', count(*) filter (where status in ('confirmed', 'processing', 'shipped')),
    'delivered', count(*) filter (where status = 'delivered'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'sales', coalesce(sum(total) filter (where status <> 'cancelled'), 0),
    'paid', coalesce(sum(total) filter (where payment_status = 'paid' and status <> 'cancelled'), 0)
  ) into result
  from public.orders
  where (p_from is null or created_at >= p_from) and (p_to is null or created_at < p_to);
  return result;
end;
$$;
revoke all on function public.admin_orders_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_orders_summary(timestamptz, timestamptz) to authenticated;

-- Also purge order network fingerprints after 48 h (extends migration 12's job).
create or replace function public.purge_tracking_fingerprints()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n1 integer; n2 integer; n3 integer;
begin
  update public.product_views set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n1 = row_count;
  update public.external_clicks set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n2 = row_count;
  update public.orders set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n3 = row_count;
  return n1 + n2 + n3;
end;
$$;
revoke all on function public.purge_tracking_fingerprints() from public, anon, authenticated;

notify pgrst, 'reload schema';
