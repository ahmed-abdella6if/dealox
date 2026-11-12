-- =============================================================================
-- dealox · 01 · SCHEMA
-- Tables, relationships, constraints, defaults and indexes.
-- Run order: 01_schema → 02_functions_triggers → 03_rls_policies → 04_storage
--            → 05_seed → 06_cron → (optional) 07_demo_products
-- Safe to run on a fresh Supabase project (Postgres 15+).
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Admin users: which auth.users may manage the platform.
-- Rows are created from the SQL editor only (no API write access).
-- -----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  role         text not null default 'admin' check (role in ('owner', 'admin', 'editor')),
  display_name text,
  created_at   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Brands
-- -----------------------------------------------------------------------------
create table if not exists public.brands (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique
                    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  name_en         text not null check (char_length(btrim(name_en)) between 1 and 120),
  name_ar         text check (name_ar is null or char_length(name_ar) <= 120),
  description_en  text check (description_en is null or char_length(description_en) <= 5000),
  description_ar  text check (description_ar is null or char_length(description_ar) <= 5000),
  logo_url        text check (logo_url is null or logo_url ~* '^https?://'),
  cover_image_url text check (cover_image_url is null or cover_image_url ~* '^https?://'),
  website_url     text check (website_url is null or website_url ~* '^https?://'),
  -- hostnames used by the URL importer to auto-detect the brand, e.g. {zara.com}
  domains         text[] not null default '{}',
  is_active       boolean not null default true,
  is_featured     boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists brands_active_sort_idx on public.brands (is_active, sort_order, name_en);
create index if not exists brands_domains_idx on public.brands using gin (domains);

-- -----------------------------------------------------------------------------
-- Categories (parent_id allows future sub-categories)
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id             uuid primary key default gen_random_uuid(),
  parent_id      uuid references public.categories (id) on delete set null,
  slug           text not null unique
                   check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  name_en        text not null check (char_length(btrim(name_en)) between 1 and 120),
  name_ar        text check (name_ar is null or char_length(name_ar) <= 120),
  description_en text check (description_en is null or char_length(description_en) <= 5000),
  description_ar text check (description_ar is null or char_length(description_ar) <= 5000),
  icon           text check (icon is null or char_length(icon) <= 40),
  image_url      text check (image_url is null or image_url ~* '^https?://'),
  is_active      boolean not null default true,
  is_featured    boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);

create index if not exists categories_active_sort_idx on public.categories (is_active, sort_order);
create index if not exists categories_parent_idx on public.categories (parent_id);

-- -----------------------------------------------------------------------------
-- Integrations (future affiliate networks, product feeds, official APIs).
-- Secrets are NEVER stored here: secret_ref names an Edge Function secret.
-- -----------------------------------------------------------------------------
create table if not exists public.integrations (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  provider         text,                         -- e.g. 'awin', 'cj', 'impact', 'admitad', 'custom'
  type             text not null check (type in ('affiliate_network', 'product_feed', 'official_api', 'data_provider')),
  brand_id         uuid references public.brands (id) on delete cascade,
  base_url         text check (base_url is null or base_url ~* '^https?://'),
  feed_url         text check (feed_url is null or feed_url ~* '^https?://'),
  config           jsonb not null default '{}'::jsonb,
  secret_ref       text,
  is_active        boolean not null default false,
  sync_schedule    text,                         -- cron expression, e.g. '0 */6 * * *'
  last_synced_at   timestamptz,
  last_sync_status text check (last_sync_status is null or last_sync_status in ('success', 'partial', 'failed')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists integrations_brand_idx on public.integrations (brand_id);

create table if not exists public.sync_runs (
  id              bigint generated always as identity primary key,
  integration_id  uuid not null references public.integrations (id) on delete cascade,
  status          text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  items_processed integer not null default 0,
  items_updated   integer not null default 0,
  items_hidden    integer not null default 0,
  items_failed    integer not null default 0,
  error_message   text,
  log             jsonb not null default '[]'::jsonb
);

create index if not exists sync_runs_integration_idx on public.sync_runs (integration_id, started_at desc);

-- -----------------------------------------------------------------------------
-- Products / deals
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique
                            check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 160),
  brand_id                uuid references public.brands (id) on delete set null,
  category_id             uuid references public.categories (id) on delete set null,

  name_en                 text not null check (char_length(btrim(name_en)) between 1 and 250),
  name_ar                 text check (name_ar is null or char_length(name_ar) <= 250),
  description_en          text check (description_en is null or char_length(description_en) <= 20000),
  description_ar          text check (description_ar is null or char_length(description_ar) <= 20000),

  currency                text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  original_price          numeric(12, 2) not null check (original_price > 0),
  discounted_price        numeric(12, 2)
                            check (discounted_price is null or (discounted_price >= 0 and discounted_price <= original_price)),
  -- ((original - discounted) / original) * 100, always computed by the database
  discount_percentage     integer generated always as (
                            case when discounted_price is null then 0
                                 else round(((original_price - discounted_price) / original_price) * 100)::integer
                            end) stored,
  effective_price         numeric(12, 2) generated always as (coalesce(discounted_price, original_price)) stored,

  cover_image_url         text,                  -- maintained by trigger from product_images
  sku                     text check (sku is null or char_length(sku) <= 120),
  external_id             text check (external_id is null or char_length(external_id) <= 200),

  -- URL separation (see docs): source = imported from, destination = where Shop Now goes,
  -- affiliate = future tracking link (takes priority once set).
  product_source_url      text check (product_source_url is null or product_source_url ~* '^https?://'),
  product_destination_url text check (product_destination_url is null or product_destination_url ~* '^https?://'),
  affiliate_url           text check (affiliate_url is null or affiliate_url ~* '^https?://'),

  status                  text not null default 'active' check (status in ('draft', 'active', 'inactive', 'expired')),
  is_featured             boolean not null default false,
  is_available            boolean not null default true,
  is_own_product          boolean not null default false,
  deal_starts_at          timestamptz,
  deal_expires_at         timestamptz,

  source_type             text not null default 'manual'
                            check (source_type in ('manual', 'url_import', 'feed', 'api', 'brand_portal')),
  integration_id          uuid references public.integrations (id) on delete set null,
  last_synced_at          timestamptz,
  sync_metadata           jsonb not null default '{}'::jsonb,

  view_count              integer not null default 0,
  click_count             integer not null default 0,
  popularity_score        integer generated always as (view_count + click_count * 5) stored,

  created_by              uuid references auth.users (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  check (deal_expires_at is null or deal_starts_at is null or deal_expires_at > deal_starts_at)
);

create index if not exists products_status_created_idx on public.products (status, created_at desc);
create index if not exists products_brand_idx on public.products (brand_id, status);
create index if not exists products_category_idx on public.products (category_id, status);
create index if not exists products_discount_idx on public.products (discount_percentage desc);
create index if not exists products_popularity_idx on public.products (popularity_score desc);
create index if not exists products_price_idx on public.products (effective_price);
create index if not exists products_expires_idx on public.products (deal_expires_at) where deal_expires_at is not null;
create index if not exists products_featured_idx on public.products (is_featured) where is_featured;
create index if not exists products_name_en_trgm on public.products using gin (name_en extensions.gin_trgm_ops);
create index if not exists products_name_ar_trgm on public.products using gin (name_ar extensions.gin_trgm_ops);
create unique index if not exists products_integration_external_uidx
  on public.products (integration_id, external_id)
  where integration_id is not null and external_id is not null;

-- -----------------------------------------------------------------------------
-- Product images / sizes / colors
-- -----------------------------------------------------------------------------
create table if not exists public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  url          text not null check (url ~* '^https?://'),
  storage_path text,                              -- set when the file lives in Supabase Storage
  alt_en       text,
  alt_ar       text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists product_images_product_idx on public.product_images (product_id, sort_order);

create table if not exists public.product_sizes (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 40),
  is_available boolean not null default true,
  sort_order   integer not null default 0,
  unique (product_id, label)
);
create index if not exists product_sizes_product_idx on public.product_sizes (product_id, sort_order);

create table if not exists public.product_colors (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name_en    text not null check (char_length(btrim(name_en)) between 1 and 60),
  name_ar    text check (name_ar is null or char_length(name_ar) <= 60),
  hex        text check (hex is null or hex ~* '^#[0-9a-f]{6}$'),
  image_url  text check (image_url is null or image_url ~* '^https?://'),
  sort_order integer not null default 0
);
create index if not exists product_colors_product_idx on public.product_colors (product_id, sort_order);

-- -----------------------------------------------------------------------------
-- Price history (feeds future price-drop alerts and sync auditing)
-- -----------------------------------------------------------------------------
create table if not exists public.product_price_history (
  id               bigint generated always as identity primary key,
  product_id       uuid not null references public.products (id) on delete cascade,
  original_price   numeric(12, 2) not null,
  discounted_price numeric(12, 2),
  currency         text not null,
  source           text not null default 'admin',
  recorded_at      timestamptz not null default now()
);
create index if not exists price_history_product_idx on public.product_price_history (product_id, recorded_at desc);

-- -----------------------------------------------------------------------------
-- Tracking: product views and external (Shop Now) clicks — separate metrics.
-- Inserted only through SECURITY DEFINER RPCs with de-duplication.
-- -----------------------------------------------------------------------------
create table if not exists public.product_views (
  id         bigint generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  brand_id   uuid references public.brands (id) on delete set null,
  session_id text not null check (char_length(session_id) between 8 and 64),
  referrer   text check (referrer is null or char_length(referrer) <= 500),
  locale     text check (locale is null or locale in ('en', 'ar')),
  created_at timestamptz not null default now()
);
create index if not exists product_views_product_idx on public.product_views (product_id, created_at desc);
create index if not exists product_views_created_idx on public.product_views (created_at desc);
create index if not exists product_views_dedupe_idx on public.product_views (session_id, product_id, created_at desc);
create index if not exists product_views_brand_idx on public.product_views (brand_id, created_at desc);

create table if not exists public.external_clicks (
  id              bigint generated always as identity primary key,
  product_id      uuid not null references public.products (id) on delete cascade,
  brand_id        uuid references public.brands (id) on delete set null,
  session_id      text not null check (char_length(session_id) between 8 and 64),
  destination_url text not null,
  link_type       text not null check (link_type in ('affiliate', 'destination', 'source')),
  referrer        text check (referrer is null or char_length(referrer) <= 500),
  created_at      timestamptz not null default now()
);
create index if not exists external_clicks_product_idx on public.external_clicks (product_id, created_at desc);
create index if not exists external_clicks_created_idx on public.external_clicks (created_at desc);
create index if not exists external_clicks_dedupe_idx on public.external_clicks (session_id, product_id, created_at desc);
create index if not exists external_clicks_brand_idx on public.external_clicks (brand_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Promotions: hero banners and seasonal campaigns shown on the homepage
-- -----------------------------------------------------------------------------
create table if not exists public.promotions (
  id             uuid primary key default gen_random_uuid(),
  placement      text not null default 'hero' check (placement in ('hero', 'seasonal')),
  title_en       text not null check (char_length(btrim(title_en)) between 1 and 160),
  title_ar       text check (title_ar is null or char_length(title_ar) <= 160),
  subtitle_en    text check (subtitle_en is null or char_length(subtitle_en) <= 400),
  subtitle_ar    text check (subtitle_ar is null or char_length(subtitle_ar) <= 400),
  eyebrow_en     text check (eyebrow_en is null or char_length(eyebrow_en) <= 80),
  eyebrow_ar     text check (eyebrow_ar is null or char_length(eyebrow_ar) <= 80),
  cta_label_en   text check (cta_label_en is null or char_length(cta_label_en) <= 60),
  cta_label_ar   text check (cta_label_ar is null or char_length(cta_label_ar) <= 60),
  -- internal path ("/best-discounts") or absolute URL
  link_url       text check (link_url is null or link_url ~* '^(https?://|/)'),
  image_url      text check (image_url is null or image_url ~* '^https?://'),
  is_active      boolean not null default true,
  starts_at      timestamptz,
  ends_at        timestamptz,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists promotions_placement_idx on public.promotions (placement, is_active, sort_order);

-- -----------------------------------------------------------------------------
-- Newsletter / future notification subscribers
-- -----------------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  locale      text not null default 'en' check (locale in ('en', 'ar')),
  channel     text not null default 'email' check (channel in ('email', 'push', 'whatsapp')),
  preferences jsonb not null default '{}'::jsonb,   -- future: followed brands/categories
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists newsletter_email_uidx on public.newsletter_subscribers (lower(email));
