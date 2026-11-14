import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Shopping cart for dealox-owned products only.
// Stored in localStorage so it survives navigation, refreshes and other tabs.
// Prices/names here are only for display — the server re-reads every price and
// the stock when the order is placed (see place_order in migration 13).

const KEY = 'dealox-cart-v1';
export const MAX_QTY_PER_ITEM = 20;

const CartContext = createContext(null);

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((i) => i && typeof i.id === 'string' && Number.isInteger(i.qty) && i.qty > 0) : [];
  } catch {
    return [];
  }
}

const unitPrice = (p) => Number(p.discounted_price ?? p.original_price ?? p.price ?? 0);

/** Snapshot of what the cart needs to display a product. */
export function toCartItem(product, qty) {
  return {
    id: product.id,
    slug: product.slug,
    name_en: product.name_en,
    name_ar: product.name_ar,
    image: product.cover_image_url || product.images?.[0]?.url || null,
    price: unitPrice(product),
    original_price: Number(product.original_price),
    currency: product.currency || 'EGP',
    stock: product.stock_quantity ?? 0,
    qty,
  };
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

  const clampQty = (qty, stock) => Math.max(1, Math.min(Number(qty) || 1, MAX_QTY_PER_ITEM, Math.max(0, stock ?? MAX_QTY_PER_ITEM)));

  /** Adds (or increases) a product. Returns the quantity now in the cart. */
  const add = useCallback((product, qty = 1) => {
    let result = 0;
    setItems((list) => {
      const snapshot = toCartItem(product, 0);
      const existing = list.find((i) => i.id === product.id);
      const nextQty = clampQty((existing?.qty || 0) + qty, snapshot.stock);
      result = nextQty;
      if (existing) return list.map((i) => (i.id === product.id ? { ...i, ...snapshot, qty: nextQty } : i));
      return [...list, { ...snapshot, qty: nextQty }];
    });
    return result;
  }, []);

  const setQty = useCallback((id, qty) => {
    setItems((list) => list.map((i) => (i.id === id ? { ...i, qty: clampQty(qty, i.stock) } : i)));
  }, []);

  const remove = useCallback((id) => setItems((list) => list.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  /** Refresh prices/stock/names from the server (cart page & checkout). */
  const sync = useCallback((freshProducts) => {
    const byId = new Map(freshProducts.map((p) => [p.id, p]));
    setItems((list) =>
      list.map((i) => {
        const p = byId.get(i.id);
        if (!p) return { ...i, unavailable: true };
        const snap = toCartItem(p, i.qty);
        return { ...i, ...snap, qty: i.qty, unavailable: false };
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
