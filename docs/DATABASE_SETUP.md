# dealox — Supabase Database Setup Guide

All SQL lives in `supabase/migrations/`. Every file is plain PostgreSQL that runs
as-is in the **Supabase SQL Editor**, and every file is safe to re-run.

> The project `ddvhhnrjdqqelnznsuon` has **already been set up** with all twenty-two files.
> Follow this guide for a new environment (staging, a fresh project, a teammate's copy).

## Execution order

| # | File | What it does |
|---|------|--------------|
| 1 | `20261111000001_schema.sql` | Tables, foreign keys, primary keys, defaults, CHECK constraints, indexes (incl. trigram search indexes) |
| 2 | `20261111000002_functions_triggers.sql` | `is_admin()`, slug generation, `updated_at`, cover-image sync, price history, view/click counters, tracking RPCs, newsletter RPC, catalog counts, `expire_deals()`, `admin_dashboard_stats()` |
| 3 | `20261111000003_rls_policies.sql` | Row Level Security on every table (public read of published data; admin-only writes) |
| 4 | `20261111000004_storage.sql` | Public-read `media` bucket (5 MB, images only) + admin-only upload/update/delete policies |
| 5 | `20261111000005_seed.sql` | 7 initial categories (EN/AR), 8 starter brands, 5 homepage promotions |
| 6 | `20261111000006_cron.sql` | `pg_cron` job that marks expired deals every 10 minutes |
| 7 | `20261111000007_demo_products.sql` | **Optional** 19 demo deals (flagged `demo`) |
| 8 | `20261111000008_live_products_view.sql` | `live_products` view — the single definition of a live deal used by public listings |
| 9 | `20261111000009_admin_save_product.sql` | `admin_save_product()` — atomic save of product + images + sizes + colours |
| 10 | `20261112000010_translation_cache.sql` | Admin-only `translation_cache` table so a product's text is machine-translated only once |
| 11 | `20261113000011_security_hardening.sql` | Anti-inflation for view/click tracking (hashed, daily-rotating network id + hourly caps), removes unused visitor write privileges, blocks protocol-relative promotion links |
| 12 | `20261113000012_tracking_privacy_and_grants.sql` | Network fingerprint from `cf-connecting-ip` only (IPv6 grouped by /64), hourly purge of fingerprints older than 48 h, removes TRUNCATE from API roles |
| 13 | `20261114000013_own_products_orders.sql` | Own (dealox-sold) products: `stock_quantity`; `orders` + `order_items` (guest checkout, Cash on Delivery, product snapshots); `place_order()` with server-side prices, stock locks, idempotency and rate limit; `admin_update_order()` (restock on cancel); `admin_orders_summary()` |
| 14 | `20261115000014_returns.sql` | Returns, refunds & exchanges: `return_requests` + `return_request_items`, `orders.delivered_at`; `return_lookup()` / `submit_return_request()` (order number + mobile, 14/30-day windows, quantity caps, idempotency, rate limits); private `return-photos` bucket (max 5 photos per request, admin-only viewing); `admin_update_return()` (refund amount ≤ order total) and `admin_returns_summary()` |
| 15 | `20261116000015_gender_subcategories.sql` | Men / Women / Kids subcategories: `categories.gender`, one per gender per parent, nine children under Accessories, Fashion & Clothing and Shoes & Bags; `get_catalog_counts()` adds subcategory counts to the parent |
| 16 | `20261116000016_dealox_brand_and_return_windows.sql` | Adds the **Dealox** house brand and assigns brand-less own products to it; return windows shortened to 3 days (any reason) / 7 days (defects) |
| 17 | `20261118000017_offers_buy_x_get_y.sql` | **Offers** (Buy X Get Y): `offers` table (admin-managed, live ones public), `offer_discounts()` / `quote_cart()` (server-side discount calculation), `place_order()` now stores `orders.discount_total` + `orders.offers` and per-item `order_items.discount_amount` / `offer_id`; `admin_offer_stats()` |
| 18 | `20261118000018_offers_affiliate_labels.sql` | `offers.include_affiliate`: an offer can also be shown (as a label only) on affiliate products |
| 19 | `20261121000019_order_item_variants.sql` | Color & size on orders: `order_items.color_name_en/ar` + `size_label`; `place_order()` requires a valid color / available size when the product has them (stock, limits and offers still per product); `return_lookup()` shows them |
| 20 | `20261206000020_offers_by_brand.sql` | Offers can apply to **whole brands** (`offers.brand_ids`, `applies_to = 'brands'`, `live_offer_for()`); one-off cleanup of marketplace page titles / SEO descriptions in product names and descriptions (EN + AR) |
| 21 | `20261208000021_site_settings.sql` | `site_settings` (key + EN/AR text, public read, admin write); first setting `hero_line` = the home page slogan (empty = default text) |
| 22 | `20261215000022_brand_affiliate_codes.sql` | `brands.affiliate_code`: parameters (`tag=…`) or a deep link with `{url}`, added to shop links by matching `brands.domains`; sets Amazon's `tag=dealoxeg-21` |

Files 2–9 depend on file 1; 3, 4, 7, 8, 9 depend on 2 (`is_admin()`, triggers). Run them in numeric order.

## Where to paste them

1. Open <https://supabase.com/dashboard> → your project.
2. Left sidebar → **SQL Editor** → **New query**.
3. Open file 1, copy everything, paste, click **Run** (or Ctrl/Cmd + Enter). Wait for “Success. No rows returned”.
4. Repeat for files 2 → 9 in order (new query each time, or replace the contents).
5. If file 6 fails with *extension "pg_cron" is not available*: **Database → Extensions → pg_cron → Enable**, then re-run file 6.

### Alternative: Supabase CLI

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
```

```bash
npx supabase db push
```

## Create your admin account

Admins are ordinary Supabase Auth users listed in `public.admin_users`. There is **no** public sign-up and no API write access to `admin_users`, so admins can only be added from the SQL editor.

1. **Authentication → Users → Add user → Create new user**: enter your email and a strong password, tick **Auto Confirm User**.
2. SQL Editor:

```sql
insert into public.admin_users (user_id, role, display_name)
select id, 'owner', 'Your Name' from auth.users where email = 'you@example.com'
on conflict (user_id) do nothing;
```

3. Sign in at `/admin/login`.

To remove an admin: `delete from public.admin_users where user_id = (select id from auth.users where email = '...');`

A local test admin (`admin@dealox.test`) was created during development; its password is in
`.admin-credentials.local.txt` (git-ignored). Delete it before launch:

```sql
delete from auth.users where email = 'admin@dealox.test';
```

## Deploy the Edge Functions

| Function | Purpose | JWT |
|---|---|---|
| `import-product` | Server-side product URL importer + image copier (admin only) | verified |
| `sitemap` | Live `sitemap.xml` | public |
| `csp-report` | Receives Content-Security-Policy violation reports and logs a sanitised line (nothing stored) | public |
| `translate-product` | Arabic ⇄ English product translation (Gemini free tier, DeepL backup), admin only | verified |

```bash
npx supabase functions deploy import-product --project-ref YOUR_PROJECT_REF
```

```bash
npx supabase functions deploy sitemap --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

```bash
npx supabase functions deploy translate-product --project-ref YOUR_PROJECT_REF
```

### Free Arabic translation (Gemini)

1. Create a free API key at <https://aistudio.google.com> → **Get API key** (no credit card needed).
2. Store it as a secret (run it yourself; never put it in `.env` or frontend code):

```bash
npx supabase secrets set GEMINI_API_KEY=your-key --project-ref YOUR_PROJECT_REF
```

Optional secrets:

| Secret | Default | Purpose |
|---|---|---|
| `GEMINI_MODEL` | `gemini-2.5-flash`, falling back to `gemini-flash-latest` | Pin a specific Gemini model |
| `TRANSLATION_PROVIDER` | `gemini` | Set to `deepl` to switch provider without code changes |
| `DEEPL_API_KEY` | — | DeepL API Free key (ends in `:fx`), used when the provider is `deepl` |

Until a key is set, the editor shows *"Arabic translation is not set up yet"* and keeps your text unchanged. Gemini's free tier has per-minute and daily limits; hitting them shows *"free-tier limit reached — retry"*. Cached translations never count against the limits. On the free tier Google may use submitted text to improve its products, which is fine for public product copy.

Optional secret so sitemap links use your domain:

```bash
npx supabase secrets set SITE_URL=https://your-domain.com --project-ref YOUR_PROJECT_REF
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically inside Edge Functions. The service-role key is used **only** there (to write copied images), never in the frontend.

## Verify the setup

Run in the SQL Editor:

```sql
-- every public table has RLS on
select relname, relrowsecurity from pg_class
 where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1;

-- seed data
select (select count(*) from categories) categories, (select count(*) from brands) brands;

-- cron job
select jobname, schedule from cron.job;

-- discount is computed by the database
select name_en, original_price, discounted_price, discount_percentage from products limit 5;
```

These were verified on the live project during development:

* anonymous `insert` into `products` → rejected by RLS
* anonymous call to `admin_save_product` / `expire_deals` / `admin_dashboard_stats` → permission denied
* anonymous upload to the `media` bucket → rejected; admin upload → allowed; public URL → readable
* deactivated product → invisible to anonymous visitors
* views and Shop Now clicks recorded once per visitor (30-minute / 5-minute de-duplication)

## Data model

```
brands 1─* products *─1 categories (self-referencing parent_id)
products 1─* product_images | product_sizes | product_colors
products 1─* product_views   (separate metric)
products 1─* external_clicks (separate metric)
products 1─* product_price_history
integrations 1─* sync_runs ;  integrations 1─* products (future feeds/APIs)
admin_users 1─1 auth.users
promotions, newsletter_subscribers
```

Key product fields:

* `product_source_url`: the page the product was imported from.
* `product_destination_url`: where **Shop Now** sends the customer.
* `affiliate_url`: a future tracking link. When set, it takes priority.
* Redirect order: `affiliate_url` → `product_destination_url` → `product_source_url`.
* `discount_percentage`: a generated column, `round((original − discounted) / original × 100)`.
* `status`: `draft | active | inactive | expired`. A deal is *live* when it is active, available, started and not past `deal_expires_at`.
* `source_type`: `manual | url_import | feed | api | brand_portal`. The `integration_id` and `external_id` fields (unique per integration) and `last_synced_at` are ready for future feed syncs.

## Security advisor notes

Supabase’s advisor lists the public RPCs (`track_product_view`, `track_external_click`, `subscribe_newsletter`, `get_catalog_counts`, `is_admin`, `is_product_public`) as “SECURITY DEFINER executable by anon”. This is intentional: visitors must be able to call them, and each one validates its input and writes only one tightly-scoped row. Admin RPCs check `is_admin()` internally.

Recommended in the dashboard: **Authentication → Providers → Email → enable “Leaked password protection”**.
