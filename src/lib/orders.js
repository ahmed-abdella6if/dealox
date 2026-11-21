// Storefront ordering API (guest checkout, Cash on Delivery).
import { supabase } from './supabase';

const CART_PRODUCT = `id, slug, name_en, name_ar, cover_image_url, currency, original_price, discounted_price,
  stock_quantity, is_own_product, status, is_available, deal_starts_at, deal_expires_at,
  colors:product_colors(name_en, name_ar, hex, image_url), sizes:product_sizes(label, is_available)`;

/** Current server data for the products in the cart (prices, stock, availability). */
export async function fetchCartProducts(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('products').select(CART_PRODUCT).in('id', ids);
  if (error) throw error;
  const now = Date.now();
  return (data ?? []).filter(
    (p) =>
      p.is_own_product &&
      p.status === 'active' &&
      p.is_available &&
      (!p.deal_starts_at || new Date(p.deal_starts_at).getTime() <= now) &&
      (!p.deal_expires_at || new Date(p.deal_expires_at).getTime() > now),
  );
}

/**
 * Places the order. Only product ids and quantities are sent — the database
 * computes every price and total. The idempotency key makes retries safe.
 * Returns { ok, order } or { ok: false, code, productId?, available? }.
 */
export async function placeOrder({ idempotencyKey, customer, items, locale }) {
  const { data, error } = await supabase.rpc('place_order', {
    p_idempotency_key: idempotencyKey,
    p_customer: customer,
    p_items: items.map((i) => ({ product_id: i.id, quantity: i.qty, color: i.color?.name_en || null, size: i.size || null })),
    p_locale: locale,
  });
  if (!error) return { ok: true, order: data };
  const msg = String(error.message || '');
  const [code, productId, available] = msg.split(':');
  const known = ['invalid_phone', 'invalid_email', 'missing_field', 'empty_cart', 'too_many_items', 'too_many_orders',
    'invalid_quantity', 'product_unavailable', 'insufficient_stock', 'missing_idempotency_key',
    'choose_color', 'choose_size', 'invalid_variant'];
  return {
    ok: false,
    code: known.includes(code) ? code : 'network',
    field: code === 'missing_field' ? productId : undefined,
    productId: code === 'missing_field' ? undefined : productId,
    available: available !== undefined ? Number(available) : undefined,
    message: msg,
  };
}

export const LAST_ORDER_KEY = 'dealox-last-order';
