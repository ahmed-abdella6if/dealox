-- =============================================================================
-- dealox · 14 · RETURNS, REFUNDS & EXCHANGES (own products only)
--
-- Customers have no accounts (guest checkout), so a return is requested with
-- the order number + the mobile number used at checkout. Both must match.
--
--   orders.delivered_at        set the first time an order is marked Delivered
--   return_requests            one request per submission (refund or exchange)
--   return_request_items       which order lines / quantities are returned
--   return_lookup_attempts     rate limit for order-number + phone guesses
--   storage bucket return-photos   PRIVATE. Visitors may only add up to 5
--                              photos to a request they created in the last hour;
--                              only admins can view or delete them.
--
--   return_lookup()            visitor: order items, eligibility, request status
--   submit_return_request()    visitor: create a request (validated server-side)
--   admin_update_return()      admin: status, refund amount & method, notes
--   admin_returns_summary()    admin: counts for the dashboard / sidebar badge
--
-- Policy windows (Egyptian Consumer Protection Law 181/2018):
--   14 days from delivery for any reason, 30 days for defective / damaged /
--   wrong / not-as-described products. While an order is Shipped but not yet
--   marked Delivered the window has not started, so requests are accepted.
-- Safe to re-run.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Delivery date on orders
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists delivered_at timestamptz;
update public.orders set delivered_at = status_changed_at where status = 'delivered' and delivered_at is null;

-- admin_update_order: unchanged from migration 13 except delivered_at.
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
    update public.products p set stock_quantity = coalesce(p.stock_quantity, 0) + oi.quantity
      from public.order_items oi
     where oi.order_id = v_order.id and oi.product_id = p.id and p.is_own_product;
  elsif v_order.status = 'cancelled' and v_new_status <> 'cancelled' then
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
         status_changed_at = case when v_new_status <> v_order.status then now() else status_changed_at end,
         -- the return window starts on the first delivery
         delivered_at = case when v_new_status = 'delivered' and delivered_at is null then now() else delivered_at end
   where id = v_order.id
   returning * into v_order;

  return jsonb_build_object('id', v_order.id, 'status', v_order.status, 'payment_status', v_order.payment_status);
end;
$$;
revoke all on function public.admin_update_order(uuid, text, text) from public, anon;
grant execute on function public.admin_update_order(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.return_requests (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique check (reference ~ '^RTN-[0-9]{6}-[A-Z0-9]{6}$'),
  idempotency_key   uuid not null unique,
  order_id          uuid not null references public.orders (id) on delete cascade,
  request_type      text not null check (request_type in ('refund', 'exchange')),
  reason            text not null check (reason in ('changed_mind', 'defective', 'damaged', 'wrong_item', 'not_as_described', 'other')),
  details           text check (details is null or char_length(details) <= 1000),
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'refunded')),
  refund_amount     numeric(12, 2) check (refund_amount is null or refund_amount >= 0),
  refund_method     text check (refund_method is null or refund_method in ('cash', 'bank_transfer', 'instapay', 'mobile_wallet', 'other')),
  refund_reference  text check (refund_reference is null or char_length(refund_reference) <= 120),
  refunded_at       timestamptz,
  admin_note        text check (admin_note is null or char_length(admin_note) <= 1000),
  locale            text not null default 'en' check (locale in ('en', 'ar')),
  client_hash       text,                                  -- abuse prevention; purged after 48 h
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  constraint return_refunded_complete check (
    status <> 'refunded' or (refund_amount > 0 and refund_method is not null and refunded_at is not null)
  )
);
create index if not exists return_requests_order_idx on public.return_requests (order_id);
create index if not exists return_requests_status_idx on public.return_requests (status, created_at desc);
create index if not exists return_requests_created_idx on public.return_requests (created_at desc);
create index if not exists return_requests_client_idx on public.return_requests (client_hash, created_at desc) where client_hash is not null;

create table if not exists public.return_request_items (
  id            uuid primary key default gen_random_uuid(),
  return_id     uuid not null references public.return_requests (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  quantity      integer not null check (quantity between 1 and 20),
  unique (return_id, order_item_id)
);
create index if not exists return_request_items_item_idx on public.return_request_items (order_item_id);

create table if not exists public.return_lookup_attempts (
  id          bigint generated always as identity primary key,
  client_hash text,
  created_at  timestamptz not null default now()
);
create index if not exists return_lookup_attempts_idx on public.return_lookup_attempts (client_hash, created_at desc);

drop trigger if exists return_requests_updated_at on public.return_requests;
create trigger return_requests_updated_at before update on public.return_requests
  for each row execute function public.set_updated_at();

-- RLS: admins read; nobody writes through the API (writes go through the RPCs)
alter table public.return_requests enable row level security;
alter table public.return_request_items enable row level security;
alter table public.return_lookup_attempts enable row level security;

drop policy if exists "return_requests: admin read" on public.return_requests;
create policy "return_requests: admin read" on public.return_requests
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "return_request_items: admin read" on public.return_request_items;
create policy "return_request_items: admin read" on public.return_request_items
  for select to authenticated using ((select public.is_admin()));

revoke all on public.return_requests, public.return_request_items, public.return_lookup_attempts from anon;
revoke insert, update, delete, truncate on public.return_requests, public.return_request_items from authenticated;
revoke all on public.return_lookup_attempts from authenticated;

-- ---------------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------------

-- Finds an order by number + mobile (both normalised). Internal only.
create or replace function public.find_order_for_customer(p_reference text, p_phone text)
returns public.orders
language sql
stable
security definer
set search_path = ''
as $$
  select o.* from public.orders o
   where o.reference = upper(btrim(coalesce(p_reference, '')))
     and o.phone = public.normalize_egypt_mobile(p_phone)
   limit 1;
$$;
revoke all on function public.find_order_for_customer(text, text) from public, anon, authenticated;

-- Quantity of an order line still available to return (requests that were
-- rejected give their quantity back).
create or replace function public.order_item_returnable(p_order_item_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(oi.quantity - coalesce((
           select sum(ri.quantity) from public.return_request_items ri
             join public.return_requests r on r.id = ri.return_id
            where ri.order_item_id = oi.id and r.status <> 'rejected'), 0), 0)::integer
    from public.order_items oi where oi.id = p_order_item_id;
$$;
revoke all on function public.order_item_returnable(uuid) from public, anon, authenticated;

-- Eligibility of an order: { can_request, code, change_of_mind_until, defect_until }
create or replace function public.order_return_eligibility(p_order public.orders)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_com timestamptz;
  v_def timestamptz;
  v_code text;
begin
  if p_order.delivered_at is not null then
    v_com := p_order.delivered_at + interval '14 days';
    v_def := p_order.delivered_at + interval '30 days';
  end if;
  v_code := case
    when p_order.status = 'cancelled' then 'cancelled'
    when p_order.status in ('pending', 'confirmed', 'processing') then 'not_shipped'
    when v_def is not null and now() > v_def then 'window_closed'
    else 'ok'
  end;
  return jsonb_build_object('can_request', v_code = 'ok', 'code', v_code,
                            'change_of_mind_until', v_com, 'defect_until', v_def);
end;
$$;
revoke all on function public.order_return_eligibility(public.orders) from public, anon, authenticated;

-- Counts this network's order-number guesses; true when over the limit.
create or replace function public.return_attempt_limited()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client text := public.request_client_hash();
begin
  if v_client is null then
    return false;
  end if;
  if (select count(*) from public.return_lookup_attempts a
       where a.client_hash = v_client and a.created_at > now() - interval '1 hour') >= 20 then
    return true;
  end if;
  insert into public.return_lookup_attempts (client_hash) values (v_client);
  return false;
end;
$$;
revoke all on function public.return_attempt_limited() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Visitor: look up an order for returns (and track existing requests)
--    Returns no address or name — only what the customer needs here.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 5. Visitor: submit a return / exchange request
--    p_items: [{ "order_item_id": uuid, "quantity": int }]
--    Returns { id, reference, duplicate, upload_until } or { error }.
--    The id is the photo folder; it is only ever returned to the submitter.
-- ---------------------------------------------------------------------------
create or replace function public.submit_return_request(
  p_idempotency_key uuid,
  p_reference text,
  p_phone text,
  p_request_type text,
  p_reason text,
  p_details text,
  p_items jsonb,
  p_locale text default 'en'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client  text := public.request_client_hash();
  v_order   public.orders;
  v_elig    jsonb;
  v_existing public.return_requests;
  v_req     public.return_requests;
  v_item    record;
  v_left    integer;
  v_ref     text;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
begin
  if p_idempotency_key is null then
    raise exception 'missing_idempotency_key' using errcode = '22023';
  end if;

  -- A retry of the same submission returns the same request.
  select * into v_existing from public.return_requests where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('id', v_existing.id, 'reference', v_existing.reference, 'duplicate', true,
                              'upload_until', v_existing.created_at + interval '1 hour');
  end if;

  if public.return_attempt_limited() then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  v_order := public.find_order_for_customer(p_reference, p_phone);
  if v_order.id is null then
    return jsonb_build_object('error', 'not_found');
  end if;

  -- Serialise requests for the same order so quantities can't be over-claimed.
  perform 1 from public.orders where id = v_order.id for update;

  if v_client is not null and (
    select count(*) from public.return_requests r where r.client_hash = v_client and r.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_requests' using errcode = '22023';
  end if;
  if p_request_type not in ('refund', 'exchange') then
    raise exception 'invalid_type' using errcode = '22023';
  end if;
  if p_reason not in ('changed_mind', 'defective', 'damaged', 'wrong_item', 'not_as_described', 'other') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  if p_reason = 'other' and v_details is null then
    raise exception 'details_required' using errcode = '22023';
  end if;
  if char_length(coalesce(v_details, '')) > 1000 then
    raise exception 'details_too_long' using errcode = '22023';
  end if;

  v_elig := public.order_return_eligibility(v_order);
  if not (v_elig ->> 'can_request')::boolean then
    raise exception 'not_eligible:%', v_elig ->> 'code' using errcode = '22023';
  end if;
  -- “Changed my mind” / other reasons: 14 days. Product problems: 30 days.
  if p_reason in ('changed_mind', 'other') and (v_elig ->> 'change_of_mind_until') is not null
     and now() > (v_elig ->> 'change_of_mind_until')::timestamptz then
    raise exception 'not_eligible:change_of_mind_window' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'no_items' using errcode = '22023';
  end if;

  -- Reference RTN-YYMMDD-XXXXXX
  loop
    v_ref := 'RTN-' || to_char(now() at time zone 'Africa/Cairo', 'YYMMDD') || '-' ||
             upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 6));
    exit when char_length(v_ref) = 17 and not exists (select 1 from public.return_requests where reference = v_ref);
  end loop;

  insert into public.return_requests (reference, idempotency_key, order_id, request_type, reason, details, locale, client_hash)
  values (v_ref, p_idempotency_key, v_order.id, p_request_type, p_reason, v_details,
          case when p_locale = 'ar' then 'ar' else 'en' end, v_client)
  returning * into v_req;

  -- Items: duplicates are merged; each must belong to this order and fit what is left.
  for v_item in
    select (e ->> 'order_item_id')::uuid as order_item_id, sum((e ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) e
     group by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    if not exists (select 1 from public.order_items oi where oi.id = v_item.order_item_id and oi.order_id = v_order.id) then
      raise exception 'invalid_item' using errcode = '22023';
    end if;
    v_left := public.order_item_returnable(v_item.order_item_id);
    if v_item.quantity > v_left then
      raise exception 'quantity_exceeds:%:%', v_item.order_item_id, v_left using errcode = '22023';
    end if;
    insert into public.return_request_items (return_id, order_item_id, quantity)
    values (v_req.id, v_item.order_item_id, v_item.quantity);
  end loop;

  return jsonb_build_object('id', v_req.id, 'reference', v_req.reference, 'duplicate', false,
                            'upload_until', v_req.created_at + interval '1 hour');
exception
  when invalid_text_representation then
    raise exception 'invalid_item' using errcode = '22023';
end;
$$;
revoke all on function public.submit_return_request(uuid, text, text, text, text, text, jsonb, text) from public;
grant execute on function public.submit_return_request(uuid, text, text, text, text, text, jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Private photo bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('return-photos', 'return-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upload allowed only as "<request id>/<file name>", for a pending request
-- created within the last hour, and at most 5 photos per request.
create or replace function public.can_upload_return_photo(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_folder text;
begin
  if p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,80}$' then
    return false;
  end if;
  v_folder := split_part(p_name, '/', 1);
  if not exists (select 1 from public.return_requests r
                  where r.id = v_folder::uuid and r.status = 'pending'
                    and r.created_at > now() - interval '1 hour') then
    return false;
  end if;
  return (select count(*) from storage.objects o
           where o.bucket_id = 'return-photos' and o.name like v_folder || '/%') < 5;
end;
$$;
revoke all on function public.can_upload_return_photo(text) from public;
grant execute on function public.can_upload_return_photo(text) to anon, authenticated;

drop policy if exists "return-photos: customer upload" on storage.objects;
drop policy if exists "return-photos: admin read"      on storage.objects;
drop policy if exists "return-photos: admin delete"    on storage.objects;

create policy "return-photos: customer upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'return-photos' and public.can_upload_return_photo(name));

create policy "return-photos: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'return-photos' and (select public.is_admin()));

create policy "return-photos: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'return-photos' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 7. Admin: update a request
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_return(
  p_id uuid,
  p_status text,
  p_refund_amount numeric default null,
  p_refund_method text default null,
  p_refund_reference text default null,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.return_requests;
  v_order public.orders;
  v_other numeric;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select * into v_req from public.return_requests where id = p_id for update;
  if not found then
    raise exception 'return_not_found' using errcode = 'P0002';
  end if;
  if p_status not in ('pending', 'approved', 'rejected', 'refunded') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_refund_method is not null and p_refund_method not in ('cash', 'bank_transfer', 'instapay', 'mobile_wallet', 'other') then
    raise exception 'invalid_refund_method' using errcode = '22023';
  end if;
  if p_refund_amount is not null and p_refund_amount < 0 then
    raise exception 'invalid_refund_amount' using errcode = '22023';
  end if;

  if p_status = 'refunded' then
    if coalesce(p_refund_amount, 0) <= 0 then
      raise exception 'refund_amount_required' using errcode = '22023';
    end if;
    if p_refund_method is null then
      raise exception 'refund_method_required' using errcode = '22023';
    end if;
    -- Never refund more than the order total across all of its requests.
    select * into v_order from public.orders where id = v_req.order_id for update;
    select coalesce(sum(refund_amount), 0) into v_other
      from public.return_requests where order_id = v_req.order_id and status = 'refunded' and id <> v_req.id;
    if p_refund_amount + v_other > v_order.total then
      raise exception 'refund_exceeds_total:%', v_order.total - v_other using errcode = '22023';
    end if;
  end if;

  update public.return_requests
     set status = p_status,
         refund_amount = p_refund_amount,
         refund_method = p_refund_method,
         refund_reference = nullif(btrim(coalesce(p_refund_reference, '')), ''),
         admin_note = nullif(btrim(coalesce(p_admin_note, '')), ''),
         refunded_at = case when p_status = 'refunded' then coalesce(refunded_at, now()) else null end,
         status_changed_at = case when p_status <> v_req.status then now() else status_changed_at end
   where id = v_req.id
   returning * into v_req;

  return jsonb_build_object('id', v_req.id, 'status', v_req.status);
end;
$$;
revoke all on function public.admin_update_return(uuid, text, numeric, text, text, text) from public, anon;
grant execute on function public.admin_update_return(uuid, text, numeric, text, text, text) to authenticated;

create or replace function public.admin_returns_summary()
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
    'total', count(*),
    'pending', count(*) filter (where status = 'pending'),
    'approved', count(*) filter (where status = 'approved'),
    'rejected', count(*) filter (where status = 'rejected'),
    'refunded', count(*) filter (where status = 'refunded'),
    'refunded_amount', coalesce(sum(refund_amount) filter (where status = 'refunded'), 0)
  ) into result
  from public.return_requests;
  return result;
end;
$$;
revoke all on function public.admin_returns_summary() from public, anon;
grant execute on function public.admin_returns_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Privacy: purge network fingerprints after 48 h (extends migration 13)
-- ---------------------------------------------------------------------------
create or replace function public.purge_tracking_fingerprints()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n1 integer; n2 integer; n3 integer; n4 integer; n5 integer;
begin
  update public.product_views set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n1 = row_count;
  update public.external_clicks set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n2 = row_count;
  update public.orders set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n3 = row_count;
  update public.return_requests set client_hash = null where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n4 = row_count;
  delete from public.return_lookup_attempts where created_at < now() - interval '48 hours';
  get diagnostics n5 = row_count;
  return n1 + n2 + n3 + n4 + n5;
end;
$$;
revoke all on function public.purge_tracking_fingerprints() from public, anon, authenticated;

notify pgrst, 'reload schema';
