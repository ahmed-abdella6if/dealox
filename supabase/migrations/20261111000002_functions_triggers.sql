-- =============================================================================
-- dealox · 02 · FUNCTIONS & TRIGGERS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Authorization helper. SECURITY DEFINER so it can read admin_users under RLS.
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users au where au.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Products: do not bump updated_at when only counters change.
create or replace function public.products_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ignored text[] := array['view_count', 'click_count', 'popularity_score', 'updated_at',
                          'discount_percentage', 'effective_price', 'cover_image_url'];
begin
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    new.updated_at := now();
  end if;

  -- Re-activate an expired deal when the admin pushes the expiry into the future.
  if new.status = 'expired'
     and old.status = 'expired'
     and new.deal_expires_at is distinct from old.deal_expires_at
     and (new.deal_expires_at is null or new.deal_expires_at > now()) then
    new.status := 'active';
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Slugs
-- -----------------------------------------------------------------------------
create or replace function public.slugify(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(lower(coalesce(value, '')), '[^a-z0-9]+', '-', 'g'),
      '-{2,}', '-', 'g'),
    '-');
$$;

-- Generic BEFORE INSERT/UPDATE trigger. TG_ARGV[0] = source column (e.g. 'name_en').
create or replace function public.ensure_unique_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base      text;
  candidate text;
  n         integer := 1;
  taken     boolean;
begin
  if new.slug is null or btrim(new.slug) = '' then
    base := public.slugify(to_jsonb(new) ->> tg_argv[0]);
  else
    base := public.slugify(new.slug);
  end if;

  if base is null or base = '' then
    base := left(replace(new.id::text, '-', ''), 8);
  end if;
  base := left(base, 100);
  base := btrim(base, '-');
  candidate := base;

  loop
    execute format('select exists (select 1 from %I.%I where slug = $1 and id <> $2)',
                   tg_table_schema, tg_table_name)
      into taken using candidate, new.id;
    exit when not taken;
    n := n + 1;
    candidate := base || '-' || n;
  end loop;

  new.slug := candidate;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keep products.cover_image_url = first image (by sort_order)
-- -----------------------------------------------------------------------------
create or replace function public.sync_product_cover()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid;
begin
  pid := coalesce(new.product_id, old.product_id);
  update public.products p
     set cover_image_url = (
       select pi.url from public.product_images pi
        where pi.product_id = pid
        order by pi.sort_order, pi.created_at
        limit 1)
   where p.id = pid;
  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products p
       set cover_image_url = (
         select pi.url from public.product_images pi
          where pi.product_id = old.product_id
          order by pi.sort_order, pi.created_at
          limit 1)
     where p.id = old.product_id;
  end if;
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Price history
-- -----------------------------------------------------------------------------
create or replace function public.record_price_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.product_price_history (product_id, original_price, discounted_price, currency, source)
  values (new.id, new.original_price, new.discounted_price, new.currency,
          case when new.source_type in ('feed', 'api') then new.source_type else 'admin' end);
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Counter caches for views / clicks
-- -----------------------------------------------------------------------------
create or replace function public.bump_product_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'product_views' then
    update public.products set view_count = view_count + 1 where id = new.product_id;
  else
    update public.products set click_count = click_count + 1 where id = new.product_id;
  end if;
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public visibility helper (used by RLS on child tables)
-- -----------------------------------------------------------------------------
create or replace function public.is_product_public(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.products p
      left join public.brands b on b.id = p.brand_id
     where p.id = p_product_id
       and p.status in ('active', 'expired')
       and (p.brand_id is null or b.is_active)
  );
$$;

revoke all on function public.is_product_public(uuid) from public;
grant execute on function public.is_product_public(uuid) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Tracking RPCs (the only way anonymous visitors can write tracking rows)
-- -----------------------------------------------------------------------------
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
  v_brand uuid;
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

  -- Same visitor viewing the same product within 30 minutes counts once.
  if exists (
    select 1 from public.product_views v
     where v.session_id = p_session_id
       and v.product_id = p_product_id
       and v.created_at > now() - interval '30 minutes'
  ) then
    return false;
  end if;

  insert into public.product_views (product_id, brand_id, session_id, referrer, locale)
  values (p_product_id, v_brand, p_session_id, left(p_referrer, 500),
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

  if p_session_id is not null
     and char_length(p_session_id) between 8 and 64
     and not exists (
       select 1 from public.external_clicks c
        where c.session_id = p_session_id
          and c.product_id = p_product_id
          and c.created_at > now() - interval '5 minutes')
  then
    insert into public.external_clicks (product_id, brand_id, session_id, destination_url, link_type, referrer)
    values (p_product_id, v_product.brand_id, p_session_id, v_url, v_type, left(p_referrer, 500));
  end if;

  return v_url;
end;
$$;

revoke all on function public.track_product_view(uuid, text, text, text) from public;
revoke all on function public.track_external_click(uuid, text, text) from public;
grant execute on function public.track_product_view(uuid, text, text, text) to anon, authenticated;
grant execute on function public.track_external_click(uuid, text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Newsletter
-- -----------------------------------------------------------------------------
create or replace function public.subscribe_newsletter(p_email text, p_locale text default 'en')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  insert into public.newsletter_subscribers (email, locale)
  values (v_email, case when p_locale in ('en', 'ar') then p_locale else 'en' end)
  on conflict ((lower(email))) do nothing;
  if found then return 'subscribed'; end if;
  return 'exists';
end;
$$;

revoke all on function public.subscribe_newsletter(text, text) from public;
grant execute on function public.subscribe_newsletter(text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Public catalog counts (live deals per brand / category)
-- -----------------------------------------------------------------------------
create or replace function public.get_catalog_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with live as (
    select p.brand_id, p.category_id, p.discount_percentage
      from public.products p
      left join public.brands b on b.id = p.brand_id
     where p.status = 'active'
       and p.is_available
       and (p.deal_starts_at is null or p.deal_starts_at <= now())
       and (p.deal_expires_at is null or p.deal_expires_at > now())
       and (p.brand_id is null or b.is_active)
  )
  select jsonb_build_object(
    'total', (select count(*) from live),
    'brands', coalesce((
      select jsonb_object_agg(brand_id, jsonb_build_object('count', c, 'max_discount', m))
        from (select brand_id, count(*) c, max(discount_percentage) m
                from live where brand_id is not null group by brand_id) s), '{}'::jsonb),
    'categories', coalesce((
      select jsonb_object_agg(category_id, jsonb_build_object('count', c, 'max_discount', m))
        from (select category_id, count(*) c, max(discount_percentage) m
                from live where category_id is not null group by category_id) s), '{}'::jsonb)
  );
$$;

revoke all on function public.get_catalog_counts() from public;
grant execute on function public.get_catalog_counts() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Deal expiry: flips active → expired once deal_expires_at passes.
-- Called by pg_cron (06_cron.sql) and by admins from the dashboard.
-- Public listings also filter by deal_expires_at, so expiry is instant for visitors.
-- -----------------------------------------------------------------------------
create or replace function public.expire_deals()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  update public.products
     set status = 'expired'
   where status = 'active'
     and deal_expires_at is not null
     and deal_expires_at <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.expire_deals() from public, anon;
grant execute on function public.expire_deals() to authenticated;

-- -----------------------------------------------------------------------------
-- Admin dashboard statistics
-- -----------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days  integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_since timestamptz := date_trunc('day', now()) - make_interval(days => v_days - 1);
  result  jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'totals', jsonb_build_object(
      'products',      (select count(*) from public.products),
      'brands',        (select count(*) from public.brands),
      'categories',    (select count(*) from public.categories),
      'active_deals',  (select count(*) from public.products p
                         where p.status = 'active'
                           and (p.deal_expires_at is null or p.deal_expires_at > now())),
      'expired_deals', (select count(*) from public.products p
                         where p.status = 'expired'
                            or (p.status = 'active' and p.deal_expires_at <= now())),
      'inactive',      (select count(*) from public.products p where p.status in ('inactive', 'draft')),
      'views',         (select count(*) from public.product_views),
      'clicks',        (select count(*) from public.external_clicks),
      'views_period',  (select count(*) from public.product_views v where v.created_at >= v_since),
      'clicks_period', (select count(*) from public.external_clicks c where c.created_at >= v_since),
      'subscribers',   (select count(*) from public.newsletter_subscribers)
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'views', coalesce(v.n, 0), 'clicks', coalesce(c.n, 0)) order by d), '[]'::jsonb)
        from generate_series(v_since, date_trunc('day', now()), interval '1 day') d
        left join (select date_trunc('day', created_at) as dday, count(*) as n from public.product_views
                    where created_at >= v_since group by 1) v on v.dday = d
        left join (select date_trunc('day', created_at) as dday, count(*) as n from public.external_clicks
                    where created_at >= v_since group by 1) c on c.dday = d
    ),
    'top_viewed', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select p.id, p.slug, p.name_en, p.name_ar, p.cover_image_url, p.view_count views, p.click_count clicks,
               b.name_en brand_en, b.name_ar brand_ar
          from public.products p left join public.brands b on b.id = p.brand_id
         where p.view_count > 0
         order by p.view_count desc, p.click_count desc limit 8) t
    ),
    'top_clicked', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select p.id, p.slug, p.name_en, p.name_ar, p.cover_image_url, p.view_count views, p.click_count clicks,
               b.name_en brand_en, b.name_ar brand_ar
          from public.products p left join public.brands b on b.id = p.brand_id
         where p.click_count > 0
         order by p.click_count desc, p.view_count desc limit 8) t
    ),
    'top_brands', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select b.id, b.slug, b.name_en, b.name_ar, b.logo_url,
               coalesce(sum(p.view_count), 0)::bigint views,
               coalesce(sum(p.click_count), 0)::bigint clicks,
               count(p.id) products
          from public.brands b left join public.products p on p.brand_id = b.id
         group by b.id
         having coalesce(sum(p.view_count), 0) + coalesce(sum(p.click_count), 0) > 0
         order by coalesce(sum(p.click_count), 0) * 5 + coalesce(sum(p.view_count), 0) desc
         limit 8) t
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_dashboard_stats(integer) from public, anon;
grant execute on function public.admin_dashboard_stats(integer) to authenticated;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------
drop trigger if exists brands_updated_at on public.brands;
create trigger brands_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

drop trigger if exists categories_updated_at on public.categories;
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists integrations_updated_at on public.integrations;
create trigger integrations_updated_at before update on public.integrations
  for each row execute function public.set_updated_at();

drop trigger if exists promotions_updated_at on public.promotions;
create trigger promotions_updated_at before update on public.promotions
  for each row execute function public.set_updated_at();

drop trigger if exists products_before_update on public.products;
create trigger products_before_update before update on public.products
  for each row execute function public.products_before_update();

drop trigger if exists brands_slug on public.brands;
create trigger brands_slug before insert or update of slug, name_en on public.brands
  for each row execute function public.ensure_unique_slug('name_en');

drop trigger if exists categories_slug on public.categories;
create trigger categories_slug before insert or update of slug, name_en on public.categories
  for each row execute function public.ensure_unique_slug('name_en');

drop trigger if exists products_slug on public.products;
create trigger products_slug before insert or update of slug on public.products
  for each row execute function public.ensure_unique_slug('name_en');

drop trigger if exists product_images_cover on public.product_images;
create trigger product_images_cover after insert or update or delete on public.product_images
  for each row execute function public.sync_product_cover();

drop trigger if exists products_price_history_ins on public.products;
create trigger products_price_history_ins after insert on public.products
  for each row execute function public.record_price_history();

drop trigger if exists products_price_history_upd on public.products;
create trigger products_price_history_upd after update of original_price, discounted_price, currency on public.products
  for each row
  when (old.original_price is distinct from new.original_price
        or old.discounted_price is distinct from new.discounted_price
        or old.currency is distinct from new.currency)
  execute function public.record_price_history();

drop trigger if exists product_views_counter on public.product_views;
create trigger product_views_counter after insert on public.product_views
  for each row execute function public.bump_product_counter();

drop trigger if exists external_clicks_counter on public.external_clicks;
create trigger external_clicks_counter after insert on public.external_clicks
  for each row execute function public.bump_product_counter();

-- Trigger functions must not be callable through the API.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.products_before_update() from public, anon, authenticated;
revoke all on function public.ensure_unique_slug() from public, anon, authenticated;
revoke all on function public.sync_product_cover() from public, anon, authenticated;
revoke all on function public.record_price_history() from public, anon, authenticated;
revoke all on function public.bump_product_counter() from public, anon, authenticated;
