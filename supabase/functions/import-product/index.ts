// dealox · import-product Edge Function
//
// POST { action: "import", url }          → extract product data from a public product page
// POST { action: "mirror", urls: [...] }  → copy remote images into Supabase Storage (bucket "media")
//
// Admin-only: the caller's JWT must belong to a user listed in public.admin_users.
// Extraction runs server-side, so browser CORS restrictions do not apply.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import {
  type ExtractedProduct,
  type PageContext,
  type PriceInfo,
  GENERIC_EXTRACTORS,
  SITE_EXTRACTORS,
  publicApiFallback,
} from "./extractors.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FETCH_TIMEOUT_MS = 15_000;
const MAX_HTML_BYTES = 6 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_CAPTURE_CHARS = 3 * 1024 * 1024;
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,ar;q=0.8",
};

type ErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "invalid_url"
  | "timeout"
  | "blocked"
  | "not_found"
  | "http_error"
  | "not_html"
  | "network_error"
  | "no_product_data";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const fail = (code: ErrorCode, message: string, extra: Record<string, unknown> = {}, status = 200) =>
  json({ ok: false, code, message, ...extra }, status);

// ---------------------------------------------------------------------------
// URL safety (avoid fetching internal network addresses)
// ---------------------------------------------------------------------------
const ALLOWED_PORTS = new Set(["", "80", "443"]);
const IPV4_LITERAL = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

function validateUrl(raw: unknown): URL | string {
  if (typeof raw !== "string" || !raw.trim()) return "Please paste a product URL.";
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return "This does not look like a valid URL. It should start with https://";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Only http(s) URLs can be imported.";
  if (u.username || u.password) return "URLs with embedded credentials cannot be imported.";
  if (!ALLOWED_PORTS.has(u.port)) return "Only standard web ports (80/443) can be imported.";
  // "localhost." and "localhost" are the same host — strip trailing dots before checking.
  const host = u.hostname.toLowerCase().replace(/\.+$/, "");
  if (host !== u.hostname) u.hostname = host;
  if (
    !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
    host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home.arpa") ||
    host.includes(":") || // every IPv6 literal (URL hostnames keep IPv6 in [...] → contains ':')
    !host.includes(".") ||
    (IPV4_LITERAL.test(host) && isPrivateIp(host))
  ) {
    return "This address cannot be imported (private or local network).";
  }
  return u;
}

/** Expand an IPv6 address to 8 numeric hextets (handles "::" and a trailing dotted IPv4). */
function ipv6Hextets(ip: string): number[] | null {
  let v = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const dotted = v.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = dotted[1].split(".").map(Number);
    v = v.slice(0, -dotted[1].length) + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = v.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const all = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail].map((h) => parseInt(h, 16));
  return all.length === 8 && all.every((n) => n >= 0 && n <= 0xffff) ? all : null;
}

const v4FromHextets = (a: number, b: number) => `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;

/** True for every non-public IPv4/IPv6 address (private, loopback, link-local, CGNAT, reserved, multicast…). */
function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const h = ipv6Hextets(ip);
    if (!h) return true; // unparsable → refuse
    const zeroPrefix = (n: number) => h.slice(0, n).every((x) => x === 0);
    if (zeroPrefix(8)) return true; // ::
    if (zeroPrefix(7) && h[7] === 1) return true; // ::1
    if (zeroPrefix(5) && h[5] === 0xffff) return isPrivateIp(v4FromHextets(h[6], h[7])); // ::ffff:a.b.c.d (any notation)
    if (zeroPrefix(6)) return true; // deprecated IPv4-compatible ::a.b.c.d
    if (h[0] === 0x64 && h[1] === 0xff9b) return true; // NAT64 64:ff9b::/96 and /48
    if (h[0] === 0x100 && zeroPrefix(0) && h[1] === 0 && h[2] === 0 && h[3] === 0) return true; // discard 100::/64
    if (h[0] === 0x2001 && (h[1] === 0x0db8 || h[1] === 0)) return true; // documentation + Teredo
    if (h[0] === 0x2002) return true; // 6to4 (can embed private IPv4)
    if ((h[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((h[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((h[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
    if ((h[0] & 0xff00) === 0xff00) return true; // multicast
    return false;
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = p;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF protocol assignments + TEST-NET-1
    (a === 192 && b === 88 && c === 99) || // 6to4 relay
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3
    a >= 224 // multicast, reserved, broadcast
  );
}

/** DNS-over-HTTPS fallback when the runtime has no Deno.resolveDns. */
async function resolveViaDoh(host: string): Promise<string[]> {
  const out: string[] = [];
  for (const type of ["A", "AAAA"]) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { Accept: "application/dns-json" },
        signal: ctrl.signal,
      });
      if (!res.ok) continue;
      const data = await res.json() as { Answer?: { type: number; data: string }[] };
      for (const ans of data.Answer ?? []) if (ans.type === 1 || ans.type === 28) out.push(ans.data);
    } catch { /* try the next type */ } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

/**
 * Resolve the host and refuse it unless EVERY address is public (DNS-based SSRF).
 * Fails closed: if the name cannot be resolved by any method, it is refused.
 * Residual risk (accepted, admin-only feature): DNS rebinding between this check
 * and the fetch, since the runtime's fetch cannot be pinned to a resolved IP.
 */
async function assertPublicHost(host: string) {
  if (IPV4_LITERAL.test(host)) {
    if (isPrivateIp(host)) throw new Error("private_address");
    return;
  }
  let addrs: string[] = [];
  const resolve = (Deno as unknown as { resolveDns?: (h: string, t: string) => Promise<string[]> }).resolveDns;
  if (resolve) {
    for (const type of ["A", "AAAA"]) {
      try {
        addrs.push(...await resolve(host, type));
      } catch { /* no record of this type */ }
    }
  }
  if (!addrs.length) addrs = await resolveViaDoh(host);
  if (!addrs.length) throw new Error("unresolvable");
  if (addrs.some(isPrivateIp)) throw new Error("private_address");
}

const MAX_REDIRECTS = 5;

/**
 * fetch() with a timeout that follows redirects manually, re-validating every
 * hop so a public URL cannot bounce the importer to an internal address.
 */
async function timedFetch(url: string, init: RequestInit = {}, timeout = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const checked = validateUrl(current);
      if (typeof checked === "string") throw new TypeError(`blocked_url: ${checked}`);
      try {
        await assertPublicHost(checked.hostname);
      } catch {
        throw new TypeError("blocked_url: private address");
      }
      const res = await fetch(checked.toString(), { ...init, redirect: "manual", signal: ctrl.signal });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel();
        current = new URL(location, checked).toString();
        continue;
      }
      // Expose the final URL like redirect:"follow" would (Response.url is read-only).
      Object.defineProperty(res, "url", { value: checked.toString() });
      return res;
    }
    throw new TypeError("too_many_redirects");
  } finally {
    clearTimeout(timer);
  }
}

async function readLimited(res: Response, limit: number): Promise<Uint8Array | null> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function looksBlocked(html: string): boolean {
  const head = html.slice(0, 20000).toLowerCase();
  return (
    head.includes("access denied") && head.includes("reference #") ||
    head.includes("just a moment...") ||
    head.includes("cf-browser-verification") ||
    head.includes("challenge-platform") && head.length < 15000 ||
    head.includes("captcha-delivery") ||
    head.includes("px-captcha") ||
    head.includes("/_incapsula_resource") ||
    head.includes("pardon our interruption")
  );
}

// ---------------------------------------------------------------------------
// Merge extractor results: first non-empty value wins, images are unioned.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Price resolution — evidence based, never guessed.
// ---------------------------------------------------------------------------
export interface ResolvedPrice {
  current_price: number | null;
  original_price: number | null;
  discount_percentage: number | null;
  currency: string | null;
  price_source: string | null;
  price_evidence: string | null;
  price_confidence: "high" | "medium" | "low" | null;
}

const nearlyEqual = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01 * Math.max(a, b), 0.01);

function resolvePrice(results: { id: string; data: ExtractedProduct }[], fallbackCurrency: string | null): ResolvedPrice {
  const priced = results.filter((r) => r.data.prices?.current) as { id: string; data: ExtractedProduct & { prices: PriceInfo } }[];
  const none: ResolvedPrice = {
    current_price: null, original_price: null, discount_percentage: null, currency: fallbackCurrency,
    price_source: null, price_evidence: null, price_confidence: null,
  };
  if (!priced.length) return none;

  // Anchor = current price from the most trusted source (results are in priority order).
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const anchor = [...priced].sort((a, b) => rank[a.data.prices.confidence] - rank[b.data.prices.confidence])[0];
  const anchorPrice = anchor.data.prices.current!;
  const currencyOf = (r: { data: ExtractedProduct }) =>
    (r.data.prices?.currency ?? r.data.currency ?? fallbackCurrency)?.toUpperCase().slice(0, 3) ?? null;

  const make = (r: { id: string; data: ExtractedProduct & { prices: PriceInfo } }, original: number | null, evidence: string, confidence: PriceInfo["confidence"]): ResolvedPrice => {
    const current = r.data.prices.current!;
    return {
      current_price: current,
      original_price: original,
      discount_percentage: original && original > current ? Math.round(((original - current) / original) * 100) : null,
      currency: currencyOf(r),
      price_source: r.id,
      price_evidence: evidence,
      price_confidence: confidence,
    };
  };

  // 1. An explicit original/sale pair that agrees with the trusted current price.
  for (const level of ["high", "medium"] as const) {
    for (const r of priced) {
      const pr = r.data.prices;
      if (pr.confidence !== level || !pr.original || pr.original <= pr.current!) continue;
      if (r === anchor || nearlyEqual(pr.current!, anchorPrice)) return make(r, pr.original, pr.evidence, pr.confidence);
    }
  }

  // 2. Embedded page JSON pairs, only when they reconcile with the trusted price
  //    (same value, or the same value in minor units such as cents).
  for (const r of results) {
    for (const pair of r.data.embeddedPairs ?? []) {
      for (const scale of [1, 100]) {
        const cur = pair.current / scale;
        const orig = pair.original / scale;
        if (nearlyEqual(cur, anchorPrice) && orig > anchorPrice) {
          return make(anchor, Math.round(orig * 100) / 100, `${anchor.data.prices.evidence} + original price in embedded page data`, "medium");
        }
      }
    }
  }

  // 3. Only one reliable price → it is the current price; original stays empty.
  return make(anchor, null, anchor.data.prices.evidence, anchor.data.prices.confidence);
}

function merge(results: { id: string; data: ExtractedProduct }[]) {
  const out: Required<Omit<ExtractedProduct, "prices" | "embeddedPairs">> = {
    name: null, description: null, images: [], currency: null,
    brand: null, sizes: [], colors: [], sku: null, availability: null, canonical_url: null,
  };
  const fieldSources: Record<string, string> = {};
  const scalar = ["name", "description", "currency", "brand", "sku", "availability", "canonical_url"] as const;

  for (const { id, data } of results) {
    for (const key of scalar) {
      if (!out[key] && data[key]) {
        (out as Record<string, unknown>)[key] = data[key];
        fieldSources[key] = id;
      }
    }
    if (!out.sizes.length && data.sizes?.length) {
      out.sizes = data.sizes;
      fieldSources.sizes = id;
    }
    if (!out.colors.length && data.colors?.length) {
      out.colors = data.colors;
      fieldSources.colors = id;
    }
    for (const img of data.images ?? []) {
      if (!out.images.includes(img)) out.images.push(img);
      fieldSources.images ??= id;
    }
  }

  out.images = dropUnrelatedImages(dedupeImages(out.images)).slice(0, 12);
  // Some stores put the full product title in "color" — keep only plausible colour names.
  out.colors = out.colors.filter((c) => c.name && c.name.length <= 40 && c.name !== out.name);
  out.sizes = [...new Set(out.sizes.map((s) => String(s).trim()).filter((s) => s && s.length <= 40))];
  if (out.currency) out.currency = out.currency.toUpperCase().slice(0, 3);
  // "Linen Shirt | ZARA Egypt" → "Linen Shirt" (only strips a trailing segment that names the brand)
  if (out.name && out.brand) {
    const parts = out.name.split(/\s+[|–—-]\s+/);
    if (parts.length > 1 && parts[parts.length - 1].toLowerCase().includes(out.brand.toLowerCase())) {
      parts.pop();
      out.name = parts.join(" - ").trim();
    }
  }
  if (out.name) out.name = cleanProductName(out.name);
  if (out.description && isBoilerplateDescription(out.description)) out.description = null;
  if (out.description && out.description.length > 5000) out.description = out.description.slice(0, 5000);

  const price = resolvePrice(results, out.currency);
  if (price.price_source) fieldSources.price = price.price_source;
  const product = {
    ...out,
    ...price,
    currency: price.currency ?? out.currency,
    // Legacy fields (kept for older clients): price = what was paid before, sale_price = after.
    price: price.original_price ?? price.current_price,
    sale_price: price.original_price ? price.current_price : null,
  };
  return { product, fieldSources };
}

// Store page-title junk around the product name, e.g.
// "HOOVER Washer …: Buy Online at Best Price in Egypt - Souq is now Amazon.eg".
export function cleanProductName(name: string): string {
  let n = name.replace(/\s+/g, " ").trim();
  n = n.replace(/\s*[:|–—-]\s*buy online at (the )?best price(s)? in [a-z ]+?(\s*[-|–—].*)?$/i, "");
  n = n.replace(/\s*[-|–—:]\s*(souq is now )?amazon\.(eg|com|ae|sa|co\.uk|de)\s*$/i, "");
  n = n.replace(/\s*[|–—-]\s*noon( egypt)?\s*$/i, "");
  n = n.replace(/^amazon\.(eg|com|ae|sa)\s*[:|–—-]\s*/i, "");
  return n.trim() || name.trim();
}

// Marketplace SEO text that says nothing about the product.
export function isBoilerplateDescription(d: string): boolean {
  return /^buy .{3,400} online (on|at) (amazon|noon)\.[a-z.]+ at (the )?best price/i.test(d.trim()) ||
    /✓\s*(fast and )?free shipping/i.test(d) && d.length < 600;
}

// Same image in different sizes (e.g. ?w=200 vs ?w=1200, http vs https, or a
// resized copy under another CDN folder with the same file name) → keep the first.
function dedupeImages(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    const keys: string[] = [u];
    try {
      const x = new URL(u);
      keys.push(x.host.replace(/^www\./, "") + x.pathname);
      const file = decodeURIComponent(x.pathname.split("/").pop() || "").toLowerCase();
      if (file.length >= 12) keys.push(x.host.replace(/^www\./, "") + "|" + file);
    } catch { /* ignore */ }
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push(u);
  }
  return out;
}

// Product photo "code" from its file name: AR-0123-5472-294_2.jpg → ar-0123-5472-294.
export function imageKey(u: string): string {
  try {
    let name = decodeURIComponent(new URL(u).pathname.split("/").pop() || "").toLowerCase();
    name = name.replace(/\.[a-z0-9]{2,5}$/, "");
    return name.replace(/[_-](\d{1,2}|[a-z])$/, "");
  } catch {
    return "";
  }
}

function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

// Same product when the file names share most of their code (other colours of
// the same item usually differ only at the end: 07720311717 / 07720311401).
function relatedImage(anchor: string, k: string): boolean {
  if (!anchor || anchor.length < 6) return true;
  if (!k) return false;
  const m = Math.min(anchor.length, k.length);
  if (m < 4) return k === anchor;
  const n = commonPrefix(anchor, k);
  if (n >= 0.7 * m) return true;
  // Same leading product code, different view names: kx1284_21_model / kx1284_hm54.
  const head = anchor.slice(0, n);
  const cut = Math.max(head.lastIndexOf("_"), head.lastIndexOf("-"), head.lastIndexOf("."));
  const token = cut > 0 ? head.slice(0, cut).replace(/^[_.-]+|[_.-]+$/g, "") : "";
  return token.length >= 4 && /\d/.test(token);
}

// Site menus / promo tiles, not product photos.
const BANNER_RE = /navigation|\/default\/dw[0-9a-f]+\//i;

/**
 * Product pages often also contain "you may also like" items, site banners and
 * customer photo widgets. When the main photo's file name carries a product code
 * shared by other photos, keep only the photos of that product. Stores with
 * random file names are left untouched.
 */
export function dropUnrelatedImages(urls: string[]): string[] {
  urls = urls.filter((u, i) => i === 0 || !BANNER_RE.test(u));
  // Amazon: file names are random, but gallery photos share the main photo's size
  // marker (._AC_UF894,1000_QL80_.) while "also bought" items and promo banners don't.
  const amz = /(media-amazon|images-amazon|ssl-images-amazon)\.com/i;
  const sizeTok = (u: string) => (u.split("?")[0].match(/\._[^/]*_\.(?:jpe?g|png|webp|gif)$/i)?.[0] ?? "").toLowerCase();
  if (urls.length && amz.test(urls[0]) && sizeTok(urls[0])) {
    const t = sizeTok(urls[0]);
    return urls.filter((u, i) => i === 0 || (amz.test(u) && sizeTok(u) === t));
  }
  if (urls.length < 3) return urls;
  const anchor = imageKey(urls[0]);
  const keep = urls.filter((u) => relatedImage(anchor, imageKey(u)));
  return keep.length >= 2 ? keep : urls;
}

// ---------------------------------------------------------------------------
// Brand detection against public.brands (domains, website_url, name)
// ---------------------------------------------------------------------------
async function detectBrand(
  supabase: Supa,
  host: string,
  brandName: string | null,
) {
  const { data: brands } = await supabase
    .from("brands")
    .select("id, slug, name_en, name_ar, website_url, domains, logo_url");
  if (!brands?.length) return null;
  const h = host.replace(/^www\d?\./, "");
  const hostMatches = (d: string) => {
    const dd = d.toLowerCase().replace(/^www\d?\./, "");
    return h === dd || h.endsWith("." + dd);
  };
  for (const b of brands) {
    const domains = [...(b.domains ?? [])];
    if (b.website_url) {
      try { domains.push(new URL(b.website_url).hostname); } catch { /* ignore */ }
    }
    if (domains.some(hostMatches)) return { ...b, matched_by: "domain" };
  }
  // Same registrable domain, different sub-domain (shop.mango.com ↔ mango.com)
  const root = (x: string) => {
    const p = x.toLowerCase().split(".");
    // keep 3 labels for country second-level domains (brand.co.uk, brand.com.eg)
    return (p.length > 2 && /^(co|com|net|org|gov|ac)$/.test(p[p.length - 2]) ? p.slice(-3) : p.slice(-2)).join(".");
  };
  for (const b of brands) {
    const domains = [...(b.domains ?? [])];
    if (b.website_url) {
      try { domains.push(new URL(b.website_url).hostname); } catch { /* ignore */ }
    }
    if (domains.some((d) => root(d) === root(h))) return { ...b, matched_by: "domain" };
  }
  if (brandName) {
    const n = brandName.trim().toLowerCase();
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, "");
    const found = brands.find((b: { name_en?: string; name_ar?: string }) => b.name_en?.toLowerCase() === n || b.name_ar === brandName.trim() || norm(b.name_en ?? "") === norm(n));
    if (found) return { ...found, matched_by: "name" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
// The client is used untyped (no generated DB types in this function).
// deno-lint-ignore no-explicit-any
type Supa = any;
type Result = { id: string; data: ExtractedProduct };

const fetchJsonFn: PageContext["fetchJson"] = async (u: string) => {
  try {
    const r = await timedFetch(u, { headers: { ...BROWSER_HEADERS, Accept: "application/json" } }, 8000);
    if (!r.ok) return null;
    // Cap API responses too (Shopify / WooCommerce product JSON is small).
    const bytes = await readLimited(r, MAX_JSON_BYTES);
    if (!bytes) return null;
    return JSON.parse(new TextDecoder("utf-8").decode(bytes));
  } catch {
    return null;
  }
};

/** "www.zara.com" → "Zara" — used when the brand is not in the database yet. */
function brandNameFromHost(host: string): string {
  const parts = host.toLowerCase().replace(/^(www\d?|shop|store|m)\./, "").split(".");
  // handle second-level country domains like brand.co.uk / brand.com.eg
  const idx = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts.length - 3 : parts.length - 2;
  const label = parts[Math.max(0, idx)] ?? host;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * Failure response with everything the editor needs for a helpful fallback:
 * the detected brand and which alternative capture methods are available.
 */
async function failHelpful(supabase: Supa, url: URL, code: ErrorCode, message: string, extra: Record<string, unknown> = {}) {
  const brand = await detectBrand(supabase, url.hostname, null);
  return fail(code, message, {
    ...extra,
    brand_match: brand,
    detected_brand_name: brand?.name_en ?? brandNameFromHost(url.hostname),
    fallbacks: ["browser_capture", "paste_source", "manual"],
  });
}

async function runExtractors(ctx: PageContext) {
  const results: Result[] = [];
  const warnings: string[] = [];
  for (const ex of [...SITE_EXTRACTORS, ...GENERIC_EXTRACTORS]) {
    try {
      if (!ex.matches(ctx)) continue;
      const data = await ex.extract(ctx);
      if (data && Object.values(data).some((v) => (Array.isArray(v) ? v.length : v))) results.push({ id: ex.id, data });
    } catch (e) {
      warnings.push(`${ex.id} extractor failed: ${(e as Error).message}`);
    }
  }
  return { results, warnings };
}

/** Shared by URL import, public-API fallback and browser capture. */
async function buildResult(supabase: Supa, url: URL, finalUrl: URL, results: Result[], warnings: string[], via: string) {
  const { product, fieldSources } = merge(results);
  const brand = await detectBrand(supabase, finalUrl.hostname, product.brand);
  const detectedBrand = product.brand || brand?.name_en || brandNameFromHost(finalUrl.hostname);

  const missing = (["name", "description", "images", "current_price", "currency", "brand", "sizes", "colors", "sku"] as const)
    .filter((k) => {
      const v = product[k];
      return Array.isArray(v) ? v.length === 0 : !v;
    });

  // Only call it a successful import if we actually found product data.
  if (!product.name || (!product.current_price && product.images.length === 0)) {
    return fail(
      "no_product_data",
      via === "browser_capture"
        ? "The captured page did not contain readable product data. Make sure you captured the product page itself (not a category or search page) after it finished loading."
        : "No product information could be found in this page's HTML. The store may load products with JavaScript only — capturing it from your browser usually works.",
      {
        partial: product,
        brand_match: brand,
        detected_brand_name: detectedBrand,
        missing,
        fallbacks: via === "browser_capture" ? ["paste_source", "manual"] : ["browser_capture", "paste_source", "manual"],
      },
    );
  }
  const structured = results.some((r) => !["open-graph", "browser-images", "html-price", "embedded-json"].includes(r.id));
  if (!structured) warnings.push("Only basic page metadata (Open Graph) was available — please double-check every field.");
  if (!product.current_price) warnings.push("No price was found on the page. Enter the current price manually.");
  else if (!product.original_price) warnings.push("Only one price was found, so it was saved as the current price. If the product is discounted, add the original price yourself.");

  return json({
    ok: true,
    via,
    product: { ...product, source_url: url.toString(), final_url: finalUrl.toString() },
    brand_match: brand,
    detected_brand_name: detectedBrand,
    sources: results.map((r) => r.id),
    field_sources: fieldSources,
    missing,
    warnings,
  });
}

/** When the HTML page is refused, try official public product APIs before giving up. */
async function tryPublicApis(supabase: Supa, url: URL) {
  const hit = await publicApiFallback(url, fetchJsonFn);
  if (!hit) return null;
  return buildResult(supabase, url, url, [hit], ["The product page itself was not readable, so data came from the store's public product API."], "public_api");
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
async function handleImport(supabase: Supa, rawUrl: unknown) {
  const url = validateUrl(rawUrl);
  if (typeof url === "string") return fail("invalid_url", url);

  let res: Response;
  try {
    res = await timedFetch(url.toString(), { headers: BROWSER_HEADERS });
  } catch (e) {
    const viaApi = await tryPublicApis(supabase, url);
    if (viaApi) return viaApi;
    if ((e as Error).name === "AbortError") {
      return failHelpful(supabase, url, "timeout", `The store did not respond within ${FETCH_TIMEOUT_MS / 1000} seconds.`);
    }
    return failHelpful(supabase, url, "network_error", "Could not reach this website from the server. Check the URL.");
  }

  if ([401, 403, 429, 503].includes(res.status)) {
    const viaApi = await tryPublicApis(supabase, url);
    if (viaApi) return viaApi;
    return failHelpful(
      supabase, url, "blocked",
      `${url.hostname} does not allow automated server requests (HTTP ${res.status}). This is the store's own protection and dealox does not try to get around it.`,
      { status: res.status },
    );
  }
  if (res.status === 404 || res.status === 410) {
    return failHelpful(supabase, url, "not_found", "The product page was not found (HTTP 404). It may have been removed or the URL is incomplete.");
  }
  if (!res.ok) {
    const viaApi = await tryPublicApis(supabase, url);
    if (viaApi) return viaApi;
    return failHelpful(supabase, url, "http_error", `The store returned HTTP ${res.status}.`, { status: res.status });
  }
  const type = res.headers.get("content-type") ?? "";
  if (type && !/html|xml/i.test(type)) {
    return failHelpful(supabase, url, "not_html", `This URL returned "${type.split(";")[0]}" instead of a product page.`);
  }
  const bytes = await readLimited(res, MAX_HTML_BYTES);
  if (!bytes) return failHelpful(supabase, url, "http_error", "The page is too large to import.");
  const html = new TextDecoder("utf-8").decode(bytes);
  const finalUrl = new URL(res.url || url.toString());

  if (looksBlocked(html)) {
    const viaApi = await tryPublicApis(supabase, url);
    if (viaApi) return viaApi;
    return failHelpful(
      supabase, url, "blocked",
      `${finalUrl.hostname} answered with a bot-protection / verification page instead of the product. dealox does not try to solve or bypass it.`,
    );
  }

  const { results, warnings } = await runExtractors({ url, finalUrl, html, fetchJson: fetchJsonFn });
  return buildResult(supabase, url, finalUrl, results, warnings, "server_fetch");
}

/**
 * Browser capture: the admin opened the product page normally in their own
 * browser and sent its public structured data (JSON-LD, meta tags, images), or
 * pasted the page source. We only parse what they provide — nothing is fetched
 * from the blocked page.
 */
async function handleParse(supabase: Supa, rawUrl: unknown, rawHtml: unknown, rawImages: unknown) {
  const url = validateUrl(rawUrl);
  if (typeof url === "string") return fail("invalid_url", url);
  if (typeof rawHtml !== "string" || rawHtml.trim().length < 20) {
    return fail("invalid_request", "No page content was received.");
  }
  const html = rawHtml.slice(0, MAX_CAPTURE_CHARS);
  if (looksBlocked(html) && !/ld\+json|og:title/i.test(html)) {
    return failHelpful(supabase, url, "blocked", "The captured content is a verification page, not the product. Open the product page normally, let it finish loading, then capture again.");
  }
  const domImages = Array.isArray(rawImages) ? (rawImages.filter((u) => typeof u === "string").slice(0, 30) as string[]) : [];
  const { results, warnings } = await runExtractors({ url, finalUrl: url, html, fetchJson: fetchJsonFn, domImages });
  return buildResult(supabase, url, url, results, warnings, "browser_capture");
}

async function handleMirror(admin: Supa, urls: unknown) {
  if (!Array.isArray(urls) || urls.length === 0) return fail("invalid_request", "No image URLs provided.");
  const list = urls.slice(0, 12);
  const now = new Date();
  const folder = `products/imported/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  const results = await Promise.all(list.map(async (src) => {
    const u = validateUrl(src);
    if (typeof u === "string") return { source: src, ok: false, error: u };
    try {
      const res = await timedFetch(u.toString(), { headers: { ...BROWSER_HEADERS, Accept: "image/avif,image/webp,image/*,*/*;q=0.8", Referer: u.origin } }, 12000);
      if (!res.ok) return { source: src, ok: false, error: `HTTP ${res.status}` };
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
      const allowed: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };
      if (!allowed[type]) return { source: src, ok: false, error: `Unsupported type ${type || "unknown"}` };
      const bytes = await readLimited(res, MAX_IMAGE_BYTES);
      if (!bytes) return { source: src, ok: false, error: "Image larger than 5 MB" };
      const path = `${folder}/${crypto.randomUUID()}.${allowed[type]}`;
      const { error } = await admin.storage.from("media").upload(path, bytes, { contentType: type, upsert: false });
      if (error) return { source: src, ok: false, error: error.message };
      const { data } = admin.storage.from("media").getPublicUrl(path);
      return { source: src, ok: true, url: data.publicUrl, path };
    } catch (e) {
      return { source: src, ok: false, error: (e as Error).name === "AbortError" ? "Timed out" : "Download failed" };
    }
  }));
  return json({ ok: results.some((r) => r.ok), results });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("invalid_request", "Use POST.", {}, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // Caller-scoped client: RLS + is_admin() apply to the signed-in user.
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: isAdmin, error: adminErr } = await userClient.rpc("is_admin");
  if (adminErr || isAdmin !== true) {
    return fail("unauthorized", "Admin access is required.", {}, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_request", "Request body must be JSON.", {}, 400);
  }

  const action = body.action ?? "import";
  if (action === "import") return handleImport(userClient, body.url);
  if (action === "parse") return handleParse(userClient, body.url, body.html, body.images);
  if (action === "mirror") {
    const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    return handleMirror(adminClient, body.urls);
  }
  return fail("invalid_request", `Unknown action "${String(action)}".`, {}, 400);
});
