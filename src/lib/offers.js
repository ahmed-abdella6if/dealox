// "Buy X Get Y" offers (admin → Offers). The storefront only DISPLAYS offers;
// every discount is calculated by the database (quote_cart / place_order).
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

const OFFER_FIELDS = 'id, name_en, name_ar, buy_qty, get_qty, get_discount_percent, applies_to, product_ids, category_ids, brand_ids, include_affiliate, priority, starts_at, ends_at, created_at';

/** Live offers only (RLS hides inactive / scheduled / ended ones from visitors). */
export async function fetchLiveOffers() {
  const now = Date.now();
  const { data, error } = await supabase.from('offers').select(OFFER_FIELDS).eq('is_active', true);
  if (error) throw error;
  return (data ?? [])
    .filter((o) => (!o.starts_at || new Date(o.starts_at).getTime() <= now) && (!o.ends_at || new Date(o.ends_at).getTime() > now))
    .sort((a, b) => b.priority - a.priority || new Date(b.created_at) - new Date(a.created_at));
}

export const useLiveOffers = () => useQuery({ queryKey: ['offers'], queryFn: fetchLiveOffers, staleTime: 60_000 });

/**
 * Same rule as live_offer_for() in the database: highest priority, then newest.
 * Own products: real discount in the cart. Affiliate products: only offers marked
 * include_affiliate, shown as a label (the brand applies it on its own website).
 */
export function offerForProduct(offers, product) {
  if (!product || !offers?.length) return null;
  const own = !!product.is_own_product;
  const catId = product.category_id ?? product.category?.id ?? null;
  const parentId = product.category?.parent_id ?? null;
  const brandId = product.brand_id ?? product.brand?.id ?? null;
  return (
    offers.find(
      (o) =>
        (own || o.include_affiliate) &&
        (o.applies_to === 'all' ||
        (o.applies_to === 'products' && o.product_ids?.includes(product.id)) ||
        (o.applies_to === 'categories' && catId && (o.category_ids?.includes(catId) || (parentId && o.category_ids?.includes(parentId)))) ||
        (o.applies_to === 'brands' && brandId && o.brand_ids?.includes(brandId))),
    ) || null
  );
}

/** "Buy 1 Get 1 Free" / "Buy 2 Get 1 at 50% off" — or the admin's own name. */
export function offerLabel(offer, t, pick) {
  if (!offer) return '';
  const custom = pick ? pick(offer, 'name') : offer.name_en;
  if (custom) return custom;
  return offer.get_discount_percent >= 100
    ? t('offers.labelFree', { buy: offer.buy_qty, get: offer.get_qty })
    : t('offers.labelPercent', { buy: offer.buy_qty, get: offer.get_qty, pct: offer.get_discount_percent });
}

/** Units still needed to complete the next Buy X Get Y set (0 when complete). */
export function unitsToNextSet(offer, units) {
  const size = offer.buy_qty + offer.get_qty;
  const rest = units % size;
  return rest === 0 ? 0 : size - rest;
}

/** Server quote for the cart: { discount, lines, offers }. */
export async function quoteCart(items) {
  if (!items.length) return { discount: 0, lines: [], offers: [] };
  const { data, error } = await supabase.rpc('quote_cart', {
    p_items: items.map((i) => ({ product_id: i.id, quantity: i.qty })),
  });
  if (error) throw error;
  return data;
}

/** Live discount preview for the current cart items (re-quoted when items or quantities change). */
export function useCartQuote(items) {
  const key = items
    .filter((i) => !i.unavailable)
    .map((i) => `${i.id}:${i.qty}:${i.price}`)
    .sort()
    .join(',');
  const [quote, setQuote] = useState({ discount: 0, lines: [], offers: [], loading: false });
  useEffect(() => {
    let alive = true;
    const list = key ? key.split(',').map((s) => ({ id: s.split(':')[0], qty: Number(s.split(':')[1]) })) : [];
    if (!list.length) {
      setQuote({ discount: 0, lines: [], offers: [], loading: false });
      return undefined;
    }
    setQuote((q) => ({ ...q, loading: true }));
    const id = setTimeout(() => {
      quoteCart(list)
        .then((d) => alive && setQuote({ discount: Number(d?.discount) || 0, lines: d?.lines ?? [], offers: d?.offers ?? [], loading: false }))
        .catch(() => alive && setQuote({ discount: 0, lines: [], offers: [], loading: false, error: true }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [key]);
  const productDiscount = (productId) => Number(quote.lines.find((l) => l.product_id === productId)?.discount) || 0;
  // A product can have several lines (colors / sizes): spread its discount over them in order.
  const byKey = new Map();
  const left = new Map();
  for (const i of items) {
    if (i.unavailable) continue;
    if (!left.has(i.id)) left.set(i.id, productDiscount(i.id));
    const take = Math.min(left.get(i.id), i.price * i.qty);
    left.set(i.id, left.get(i.id) - take);
    byKey.set(i.key, Math.round(take * 100) / 100);
  }
  const lineDiscount = (key) => byKey.get(key) || 0;
  const lineOffer = (productId) => {
    const oid = quote.lines.find((l) => l.product_id === productId)?.offer_id;
    return oid ? quote.offers.find((o) => o.id === oid) || null : null;
  };
  return { ...quote, lineDiscount, lineOffer };
}
