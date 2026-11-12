-- =============================================================================
-- dealox · 11 · SECURITY HARDENING (audit 2026-11-13)
--  1. Anti-inflation for views / Shop-Now clicks: besides the random visitor id,
--     de-duplicate by a hashed client network address and cap per-hour volume,
--     so scripts that rotate visitor ids cannot push products up "Popular".
--     Only a salted, daily-rotating SHA-256 hash is stored — never the raw IP.
--  2. Defence in depth: visitors (anon) lose INSERT/UPDATE/DELETE privileges
--     they never use; RLS stays the primary barrier.
--  3. Promotion links may not be protocol-relative ("//other-site").
-- Safe to re-run.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- 1. tracking
alter table public.product_views   add column if not exists client_hash text;
alter table public.external_clicks add column if not exists client_hash text;

create index if not exists product_views_client_idx   on public.product_views   (client_hash, product_id, created_at desc) where client_hash is not null;
create index if not exists external_clicks_client_idx on public.external_clicks (client_hash, product_id, created_at desc) where client_hash is not null;

-- Salt lives in a private table (no API access) so hashes can't be precomputed.
create table if not exists public.app_secrets (
  name  text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets (name, value)
values ('tracking_salt', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

-- Hash of the caller's network address (from the API gateway headers), rotating daily.
create or replace function public.request_client_hash()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  h   json;
  ip  text;
  salt text;
begin
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  ip := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), h->>'x-real-ip');
  ip := nullif(btrim(ip), '');
  if ip is null then return null; end if;
  select value into salt from public.app_secrets where name = 'tracking_salt';
  return encode(extensions.digest(ip || '|' || current_date::text || '|' || coalesce(salt, ''), 'sha256'), 'hex');
end;
$$;
revoke all on function public.request_client_hash() from public, anon, authenticated;

create or replace function public.track_product_view(
  p_product_id uuid,
  p_session_id text,
  p_referrer   text default null,
  p_locale     text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brand  uuid;
  v_client text := public.request_client_hash();
begin
  if p_session_id is null or char_length(p_session_id) not between 8 and 64 then
    return false;
  end if;

  select p.brand_id into v_brand
    from public.products p
   where p.id = p_product_id and p.status in ('active', 'expired');
  if not found then
    return false;
  end if;

  -- Same visitor id OR same network viewing the same product within 30 minutes counts once.
  if exists (
    select 1 from public.product_views v
     where v.product_id = p_product_id
       and v.created_at > now() - interval '30 minutes'
       and (v.session_id = p_session_id or (v_client is not null and v.client_hash = v_client))
  ) then
    return false;
  end if;

  -- Volume caps: one network ≤ 120 counted views/hour; one product ≤ 600 counted views/hour.
  if v_client is not null and (
    select count(*) from public.product_views v
     where v.client_hash = v_client and v.created_at > now() - interval '1 hour') >= 120 then
    return false;
  end if;
  if (select count(*) from public.product_views v
       where v.product_id = p_product_id and v.created_at > now() - interval '1 hour') >= 600 then
    return false;
  end if;

  insert into public.product_views (product_id, brand_id, session_id, client_hash, referrer, locale)
  values (p_product_id, v_brand, p_session_id, v_client, left(p_referrer, 500),
          case when p_locale in ('en', 'ar') then p_locale end);
  return true;
end;
$$;

create or replace function public.track_external_click(
  p_product_id uuid,
  p_session_id text,
  p_referrer   text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product record;
  v_url     text;
  v_type    text;
  v_client  text := public.request_client_hash();
begin
  select p.id, p.brand_id, p.affiliate_url, p.product_destination_url, p.product_source_url
    into v_product
    from public.products p
   where p.id = p_product_id and p.status in ('active', 'expired');
  if not found then
    return null;
  end if;

  if v_product.affiliate_url is not null then
    v_url := v_product.affiliate_url; v_type := 'affiliate';
  elsif v_product.product_destination_url is not null then
    v_url := v_product.product_destination_url; v_type := 'destination';
  elsif v_product.product_source_url is not null then
    v_url := v_product.product_source_url; v_type := 'source';
  else
    return null;
  end if;

  -- The shopper always gets the link; only the *counting* is limited.
  if p_session_id is not null
     and char_length(p_session_id) between 8 and 64
     and not exists (
       select 1 from public.external_clicks c
        where c.product_id = p_product_id
          and c.created_at > now() - interval '5 minutes'
          and (c.session_id = p_session_id or (v_client is not null and c.client_hash = v_client)))
     and (v_client is null or (
       select count(*) from public.external_clicks c
        where c.client_hash = v_client and c.created_at > now() - interval '1 hour') < 60)
     and (select count(*) from public.external_clicks c
           where c.product_id = p_product_id and c.created_at > now() - interval '1 hour') < 300
  then
    insert into public.external_clicks (product_id, brand_id, session_id, client_hash, destination_url, link_type, referrer)
    values (p_product_id, v_product.brand_id, p_session_id, v_client, v_url, v_type, left(p_referrer, 500));
  end if;

  return v_url;
end;
$$;

revoke all on function public.track_product_view(uuid, text, text, text) from public;
revoke all on function public.track_external_click(uuid, text, text) from public;
grant execute on function public.track_product_view(uuid, text, text, text) to anon, authenticated;
grant execute on function public.track_external_click(uuid, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- 2. privileges
-- Visitors only ever read data or call the tracking/newsletter RPCs.
revoke insert, update, delete, truncate on all tables in schema public from anon;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;
-- The live_products view is read-only for everyone (writes go through the products table).
revoke insert, update, delete, truncate on public.live_products from authenticated;
-- Internal helper tables are never written through the API.
revoke insert, update, delete, truncate on public.product_views, public.external_clicks,
  public.product_price_history from authenticated;

-- ---------------------------------------------------------------- 3. promotion links
alter table public.promotions drop constraint if exists promotions_link_url_check;
alter table public.promotions add constraint promotions_link_url_check
  check (link_url is null or link_url ~* '^(https?://[^\s]+|/([^/\\].*)?)$');

notify pgrst, 'reload schema';
