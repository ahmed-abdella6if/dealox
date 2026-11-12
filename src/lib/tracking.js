import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';
import { getSessionId } from './session';
import { trackEvent } from './analytics';

const viewed = new Set();

export async function trackProductView(product, locale) {
  if (!product?.id || viewed.has(product.id)) return;
  viewed.add(product.id);
  try {
    await supabase.rpc('track_product_view', {
      p_product_id: product.id,
      p_session_id: getSessionId(),
      p_referrer: document.referrer || null,
      p_locale: locale,
    });
  } catch {
    /* tracking must never break the page */
  }
  trackEvent('view_item', {
    currency: product.currency,
    value: Number(product.discounted_price ?? product.original_price),
    items: [{ item_id: product.id, item_name: product.name_en, item_brand: product.brand?.name_en }],
  });
}

/**
 * Records a Shop Now click. Uses fetch keepalive so the request survives the
 * navigation to the external store.
 */
export function trackExternalClick(product) {
  if (!product?.id) return;
  try {
    fetch(`${SUPABASE_URL}/rest/v1/rpc/track_external_click`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ p_product_id: product.id, p_session_id: getSessionId(), p_referrer: window.location.href }),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
  trackEvent('shop_now_click', {
    item_id: product.id,
    item_name: product.name_en,
    item_brand: product.brand?.name_en,
  });
}
