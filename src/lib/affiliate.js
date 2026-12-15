// Affiliate codes (Admin → Brands → Affiliate code) applied to shop links.
// A code is either link parameters ("tag=dealoxeg-21") or a deep link that
// contains {url} ("https://track.example.com/c/123?to={url}").

const PARAMS_RE = /^[\w.-]+=[^&=\s]+(&[\w.-]+=[^&=\s]+)*$/;
const cleanHost = (h) => String(h || '').toLowerCase().replace(/^www\d?\./, '');

/**
 * Tidies what the admin typed. Returns '' (no code), a valid code, or null (invalid).
 * A bare Amazon ID such as "dealoxeg-21" becomes "tag=dealoxeg-21".
 */
export function normalizeAffiliateCode(input, domains = []) {
  const v = String(input || '').trim().replace(/^[?&]+/, '');
  if (!v) return '';
  if (v.length > 500) return null;
  if (/^https:\/\/\S+$/i.test(v)) return v.includes('{url}') ? v : null;
  if (/^[\w-]+$/.test(v) && domains.some((d) => /(^|\.)amazon\./i.test(d))) return `tag=${v}`;
  return PARAMS_RE.test(v) ? v : null;
}

/** The code of the brand whose web address matches this link (most specific address wins). */
export function affiliateCodeFor(url, brands = []) {
  let host;
  try {
    host = cleanHost(new URL(url).hostname);
  } catch {
    return null;
  }
  let best = null;
  for (const b of brands) {
    if (!b.affiliate_code) continue;
    for (const d of (b.domains || []).map(cleanHost)) {
      if (d && (host === d || host.endsWith(`.${d}`)) && (!best || d.length > best.domain.length)) best = { domain: d, code: b.affiliate_code };
    }
  }
  return best?.code ?? null;
}

/**
 * Adds a code to a link. With keepExisting, a parameter already in the link is
 * left alone (links the admin entered by hand); otherwise ours replaces it.
 */
export function applyAffiliateCode(url, code, { keepExisting = false } = {}) {
  if (!url || !code) return url;
  if (code.includes('{url}')) return keepExisting ? url : code.replaceAll('{url}', encodeURIComponent(url));
  try {
    const u = new URL(url);
    for (const [k, v] of new URLSearchParams(code)) {
      if (!keepExisting || !u.searchParams.has(k)) u.searchParams.set(k, v);
    }
    return u.toString();
  } catch {
    return url;
  }
}

function hasRealHost(url) {
  try {
    return new URL(url).hostname.includes('.');
  } catch {
    return false;
  }
}

/** Final shop link: the product's own affiliate link wins, else its store link + the store's code. */
export function affiliateShopUrl(p, brands) {
  // Ignore a bare ID saved as a link ("https://dealoxeg-21"): it leads nowhere.
  const manual = hasRealHost(p?.affiliate_url) ? p.affiliate_url : null;
  const url = manual || p?.product_destination_url || p?.product_source_url || null;
  return url ? applyAffiliateCode(url, affiliateCodeFor(url, brands), { keepExisting: !!manual }) : null;
}
