-- =============================================================================
-- dealox · 19 · COLOR & SIZE ON ORDERS
-- * Customers choose a color and/or size for own products that have them.
-- * order_items stores the choice as a snapshot (color names + size label).
-- * place_order(): same as migration 17, plus
--     - each cart line may carry "color" (the color's English name) and "size";
--     - a product with colors needs a color, a product with sizes needs a size,
--       and the value must exist (and the size must be available);
--     - stock, the 20-per-product limit and offers still work per PRODUCT
--       (all colors / sizes of a product together);
--     - one order row per product + color + size; the product's offer discount
--       is spread over its rows (never more than a row's total);
--     - the row image is the chosen color's photo when it has one.
-- Safe to re-run.
-- =============================================================================

alter table public.order_items add column if not exists color_name_en text check (color_name_en is null or char_length(color_name_en) <= 80);
alter table public.order_items add column if not exists color_name_ar text check (color_name_ar is null or char_length(color_name_ar) <= 80);
alter table public.order_items add column if not exists size_label text check (size_label is null or char_length(size_label) <= 40);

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
  v_var       record;
  v_product   record;
  v_line      jsonb;
  v_cname_en  text;
  v_cname_ar  text;
  v_cimg      text;
  v_slabel    text;
  v_savail    boolean;
  v_subtotal  numeric(12, 2) := 0;
  v_count     integer := 0;
  v_ref       text;
  v_lines     jsonb := '[]'::jsonb;   -- one per product (prices, stock, offers)
  v_rows      jsonb := '[]'::jsonb;   -- one per product + color + size (order_items)
  v_out       jsonb := '[]'::jsonb;
  v_price     numeric(12, 2);
  v_offers    jsonb;
  v_discount  numeric(12, 2);
  v_left      numeric(12, 2);
  v_take      numeric(12, 2);
  v_row       jsonb;
  c           jsonb := coalesce(p_customer, '{}'::jsonb);
  v_req       text;
  v_has       boolean;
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
                 'discount', oi.discount_amount, 'color_name_en', oi.color_name_en, 'color_name_ar', oi.color_name_ar,
                 'size_label', oi.size_label)
                 order by oi.created_at, oi.id), '[]'::jsonb) from public.order_items oi where oi.order_id = v_existing.id));
  end if;

  -- 2. Customer validation.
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

  -- 4. Items.
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_cart' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;

  -- 4a. Per product: lock, availability, price, stock (all variants together).
  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer) as quantity,
           bool_or(coalesce((x->>'quantity')::integer, 0) < 1) as bad_qty
      from jsonb_array_elements(p_items) x
     group by 1
     order by 1
  loop
    if v_item.quantity is null or v_item.bad_qty or v_item.quantity > 20 then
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

    if not found or not v_product.sellable or v_product.currency <> 'EGP' then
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

  -- 4b. Per product + color + size: validate the choice.
  for v_var in
    select (x->>'product_id')::uuid as product_id,
           nullif(btrim(coalesce(x->>'color', '')), '') as color,
           nullif(btrim(coalesce(x->>'size', '')), '') as size,
           sum((x->>'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) x
     group by 1, 2, 3
     order by 1, 2 nulls first, 3 nulls first
  loop
    select l into v_line from jsonb_array_elements(v_lines) l where l->>'product_id' = v_var.product_id::text;

    -- color
    v_cname_en := null; v_cname_ar := null; v_cimg := null;
    select exists (select 1 from public.product_colors pc where pc.product_id = v_var.product_id) into v_has;
    if v_has then
      if v_var.color is null then
        raise exception 'choose_color:%', v_var.product_id using errcode = '22023';
      end if;
      select pc.name_en, pc.name_ar, pc.image_url into v_cname_en, v_cname_ar, v_cimg
        from public.product_colors pc
       where pc.product_id = v_var.product_id and lower(pc.name_en) = lower(v_var.color)
       order by pc.sort_order limit 1;
      if v_cname_en is null then
        raise exception 'invalid_variant:%', v_var.product_id using errcode = '22023';
      end if;
    end if;

    -- size
    v_slabel := null; v_savail := null;
    select exists (select 1 from public.product_sizes ps where ps.product_id = v_var.product_id) into v_has;
    if v_has then
      if v_var.size is null then
        raise exception 'choose_size:%', v_var.product_id using errcode = '22023';
      end if;
      select ps.label, ps.is_available into v_slabel, v_savail
        from public.product_sizes ps
       where ps.product_id = v_var.product_id and lower(ps.label) = lower(v_var.size)
       order by ps.sort_order limit 1;
      if v_slabel is null or not coalesce(v_savail, false) then
        raise exception 'invalid_variant:%', v_var.product_id using errcode = '22023';
      end if;
    end if;

    v_rows := v_rows || (v_line || jsonb_build_object(
      'quantity', v_var.quantity,
      'line_total', (v_line->>'unit_price')::numeric * v_var.quantity,
      'image_url', coalesce(v_cimg, v_line->>'image_url'),
      'color_name_en', v_cname_en,
      'color_name_ar', v_cname_ar,
      'size_label', v_slabel));
  end loop;

  -- 4c. Offers (per product), then spread each product's discount over its rows.
  v_offers := public.offer_discounts(v_lines);
  v_discount := least(coalesce((v_offers->>'discount')::numeric, 0), v_subtotal);
  for v_line in select l from jsonb_array_elements(v_lines) l loop
    select coalesce((x->>'discount')::numeric, 0), x->>'offer_id' into v_left, v_req
      from jsonb_array_elements(v_offers->'lines') x where x->>'product_id' = v_line->>'product_id' limit 1;
    v_left := coalesce(v_left, 0);
    for v_row in select r from jsonb_array_elements(v_rows) r where r->>'product_id' = v_line->>'product_id' loop
      v_take := least(v_left, (v_row->>'line_total')::numeric);
      v_left := v_left - v_take;
      v_out := v_out || (v_row || jsonb_build_object('discount', v_take,
                 'offer_id', case when v_take > 0 then v_req end));
    end loop;
  end loop;

  -- 5. Unique, human-friendly reference: DLX-YYMMDD-XXXXXX
  loop
    v_ref := 'DLX-' || to_char(now() at time zone 'Africa/Cairo', 'YYMMDD') || '-' ||
             upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 6));
    exit when char_length(v_ref) = 17 and not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  -- 6. Write everything (single transaction).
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
                                  unit_price, quantity, line_total, discount_amount, offer_id,
                                  color_name_en, color_name_ar, size_label)
  select v_order.id, (l->>'product_id')::uuid, l->>'slug', l->>'name_en', l->>'name_ar', l->>'image_url', l->>'sku',
         (l->>'unit_price')::numeric, (l->>'quantity')::integer, (l->>'line_total')::numeric,
         (l->>'discount')::numeric, nullif(l->>'offer_id', '')::uuid,
         l->>'color_name_en', l->>'color_name_ar', l->>'size_label'
    from jsonb_array_elements(v_out) with ordinality as t(l, n)
   order by n;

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
               'line_total', (l->>'line_total')::numeric, 'discount', (l->>'discount')::numeric,
               'color_name_en', l->>'color_name_en', 'color_name_ar', l->>'color_name_ar', 'size_label', l->>'size_label'))
               from jsonb_array_elements(v_out) l));
end;
$$;
revoke all on function public.place_order(uuid, jsonb, jsonb, text) from public;
grant execute on function public.place_order(uuid, jsonb, jsonb, text) to anon, authenticated;

-- Return lookup (migration 14) now also shows each item's color / size.
create or replace function public.return_lookup(p_reference text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if public.return_attempt_limited() then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  v_order := public.find_order_for_customer(p_reference, p_phone);
  if v_order.id is null then
    return jsonb_build_object('error', 'not_found');
  end if;

  return jsonb_build_object(
    'order', jsonb_build_object('reference', v_order.reference, 'status', v_order.status, 'created_at', v_order.created_at,
                                'delivered_at', v_order.delivered_at, 'total', v_order.total, 'currency', v_order.currency),
    'eligibility', public.order_return_eligibility(v_order),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'order_item_id', oi.id, 'name_en', oi.product_name_en, 'name_ar', oi.product_name_ar,
               'image_url', oi.image_url, 'unit_price', oi.unit_price, 'quantity', oi.quantity,
               'color_name_en', oi.color_name_en, 'color_name_ar', oi.color_name_ar, 'size_label', oi.size_label,
               'returnable', public.order_item_returnable(oi.id)) order by oi.created_at)
        from public.order_items oi where oi.order_id = v_order.id), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'reference', r.reference, 'status', r.status, 'request_type', r.request_type, 'reason', r.reason,
               'created_at', r.created_at, 'refund_amount', case when r.status = 'refunded' then r.refund_amount end,
               'refund_method', case when r.status = 'refunded' then r.refund_method end, 'refunded_at', r.refunded_at,
               'items', (select coalesce(sum(ri.quantity), 0) from public.return_request_items ri where ri.return_id = r.id))
             order by r.created_at desc)
        from public.return_requests r where r.order_id = v_order.id), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.return_lookup(text, text) from public;
grant execute on function public.return_lookup(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
