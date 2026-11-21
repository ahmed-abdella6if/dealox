import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Shopping cart for dealox-owned products only.
// Stored in localStorage so it survives navigation, refreshes and other tabs.
// Prices/names here are only for display — the server re-reads every price, the
// stock and the chosen color / size when the order is placed (place_order).
//
// One line per product + color + size (`key`). Stock and the per-product limit
// count all colors / sizes of a product together, like the server does.

const KEY = 'dealox-cart-v1';
export const MAX_QTY_PER_ITEM = 20;

const CartContext = createContext(null);

export const variantKey = (id, color, size) => [id, color?.name_en || '', size || ''].join('|');

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw)
      ? raw
          .filter((i) => i && typeof i.id === 'string' && Number.isInteger(i.qty) && i.qty > 0)
          .map((i) => ({ ...i, key: i.key || variantKey(i.id, i.color, i.size) }))
      : [];
  } catch {
    return [];
  }
}

const unitPrice = (p) => Number(p.discounted_price ?? p.original_price ?? p.price ?? 0);

/** Snapshot of what the cart needs to display a product (+ chosen color / size). */
export function toCartItem(product, qty, variant = {}) {
  const color = variant.color
    ? { name_en: variant.color.name_en, name_ar: variant.color.name_ar || null, hex: variant.color.hex || null, image_url: variant.color.image_url || null }
    : null;
  const size = variant.size || null;
  return {
    key: variantKey(product.id, color, size),
    id: product.id,
    slug: product.slug,
    name_en: product.name_en,
    name_ar: product.name_ar,
    image: color?.image_url || product.cover_image_url || product.images?.[0]?.url || null,
    price: unitPrice(product),
    original_price: Number(product.original_price),
    currency: product.currency || 'EGP',
    stock: product.stock_quantity ?? 0,
    color,
    size,
    qty,
  };
}

/** Total quantity of one product across all its colors / sizes. */
export const productQty = (items, id, exceptKey) => items.reduce((n, i) => (i.id === id && i.key !== exceptKey ? n + i.qty : n), 0);

/** Does this cart line still match the product's colors / sizes? */
function variantProblem(item, p) {
  const colors = p.colors || [];
  const sizes = p.sizes || [];
  if (colors.length && !colors.some((c) => c.name_en.toLowerCase() === (item.color?.name_en || '').toLowerCase())) return true;
  if (sizes.length && !sizes.some((s) => s.is_available && s.label.toLowerCase() === (item.size || '').toLowerCase())) return true;
  return false;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* storage full or blocked — cart still works for this visit */
    }
  }, [items]);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === KEY) setItems(load());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Room left for a product: min(stock, 20) minus what its other lines already hold.
  const clampQty = (list, item, qty) => {
    const others = productQty(list, item.id, item.key);
    const cap = Math.min(MAX_QTY_PER_ITEM, Math.max(0, item.stock ?? MAX_QTY_PER_ITEM)) - others;
    return Math.max(1, Math.min(Number(qty) || 1, Math.max(1, cap)));
  };

  /** Adds (or increases) a product in a color / size. Returns the quantity of that line. */
  const add = useCallback((product, qty = 1, variant = {}) => {
    let result = 0;
    setItems((list) => {
      const snapshot = toCartItem(product, 0, variant);
      const existing = list.find((i) => i.key === snapshot.key);
      const nextQty = clampQty(list, snapshot, (existing?.qty || 0) + qty);
      result = nextQty;
      if (existing) return list.map((i) => (i.key === snapshot.key ? { ...i, ...snapshot, qty: nextQty } : i));
      return [...list, { ...snapshot, qty: nextQty }];
    });
    return result;
  }, []);

  const setQty = useCallback((key, qty) => {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, qty: clampQty(list, i, qty) } : i)));
  }, []);

  const remove = useCallback((key) => setItems((list) => list.filter((i) => i.key !== key)), []);
  const clear = useCallback(() => setItems([]), []);

  /** Refresh prices/stock/names/options from the server (cart page & checkout). */
  const sync = useCallback((freshProducts) => {
    const byId = new Map(freshProducts.map((p) => [p.id, p]));
    setItems((list) =>
      list.map((i) => {
        const p = byId.get(i.id);
        if (!p) return { ...i, unavailable: true };
        const color = i.color ? (p.colors || []).find((c) => c.name_en.toLowerCase() === i.color.name_en.toLowerCase()) || i.color : null;
        const snap = toCartItem(p, i.qty, { color, size: i.size });
        return { ...i, ...snap, key: i.key, qty: i.qty, unavailable: false, needsChoice: variantProblem(i, p) };
      }),
    );
  }, []);

  const value = useMemo(() => {
    const count = items.reduce((n, i) => n + i.qty, 0);
    const subtotal = items.filter((i) => !i.unavailable).reduce((sum, i) => sum + i.price * i.qty, 0);
    return { items, count, subtotal, shipping: 0, total: subtotal, add, setQty, remove, clear, sync };
  }, [items, add, setQty, remove, clear, sync]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
