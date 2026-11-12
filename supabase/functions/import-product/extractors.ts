// Universal product extractors.
// Each extractor receives the fetched page and returns a partial product.
// Results are merged in priority order (see index.ts), so adding support for a
// new store means adding one extractor to SITE_EXTRACTORS — nothing else changes.

export interface ColorInfo {
  name: string;
  hex?: string | null;
  image?: string | null;
}

/**
 * A price reading from one source. `original` is ONLY set when the source
 * explicitly marks it as the pre-discount price (list/strikethrough/compare-at
 * price, a regular_price field, a struck-through element…). Never inferred.
 */
export interface PriceInfo {
  current: number | null;
  original: number | null;
  currency?: string | null;
  evidence: string;
  confidence: "high" | "medium" | "low";
}

export interface ExtractedProduct {
  name?: string | null;
  description?: string | null;
  images?: string[];
  /** Price evidence from this source (see PriceInfo). */
  prices?: PriceInfo | null;
  /** Raw {current, original} pairs found in embedded page JSON (units unknown). */
  embeddedPairs?: { current: number; original: number }[];
  currency?: string | null;
  brand?: string | null;
  sizes?: string[];
  colors?: ColorInfo[];
  sku?: string | null;
  availability?: "in_stock" | "out_of_stock" | null;
  canonical_url?: string | null;
}

export interface PageContext {
  url: URL;
  finalUrl: URL;
  html: string;
  fetchJson: (url: string) => Promise<unknown | null>;
  /** Large images seen in the admin's own browser (browser-capture mode only). */
  domImages?: string[];
}

export interface Extractor {
  id: string;
  /** Return true if this extractor should run for the page. */
  matches: (ctx: PageContext) => boolean;
  extract: (ctx: PageContext) => Promise<ExtractedProduct | null> | ExtractedProduct | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", "#x27": "'", "#34": '"',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, code: string) => {
    const lower = code.toLowerCase();
    if (ENTITIES[lower] !== undefined) return ENTITIES[lower];
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(parseInt(lower.slice(1), 10));
    return m;
  });
}

export function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null;
  const text = decodeEntities(
    String(s)
      .replace(/<(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  return text || null;
}

export function parsePrice(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? round2(v) : null;
  let s = String(v).replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // the later separator is the decimal separator
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    const decimals = s.length - lastComma - 1;
    s = decimals === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (lastDot > -1) {
    const decimals = s.length - lastDot - 1;
    // "1.299" (thousands) vs "12.99" (decimal)
    if (decimals === 3 && s.split(".").length >= 2) s = s.replace(/\./g, "");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? round2(n) : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function absoluteUrl(src: unknown, base: URL): string | null {
  if (!src || typeof src !== "string") return null;
  const trimmed = decodeEntities(src.trim());
  if (!trimmed || trimmed.startsWith("data:")) return null;
  try {
    const u = new URL(trimmed.startsWith("//") ? `${base.protocol}${trimmed}` : trimmed, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (v === null || v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return decodeEntities(v).trim() || null;
  if (typeof v === "number") return String(v);
  if (typeof v === "object" && v && "name" in v) return str((v as { name: unknown }).name);
  return null;
}

function typeIncludes(node: Record<string, unknown>, ...types: string[]): boolean {
  const t = asArray(node["@type"] as string | string[]).map((x) => String(x).toLowerCase());
  return types.some((want) => t.some((x) => x === want.toLowerCase() || x.endsWith("/" + want.toLowerCase())));
}

function imageUrls(v: unknown, base: URL): string[] {
  const out: string[] = [];
  for (const item of asArray(v as unknown[])) {
    if (typeof item === "string") {
      const u = absoluteUrl(item, base);
      if (u) out.push(u);
    } else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const u = absoluteUrl((o.url ?? o.contentUrl ?? o.src) as string, base);
      if (u) out.push(u);
    }
  }
  return out;
}

export function availabilityFrom(v: unknown): "in_stock" | "out_of_stock" | null {
  const s = String(v ?? "").toLowerCase();
  if (!s) return null;
  if (s.includes("outofstock") || s.includes("soldout") || s.includes("discontinued") || s === "false") return "out_of_stock";
  if (s.includes("instock") || s.includes("limitedavailability") || s.includes("preorder") || s === "true") return "in_stock";
  return null;
}

// Attribute parsing for <meta>/<link>/<script> tags without a DOM.
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  return out;
}

export function metaTags(html: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const re = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const a = attrs(m[0]);
    const key = (a.property || a.name || a.itemprop || "").toLowerCase();
    const content = a.content;
    if (!key || content === undefined) continue;
    const list = map.get(key) ?? [];
    list.push(decodeEntities(content));
    map.set(key, list);
  }
  return map;
}

function scriptBodies(html: string, typeRe: RegExp, idRe?: RegExp): string[] {
  const out: string[] = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const a = attrs(`<x ${m[1]}>`);
    if (typeRe.test(a.type ?? "") && (!idRe || idRe.test(a.id ?? ""))) out.push(m[2]);
  }
  return out;
}

function safeJson(text: string): unknown | null {
  try {
    return JSON.parse(text.trim().replace(/^<!\[CDATA\[|\]\]>$/g, ""));
  } catch {
    // some sites leave trailing commas or control characters
    try {
      return JSON.parse(text.trim().replace(/,\s*([}\]])/g, "$1").replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      return null;
    }
  }
}

// ---------------------------------------------------------------------------
// JSON-LD (schema.org Product / ProductGroup)
// ---------------------------------------------------------------------------

function collectNodes(v: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(v)) v.forEach((x) => collectNodes(x, out));
  else if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    out.push(o);
    if (o["@graph"]) collectNodes(o["@graph"], out);
    if (o.mainEntity) collectNodes(o.mainEntity, out);
    if (o.itemListElement) collectNodes(o.itemListElement, out);
    if (o.item) collectNodes(o.item, out);
  }
  return out;
}

function offerPrices(offers: unknown): { prices: PriceInfo | null; currency: string | null; availability: ExtractedProduct["availability"] } {
  let current: number | null = null;
  let original: number | null = null;
  let currency: string | null = null;
  let availability: ExtractedProduct["availability"] = null;
  for (const raw of asArray(offers as Record<string, unknown>[])) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    currency ??= str(o.priceCurrency);
    availability ??= availabilityFrom(o.availability);
    // price (Offer) or lowPrice (AggregateOffer) is the price you pay now.
    // highPrice is just the top of a variant range — NOT an original price.
    let p = parsePrice(o.price ?? o.lowPrice);
    for (const spec of asArray(o.priceSpecification as Record<string, unknown>[])) {
      if (!spec || typeof spec !== "object") continue;
      const type = String(spec.priceType ?? "").toLowerCase();
      const sp = parsePrice(spec.price);
      currency ??= str(spec.priceCurrency);
      if (!sp) continue;
      if (/listprice|strikethrough|msrp|regularprice|suggestedretail/.test(type)) original = Math.max(original ?? 0, sp);
      else if (p === null) p = sp; // price given only inside priceSpecification
    }
    if (p !== null) current = current === null ? p : Math.min(current, p);
  }
  // A "list price" that is not above the current price is not a discount — drop it, never swap.
  if (original !== null && (current === null || original <= current)) original = null;
  const prices: PriceInfo | null = current === null ? null : {
    current,
    original,
    currency,
    evidence: original ? "JSON-LD offer price + strikethrough/list price" : "JSON-LD offer price",
    confidence: "high",
  };
  return { prices, currency, availability };
}

export const jsonLdExtractor: Extractor = {
  id: "json-ld",
  matches: () => true,
  extract: ({ html, finalUrl }) => {
    const nodes = scriptBodies(html, /ld\+json/i).flatMap((b) => collectNodes(safeJson(b)));
    const product = nodes.find((n) => typeIncludes(n, "Product", "ProductGroup", "IndividualProduct"));
    if (!product) return null;

    const variants = asArray(product.hasVariant as Record<string, unknown>[]).filter((v) => v && typeof v === "object");
    const allOffers = [product.offers, ...variants.map((v) => v.offers)].filter(Boolean);
    const { prices, currency, availability } = offerPrices(allOffers.flat());

    const sizes = new Set<string>();
    const colors = new Map<string, ColorInfo>();
    for (const v of [product, ...variants]) {
      const size = str(v.size);
      if (size) sizes.add(size);
      const color = str(v.color);
      if (color && !colors.has(color.toLowerCase())) {
        colors.set(color.toLowerCase(), { name: color, image: imageUrls(v.image, finalUrl)[0] ?? null });
      }
    }

    const images = [...imageUrls(product.image, finalUrl), ...variants.flatMap((v) => imageUrls(v.image, finalUrl))];

    return {
      name: str(product.name),
      description: stripHtml(str(product.description)),
      images,
      prices,
      currency,
      brand: str(product.brand) ?? str(product.manufacturer),
      sizes: [...sizes],
      colors: [...colors.values()],
      sku: str(product.sku) ?? str(product.productID) ?? str(product.mpn) ?? str(product.productGroupID),
      availability,
      canonical_url: absoluteUrl(str(product.url), finalUrl),
    };
  },
};

// ---------------------------------------------------------------------------
// Microdata (itemprop) — common on older or smaller stores
// ---------------------------------------------------------------------------

export const microdataExtractor: Extractor = {
  id: "microdata",
  matches: ({ html }) => /itemtype=["'][^"']*schema\.org\/Product/i.test(html),
  extract: ({ html, finalUrl }) => {
    const prop = (name: string): string | null => {
      const re = new RegExp(`<[^>]+itemprop=["']${name}["'][^>]*>`, "i");
      const m = html.match(re);
      if (!m) return null;
      const a = attrs(m[0]);
      if (a.content) return decodeEntities(a.content);
      if (a.src) return a.src;
      if (a.href) return a.href;
      const after = html.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 400);
      return stripHtml(after.split(/<\//)[0]);
    };
    const image = absoluteUrl(prop("image"), finalUrl);
    return {
      name: prop("name"),
      description: stripHtml(prop("description")),
      images: image ? [image] : [],
      prices: (() => {
        const current = parsePrice(prop("price"));
        return current ? { current, original: null, currency: prop("priceCurrency"), evidence: "microdata itemprop=price", confidence: "medium" as const } : null;
      })(),
      currency: prop("priceCurrency"),
      brand: prop("brand"),
      sku: prop("sku"),
      availability: availabilityFrom(prop("availability")),
    };
  },
};

// ---------------------------------------------------------------------------
// Open Graph / product meta tags
// ---------------------------------------------------------------------------

export const openGraphExtractor: Extractor = {
  id: "open-graph",
  matches: () => true,
  extract: ({ html, finalUrl }) => {
    const meta = metaTags(html);
    const first = (...keys: string[]) => {
      for (const k of keys) {
        const v = meta.get(k)?.find((x) => x.trim());
        if (v) return v.trim();
      }
      return null;
    };
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const images = [
      ...(meta.get("og:image:secure_url") ?? []),
      ...(meta.get("og:image") ?? []),
      ...(meta.get("og:image:url") ?? []),
      ...(meta.get("twitter:image") ?? []),
      ...(meta.get("twitter:image:src") ?? []),
    ].map((u) => absoluteUrl(u, finalUrl)).filter((u): u is string => !!u);

    // Twitter "label/data" pairs often carry the price (e.g. label1=Price, data1=$49)
    let twitterPrice: number | null = null;
    for (const n of ["1", "2"]) {
      if (/price|prix|precio|السعر/i.test(first(`twitter:label${n}`) ?? "")) twitterPrice = parsePrice(first(`twitter:data${n}`));
    }
    // Facebook catalog semantics: product:price:amount = regular price,
    // product:sale_price:amount = sale price. Explicit original-price tags also count.
    const regular = parsePrice(first("product:price:amount", "og:price:amount"));
    const saleTag = parsePrice(first("product:sale_price:amount", "og:sale_price:amount"));
    const originalTag = parsePrice(first("product:original_price:amount", "og:price:standard_amount", "product:retail_price:amount"));
    const plain = parsePrice(first("price")) ?? twitterPrice;
    let metaPrices: PriceInfo | null = null;
    if (saleTag && regular && saleTag < regular) {
      metaPrices = { current: saleTag, original: regular, evidence: "meta product:sale_price + product:price", confidence: "high" };
    } else if (originalTag && (saleTag ?? regular ?? plain) && originalTag > (saleTag ?? regular ?? plain)!) {
      metaPrices = { current: (saleTag ?? regular ?? plain)!, original: originalTag, evidence: "meta original_price tag", confidence: "high" };
    } else if (saleTag ?? regular ?? plain) {
      metaPrices = { current: (saleTag ?? regular ?? plain)!, original: null, evidence: twitterPrice && !regular && !saleTag ? "Twitter price tag" : "meta price tag", confidence: "medium" };
    }
    const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i)?.[0];

    return {
      name: first("og:title", "twitter:title") ?? (titleTag ? stripHtml(titleTag) : null),
      description: first("og:description", "description", "twitter:description"),
      images,
      prices: metaPrices,
      currency: first("product:price:currency", "og:price:currency", "product:original_price:currency", "pricecurrency"),
      brand: first("product:brand", "og:brand", "brand"),
      sku: first("product:retailer_item_id", "product:sku"),
      availability: availabilityFrom(first("product:availability", "og:availability")),
      canonical_url: canonical ? absoluteUrl(attrs(canonical).href, finalUrl) : null,
    };
  },
};

// ---------------------------------------------------------------------------
// Site-specific extractors
// ---------------------------------------------------------------------------

/** Shopify stores expose a public product JSON at <product-url>.js */
export const shopifyExtractor: Extractor = {
  id: "shopify",
  matches: ({ html, finalUrl }) =>
    /\/products\//.test(finalUrl.pathname) &&
    (/cdn\.shopify\.com|Shopify\.shop|shopify-section/i.test(html)),
  extract: async ({ finalUrl, fetchJson }) => {
    const path = finalUrl.pathname.replace(/\/$/, "");
    const data = await fetchJson(`${finalUrl.origin}${path}.js`) as Record<string, unknown> | null;
    if (!data || typeof data !== "object" || !data.title) return null;

    const options = asArray(data.options as Record<string, unknown>[]);
    const optionValues = (re: RegExp) => {
      const opt = options.find((o) => re.test(String(o?.name ?? "")));
      return opt ? asArray(opt.values as string[]).map(String) : [];
    };
    const variants = asArray(data.variants as Record<string, unknown>[]);
    // Shopify .js prices are in minor units
    const cents = (v: unknown) => (typeof v === "number" ? round2(v / 100) : parsePrice(v));
    const price = cents(data.price);
    const compare = cents(data.compare_at_price) ?? cents(variants[0]?.compare_at_price);

    return {
      name: str(data.title),
      description: stripHtml(str(data.description)),
      images: asArray(data.images as string[]).map((u) => absoluteUrl(u, finalUrl)).filter((u): u is string => !!u),
      prices: price
        ? {
            current: price,
            original: compare && compare > price ? compare : null,
            evidence: compare && compare > price ? "Shopify price + compare_at_price" : "Shopify price",
            confidence: "high",
          }
        : null,
      brand: str(data.vendor),
      sizes: optionValues(/size|مقاس|taille|talla/i),
      colors: optionValues(/colou?r|لون|couleur/i).map((name) => ({ name })),
      sku: str(variants[0]?.sku) ?? str(data.id),
      availability: data.available === false ? "out_of_stock" : "in_stock",
    };
  },
};

/**
 * WooCommerce stores expose the public Store API:
 * /wp-json/wc/store/v1/products?slug=<slug>
 */
async function wooFromApi(origin: string, slug: string, fetchJson: PageContext["fetchJson"], base: URL): Promise<ExtractedProduct | null> {
  const list = await fetchJson(`${origin}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(slug)}`);
  const item = Array.isArray(list) ? (list[0] as Record<string, unknown>) : null;
  if (!item || !item.name) return null;
  const prices = (item.prices ?? {}) as Record<string, unknown>;
  const minor = Number(prices.currency_minor_unit ?? 2);
  const money = (v: unknown) => (v === undefined || v === null || v === "" ? null : round2(Number(v) / Math.pow(10, minor)) || null);
  const regular = money(prices.regular_price);
  const current = money(prices.price) ?? money(prices.sale_price);
  const attrs = asArray(item.attributes as Record<string, unknown>[]);
  const termsOf = (re: RegExp) =>
    asArray(attrs.find((a) => re.test(String(a?.name ?? "")))?.terms as Record<string, unknown>[]).map((t) => String(t.name));
  return {
    name: stripHtml(str(item.name)),
    description: stripHtml(str(item.description) ?? str(item.short_description)),
    images: asArray(item.images as Record<string, unknown>[]).map((i) => absoluteUrl(i?.src as string, base)).filter((u): u is string => !!u),
    prices: current
      ? {
          current,
          original: regular && regular > current ? regular : null,
          evidence: regular && regular > current ? "WooCommerce price + regular_price" : "WooCommerce price",
          confidence: "high",
        }
      : null,
    currency: str(prices.currency_code),
    sizes: termsOf(/size|مقاس|taille|talla/i),
    colors: termsOf(/colou?r|لون|couleur/i).map((name) => ({ name })),
    sku: str(item.sku),
    availability: item.is_in_stock === false ? "out_of_stock" : "in_stock",
  };
}

const wooSlug = (u: URL) => u.pathname.match(/\/product\/([^/]+)\/?$/)?.[1] ?? null;

export const wooCommerceExtractor: Extractor = {
  id: "woocommerce",
  matches: ({ html, finalUrl }) => !!wooSlug(finalUrl) && /woocommerce|wp-content/i.test(html),
  extract: ({ finalUrl, fetchJson }) => wooFromApi(finalUrl.origin, wooSlug(finalUrl)!, fetchJson, finalUrl),
};

/**
 * Public product APIs that can be queried even when the HTML page itself is
 * refused (they are official, unauthenticated endpoints — nothing is bypassed).
 */
export async function publicApiFallback(url: URL, fetchJson: PageContext["fetchJson"]): Promise<{ id: string; data: ExtractedProduct } | null> {
  if (/\/products\/[^/]+/.test(url.pathname)) {
    const ctx = { url, finalUrl: url, html: "", fetchJson } as PageContext;
    const data = await shopifyExtractor.extract(ctx);
    if (data?.name) return { id: "shopify-api", data };
  }
  const slug = wooSlug(url);
  if (slug) {
    const data = await wooFromApi(url.origin, slug, fetchJson, url);
    if (data?.name) return { id: "woocommerce-api", data };
  }
  return null;
}

// ---------------------------------------------------------------------------
// HTML price elements (struck-through / "compare at" markup)
// ---------------------------------------------------------------------------

const PRICE_TOKEN = /(\d{1,3}(?:[.,\s ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/;
const priceFromText = (html: string): number | null => {
  const text = stripHtml(html) ?? "";
  if (!/\d/.test(text) || text.length > 80) return null;
  const m = text.match(PRICE_TOKEN);
  return m ? parsePrice(m[1]) : null;
};
const OLD_WORDS = "compare|was|old|regular|original|before|crossed|strike|list|full";
const NEW_WORDS = "sale|special|current|now|final|discount(?:ed)?|offer|promo|reduced";
const classRe = (words: string) =>
  new RegExp(
    `<([a-z0-9]+)\\b[^>]*class=["'][^"']*(?:\\b(?:${words})[-_ ]?(?:at[-_ ])?price|price[-_ ]?(?:--)?(?:${words}))[^"']*["'][^>]*>([\\s\\S]{0,240}?)<\\/\\1>`,
    "gi",
  );

export const htmlPriceExtractor: Extractor = {
  id: "html-price",
  matches: ({ html }) => /<(del|s|strike)\b|price/i.test(html),
  extract: ({ html }) => {
    // 1. Find the first element explicitly marked as the old price.
    let old: { index: number; value: number } | null = null;
    const strike = /<(del|s|strike)\b[^>]*>([\s\S]{0,240}?)<\/\1>/gi;
    for (const re of [classRe(OLD_WORDS), strike]) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(html))) {
        const v = priceFromText(m[2]);
        if (v) {
          if (!old || m.index < old.index) old = { index: m.index, value: v };
          break;
        }
      }
    }
    if (!old) return null;
    // 2. Find an element explicitly marked as the current price close to it.
    const windowStart = Math.max(0, old.index - 1500);
    const near = html.slice(windowStart, old.index + 1500);
    const re = classRe(NEW_WORDS);
    let m: RegExpExecArray | null;
    let current: number | null = null;
    let best = Infinity;
    while ((m = re.exec(near))) {
      const v = priceFromText(m[2]);
      const dist = Math.abs(windowStart + m.index - old.index);
      if (v && dist < best) {
        best = dist;
        current = v;
      }
    }
    if (!current || old.value <= current) return null;
    return { prices: { current, original: old.value, evidence: "HTML struck-through / compare-at price element", confidence: "medium" } };
  },
};

// ---------------------------------------------------------------------------
// Product data embedded in page JSON (Next.js __NEXT_DATA__, app state…)
// Units are unknown (many stores use cents), so pairs are only used when they
// can be reconciled with a price from a trusted source (see index.ts).
// ---------------------------------------------------------------------------

const ORIGINAL_KEYS = /^(compare_?at_?price|list_?price|original_?price|was_?price|regular_?price|old_?price|price_?before_?discount|full_?price|msrp|strike_?price|crossed_?price)$/i;
const CURRENT_KEYS = /^(price|sale_?price|current_?price|final_?price|special_?price|discounted_?price|selling_?price|price_?now)$/i;

function moneyValue(v: unknown): number | null {
  if (typeof v === "number" || typeof v === "string") return parsePrice(v);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return moneyValue(o.amount ?? o.value ?? o.centAmount ?? o.price ?? null);
  }
  return null;
}

export const embeddedJsonExtractor: Extractor = {
  id: "embedded-json",
  matches: ({ html }) => /<script[^>]+(application\/json|__NEXT_DATA__)/i.test(html),
  extract: ({ html }) => {
    const bodies = scriptBodies(html, /application\/json/i).concat(scriptBodies(html, /.*/, /__NEXT_DATA__/));
    const pairs: { current: number; original: number }[] = [];
    let visited = 0;
    const walk = (node: unknown, depth: number) => {
      if (pairs.length >= 25 || visited > 30000 || depth > 40 || !node || typeof node !== "object") return;
      visited++;
      if (Array.isArray(node)) {
        node.forEach((n) => walk(n, depth + 1));
        return;
      }
      const o = node as Record<string, unknown>;
      let cur: number | null = null;
      let orig: number | null = null;
      for (const [k, v] of Object.entries(o)) {
        if (orig === null && ORIGINAL_KEYS.test(k)) orig = moneyValue(v);
        else if (cur === null && CURRENT_KEYS.test(k)) cur = moneyValue(v);
      }
      if (cur && orig && orig > cur) pairs.push({ current: cur, original: orig });
      Object.values(o).forEach((v) => walk(v, depth + 1));
    };
    for (const b of bodies.slice(0, 10)) {
      if (b.length > 4_000_000) continue;
      walk(safeJson(b), 0);
    }
    return pairs.length ? { embeddedPairs: pairs } : null;
  },
};

/** Images collected from the admin's browser during browser capture (lowest priority). */
export const domImagesExtractor: Extractor = {
  id: "browser-images",
  matches: ({ domImages }) => !!domImages?.length,
  extract: ({ domImages, finalUrl }) => ({
    images: (domImages ?? []).map((u) => absoluteUrl(u, finalUrl)).filter((u): u is string => !!u).slice(0, 12),
  }),
};

/**
 * Register store-specific extractors here. They run before the generic ones.
 * Example for a future store:
 *   { id: "my-store", matches: ({ finalUrl }) => finalUrl.hostname.endsWith("my-store.com"),
 *     extract: async (ctx) => ({ name: ..., price: ... }) }
 */
export const SITE_EXTRACTORS: Extractor[] = [shopifyExtractor, wooCommerceExtractor];

export const GENERIC_EXTRACTORS: Extractor[] = [
  jsonLdExtractor,
  microdataExtractor,
  openGraphExtractor,
  htmlPriceExtractor,
  embeddedJsonExtractor,
  domImagesExtractor,
];
