import clsx from 'clsx';

export const cn = (...args) => clsx(...args);

export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export function isValidUrl(value) {
  if (!value) return false;
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\d?\./, '');
  } catch {
    return '';
  }
}

/** Live = visible in public listings right now. */
export function isDealLive(p, now = Date.now()) {
  if (!p) return false;
  if (p.status !== 'active' || p.is_available === false) return false;
  if (p.deal_starts_at && new Date(p.deal_starts_at).getTime() > now) return false;
  if (p.deal_expires_at && new Date(p.deal_expires_at).getTime() <= now) return false;
  return true;
}

export function isExpired(p, now = Date.now()) {
  return p?.status === 'expired' || (p?.deal_expires_at && new Date(p.deal_expires_at).getTime() <= now);
}

export function calcDiscount(original, discounted) {
  const o = Number(original);
  const d = Number(discounted);
  if (!o || o <= 0 || discounted === '' || discounted === null || discounted === undefined || Number.isNaN(d)) return 0;
  if (d >= o) return 0;
  return Math.round(((o - d) / o) * 100);
}

/** Customer redirect target: affiliate → destination → source. */
export function shopUrlOf(p) {
  // shop_url already carries the store's affiliate code (see fetchProductBySlug).
  return p?.shop_url || p?.affiliate_url || p?.product_destination_url || p?.product_source_url || null;
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** datetime-local value <-> ISO */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(v) {
  return v ? new Date(v).toISOString() : null;
}
