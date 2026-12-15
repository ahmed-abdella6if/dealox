# dealox — Deals & Affiliate Shopping Platform

A bilingual (English / Arabic, LTR / RTL) deals discovery platform. Shoppers browse deals from many brands, compare original and discounted prices, and are redirected to the brand’s own product page to buy. There is **no cart, checkout or payment** by design.

**Stack:** React 18 + Vite 5 + Tailwind CSS 3 · Supabase (PostgreSQL, Auth, Storage, Edge Functions, pg_cron) · deploys to Vercel.

## Quick start

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API; the publishable/anon key is browser-safe). Then:

```bash
npm run dev
```

* Storefront: http://localhost:5173
* Admin: http://localhost:5173/admin/login

Database setup, admin accounts and Edge Function deployment: see **[docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md)**.

## Environment variables

| Variable | Required | Where | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | yes | frontend | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | frontend | Publishable / anon key (RLS-protected) |
| `VITE_SITE_URL` | yes in prod | frontend | Canonical URL for SEO, sharing, structured data |
| `VITE_GA_MEASUREMENT_ID` | optional | frontend | Google Analytics 4 (`G-…`). **Also add** `https://www.googletagmanager.com` to `script-src` and `https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com` to `connect-src` in the CSP in `vercel.json`, otherwise Analytics is blocked. |
| `VITE_GOOGLE_SITE_VERIFICATION` | optional | frontend | Search Console HTML-tag token, injected into `<head>` at build |
| `VITE_SOCIAL_FACEBOOK` / `_INSTAGRAM` / `_TIKTOK` | optional | frontend | Footer social links |
| `SITE_URL` | optional | Edge Function secret | Domain used inside `sitemap.xml` |
| `GEMINI_API_KEY` | for translation | Edge Function secret | Free Google AI Studio key for Arabic translation |
| `GEMINI_MODEL` / `TRANSLATION_PROVIDER` / `DEEPL_API_KEY` | optional | Edge Function secrets | Pin the model, or switch to DeepL Free |

Never put the service-role / secret key in a `VITE_` variable.

## Deploy to Vercel

1. Import the repository in Vercel (framework: **Vite**, build `npm run build`, output `dist`).
2. Add the `VITE_*` environment variables.
3. In `vercel.json`, the `/sitemap.xml` rewrite points at the `sitemap` Edge Function. If you use a different Supabase project, update the project ref there. Also update the `Sitemap:` line in `public/robots.txt` to your domain.
4. Supabase → Authentication → URL Configuration: add your production URL.

## Features

### Storefront

* **Pages:** Home, All Deals, Brands, Categories, New Deals, Best Discounts, Popular Deals, a page per brand, a page per category, a page per product, Search, and 404.
* **Homepage:** a hero carousel (managed from Promotions), a best-discount spotlight, live stats, featured brands, trending deals, categories, best discounts, seasonal promotions, new deals, most popular, a scrolling brand strip, recently added deals with category tabs, how it works, and the newsletter signup.
* **Filtering:** by brand, category, minimum discount and price range, with six sort orders. Filter state is kept in the URL, results load more on demand, and mobile uses a bottom-sheet filter panel.
* **Product page:** image gallery, prices, savings, an expiry countdown, sizes, colours, product details, a "Go to {Brand}" button, Product and Breadcrumb JSON-LD, share buttons and related deals. It also has a sticky buy bar on mobile and an expired-deal notice.
* **Shop Now:** sends shoppers to the affiliate, destination or source URL, in that order. Links open in a new tab with `rel="nofollow sponsored"`, and each click is tracked with a keepalive request.
* **Languages:** full English and Arabic translations with `dir="rtl"`, logical (start/end) spacing and mirrored icons. Arabic uses the IBM Plex Sans Arabic font, and `?lang=ar` / `?lang=en` deep links work.
* **SEO:** per-page titles and descriptions, canonical and hreflang tags, Open Graph and Twitter tags, a live `sitemap.xml`, `robots.txt`, GA4 and Search Console support.
* **Sharing:** Facebook and WhatsApp share links. Instagram and TikTok have no web share URL, so they use the native share sheet, or copy the link and tell the shopper to paste it.
* **States:** loading skeletons, empty states and error states with retry.

### Admin (`/admin`)

* **Dashboard:** totals, active and expired deals, views, clicks, click-through rate and subscribers. It also shows a views-vs-clicks chart (7, 30 or 90 days), most viewed products, most clicked products and top brands.
* **Products:** a table with search, filters, column sorting, pagination, edit, preview, activate/deactivate and delete.
* **Add product (import from URL):** paste a product link and the server reads JSON-LD, Shopify product JSON, microdata and Open Graph data. The brand is detected from its domain or name, and every field can be edited before saving. If the store blocks reading, you see an honest error and can continue manually without losing the URL.
* **Add product (manual):** bilingual name and description, image upload, add-by-URL, reorder, cover image and remove. You can also copy external images into storage, add sizes and colours, set the source, destination and affiliate URLs, choose start and expiry dates, and pick a status. Brands and categories can be created inline.
* **Deals:** Live, Scheduled, Expired and Inactive tabs. Edit the expiry inline, extend by 7 days, remove the expiry, activate/deactivate, or run the expiry check now.
* **Brands, Categories, Promotions:** full create, edit and delete with Storage uploads and EN/AR fields.
* **Subscribers:** list, delete and export to CSV.
* The admin dashboard is fully bilingual and RTL-aware.

## Project structure

```
src/
  admin/            dashboard (code-split; visitors never download it)
    components/     ui kit, ImageManager, BrandForm, CategoryForm
    pages/          Dashboard, Products, ProductEditor, Deals, Brands, Categories, Promotions, Subscribers, Login
    api.js auth.jsx AdminApp.jsx AdminLayout.jsx
  components/       layout (Header, Footer), product (cards, listing, share), home, ui
  hooks/useCatalog.js
  i18n/             en.js, ar.js, I18nProvider.jsx
  lib/              supabase, api, tracking, analytics, session, utils
  pages/            public pages
supabase/
  migrations/       9 ordered SQL files
  functions/        import-product (importer + image copier), sitemap
docs/DATABASE_SETUP.md
```

## URL importer: how it works and its limits

There are three ways to read a product. All of them go through the same server-side extractors in `supabase/functions/import-product/`, and every field stays editable before saving.

1. **Server import** (`action: "import"`). The Edge Function fetches the page, which avoids browser CORS limits. It requires an admin sign-in, refuses private and local network addresses, gives up after 15 seconds and reads at most 6 MB. It reads, in order: store-specific readers (Shopify's public `/products/<handle>.js`, the WooCommerce Store API), then JSON-LD (`Product` and `ProductGroup`, including variants and strikethrough prices), then microdata, then Open Graph, product and Twitter meta tags.
2. **Public API fallback.** If the page returns HTTP 403, 429 or 503, or a bot-protection page, the importer tries the store's official public product API (Shopify or WooCommerce) before giving up.
3. **Browser capture** (`action: "parse"`), for stores that block servers but work normally in your browser, such as Zara, H&M, Massimo Dutti, Adidas and Mango:
   * **"dealox Import" bookmark button.** Drag it to your bookmarks bar once. Then open the product page, wait for it to load, and click the bookmark. It reads only that page's public structured data (JSON-LD, meta tags, canonical link and large visible images) and opens the dealox editor with the data in the URL hash, which is never sent to any other server.
   * **Paste page source.** Press Ctrl+U on the product page, copy everything and paste it into the editor.

**What the importer never does:** solve CAPTCHAs, sign in, reuse cookies, pretend to be another crawler, or otherwise get around a store's protection. A blocked store gets a clear message (*"zara.com blocks automated imports"*) and three options: browser capture, paste source, or fill in manually. The URL and the detected brand are kept in every case. The brand is found from its domain, including sibling subdomains such as `shop.mango.com` and `mango.com`, and if it isn't in your brands yet you can create it in one click.

Images found this way stay linked to the store until you click **Save external images to storage**. Some store image servers also refuse server downloads; you can upload your own images instead. Before publishing product photos and text, make sure the brand or affiliate programme allows it. To support another store, add an object to `SITE_EXTRACTORS` in `extractors.ts`.

## Own products, cart & Cash on Delivery

Products come in two types, chosen when you click **Add product** in the admin:

* **Affiliate product.** This works exactly as before: import from a URL or add manually, and the **Shop now** button redirects to the brand.
* **Our own product.** Sold directly by dealox (`products.is_own_product = true`). It needs a **stock quantity** and is priced in EGP, and it has no external URL. New own products default to the **Dealox** brand, so they're listed on `/brands/dealox`. Its product page shows a quantity selector, **Add to cart**, the stock status and "Free delivery · Pay cash on delivery".

**Colors & sizes:** when an own product has colors and/or sizes, the customer must pick them before **Add to cart** (unavailable sizes are greyed out). Each color can have its own photo (product editor → Colors → photo, or pick one of the product photos); choosing the color switches the gallery to it. Every color / size combination is a separate cart line and order row (`order_items.color_name_en/ar`, `size_label`), and the database checks the choice is valid. Stock, the 20-per-product limit and offers count all colors / sizes of a product together.

**Admin bulk delete:** on **Products** and **Brands**, tick the checkboxes (or the select-all box) and use **Delete selected** in the bar at the bottom.

**Shopper flow:** cart (`/cart`, saved in the browser) → checkout (`/checkout`, guest only, Cash on Delivery only, email optional, Egyptian mobile numbers validated) → confirmation (`/order/<reference>`).

**How orders are protected:** orders are created only by the `place_order()` database function. It:
* reads prices and stock from the database and ignores anything the browser sends except product ids and quantities,
* locks the product rows so two orders can't oversell,
* writes the order, its items and the stock changes in one transaction,
* returns the same order when the same checkout key is submitted again, so a double click never creates a second order,
* limits each network to 10 orders per hour.

Each order item stores a snapshot of the product's name, image and price, so editing a product later never changes past orders.

**Admin → Orders:**
* Search by order number, name or phone, and filter by status, payment status and date.
* Summary cards show the number of orders, pending orders, total sales and the amount collected, and the sidebar shows a pending-orders badge.
* The order page shows the customer, the full delivery address with a copy button, call and WhatsApp links, the items and the totals.
* Order status (Pending → Confirmed → Processing → Shipped → Delivered / Cancelled) and payment status (Unpaid / Paid) are updated separately. Cancelling returns the items to stock, and re-opening takes them again.

Customer details are visible only to admins (RLS), and visitors can't read or write orders directly.

## Returns, refunds & exchanges

The policy lives at `/returns-policy` (EN/AR, in `src/content/legal.js`). It covers only products sold by dealox; partner-store purchases follow that store's own policy.

**Customer flow (`/returns`):** customers have no accounts, so they enter their **order number + the mobile number** used at checkout. They then see the order, any earlier requests with their status (Under review / Approved / Rejected / Refunded, plus the refunded amount and method), and, if eligible, a form: items and quantities, Refund or Exchange, reason, details, and up to 5 photos.

**Rules enforced in the database (`submit_return_request()`):**
* The order must be Shipped or Delivered. "Changed my mind" and "Other" are allowed for 3 days after delivery, and defective / damaged / wrong / not-as-described products for 7 days. `orders.delivered_at` is set the first time an order is marked Delivered.
* Quantities can't exceed what was ordered minus what is already requested (rejected requests give the quantity back).
* A retry with the same key returns the same request. Each network gets 20 order lookups and 5 requests per hour, which also stops guessing order numbers.

**Photos:** before uploading, the browser shrinks each photo to at most 1600 px JPEG, which also removes GPS/EXIF data. They go to the **private** `return-photos` bucket. A visitor can only add files to a request they created in the last hour, at most 5. Only admins can view them (through links that expire after 1 hour) or delete them.

**Admin → Returns:** search by request/order number, name or phone; filter by status; see cards for pending, approved and refunded amounts, plus a sidebar badge. The request page shows the items, reason, photos and order. The admin sets the status, **refund amount, refund method** (cash, bank transfer, InstaPay, mobile wallet, other), refund reference and an internal note. **Refunded** requires an amount and a method, and the total refunded for an order can never exceed the order total. Stock is not changed automatically; adjust it in the product editor once a returned item is sellable again.

## Site settings

**Admin → Site settings** changes the home page slogan ("ALL YEAR. ALL BRANDS. ALL BIGGEST DISCOUNTS.") in English and Arabic. Leave a language empty, or click **Use default text**, to go back to the built-in text. Stored in `public.site_settings` (anyone can read, only admins can change).

## Affiliate codes per brand

**Admin → Brands → Affiliate code** is added automatically to every product link that goes to that brand's domains, so an amazon.eg product gets Amazon's tag even if its brand is Samsung. Use link parameters (`tag=dealoxeg-21`) or a tracking link containing `{url}`. A product's own **Affiliate URL** always wins. The code is applied when the product page loads (`src/lib/affiliate.js`), so changing it updates all products at once.

## Offers: Buy X Get Y

**Admin → Offers** creates deals such as *Buy 1 Get 1 Free* or *Buy 2 Get 2*, for products sold by dealox only:

* **Buy** and **Get** quantities (1–10 each); the extra items are **free** or a **% off**.
* Applies to **all our products**, **whole brands** (every product of the chosen brands, including ones added later), **chosen products**, or **chosen categories** (a main category includes its Men / Women / Kids sections).
* **Also show on affiliate products** (off by default): affiliate products are bought on the brand's website, so dealox can't discount them. With this on, they show the offer as a label that says the brand applies it on its own site. Use it only when the brand is really running that offer.
* Optional start / end dates, an on/off switch and a priority (when a product is in two live offers, the higher priority wins).
* Each card shows how many orders used the offer and how much discount was given.

**How the discount is calculated:** items under the same offer can be mixed. They are sorted by price (highest first) and grouped in sets of Buy + Get; in each *full* set the cheapest Get items are discounted. The database does this in `offer_discounts()`, used both for the cart preview (`quote_cart()`) and for the real order (`place_order()`), so the browser never decides a discount. Each order stores the discount per item and a snapshot of the offers used, so editing or deleting an offer never changes past orders. The returns screen suggests refunds based on what the customer actually paid.

Shoppers see the offer badge on product cards and product pages, and the cart / checkout show the discount, plus how many more items unlock the offer.

## Men / Women / Kids subcategories

Accessories, Fashion & Clothing and Shoes & Bags each have three gender subcategories. They are ordinary child categories (`categories.parent_id`) with `categories.gender` set to `men`, `women` or `kids`.

* **URLs:** `/categories/accessories` shows everything in Accessories (its own products plus Men, Women and Kids) with **All · Men · Women · Kids** tabs. `/categories/accessories/men` shows only Men's Accessories. The older-style `/categories/accessories-men` redirects to the nested URL.
* **Assigning products:** in the product editor, pick the main category, then **Men / Women / Kids / Not specified**. "Not specified" keeps the product on the main category only, so it appears under **All**. Existing products were not changed.
* **Filters and search:** the Deals category filter lists each main category with its subcategories indented, and choosing a main category includes its subcategories. The admin products filter works the same way. Search, imports and the sitemap work as before; the sitemap uses the nested URLs.
* **Adding more:** Admin → Categories → Add category → choose a parent and a **Gender section**. Each parent can have at most one Men, one Women and one Kids subcategory.

## Smart prices

Every reader reports the price it found and the evidence behind it. A price is only treated as the **original (before discount)** price when the store explicitly marks it as one:
* a JSON-LD strikethrough or list price,
* Shopify `compare_at_price` or WooCommerce `regular_price`,
* `product:sale_price` together with `product:price`, or an original-price meta tag,
* a struck-through (`<del>`/`<s>`) or "compare/was price" element next to a "sale/current price" element,
* an original price in embedded page data, but only when its current price matches a trusted price (cents are converted).

A variant price range (`lowPrice`/`highPrice`) is never treated as a discount. A "list price" that isn't higher than the current price is ignored, never swapped. A discount pair that doesn't match the page's main price, for example from a related product, is rejected.

When only one price is found, it is saved as the current price and no discount is shown. The editor has **Current price** and **Original price (before discount)** fields, shows where the price came from and how reliable it is, and calculates the discount automatically. Both prices can be corrected before saving. The prices map onto the existing `original_price` / `discounted_price` columns, so the database didn't change.

## Arabic translation (free)

After an import or capture, the title, description and colour names are translated automatically by the `translate-product` Edge Function, using Gemini's free tier.
* The source language is detected. When the source is Arabic, it's kept as the Arabic version and an English translation is added.
* The translation keeps brand names, model names, product codes and numbers, uses Arabic retail clothing terms, and adds no new information.
* It only fills empty Arabic fields, or fields that still hold the previous machine translation, so your edits are never overwritten without asking.
* If it fails, the original text stays and a **Retry** button appears. A **Translate to Arabic** button also works for manual products.
* Completed translations are cached in `translation_cache`, so the same text is never sent twice.
* Arabic visitors automatically see the `_ar` fields.

Setup: see *Free Arabic translation* in [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md). The API key lives only in Supabase secrets.

## Future integrations (already supported by the schema)

* `integrations` + `sync_runs` tables for affiliate networks, product feeds, official APIs and data providers. Secrets are referenced by name, never stored.
* `products.integration_id`, `external_id` (unique per integration), `last_synced_at`, `sync_metadata`, `is_available`, `source_type`.
* `product_price_history` is filled automatically on every price change, ready for price-drop alerts.
* `affiliate_url` is kept separate from the destination and source URLs.
* `newsletter_subscribers.channel` and `preferences` are ready for push and WhatsApp alerts and for following brands or categories.
* Planned sync job: a scheduled Edge Function, triggered by pg_cron, reads the active integrations, updates prices, availability and affiliate links by `(integration_id, external_id)`, hides missing items with `is_available = false`, and logs to `sync_runs`. Manual management keeps working for brands that have no feed.

## Demo data

`20261111000007_demo_products.sql` adds 19 sample deals, marked with `sync_metadata.demo = true`, that link to the brands' homepages. Remove them before launch:

```sql
delete from public.products where sync_metadata->>'demo' = 'true';
```
