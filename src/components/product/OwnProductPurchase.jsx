import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Check, Minus, Plus, RotateCcw, ShoppingBag, Truck } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { MAX_QTY_PER_ITEM, productQty, useCart } from '../../lib/cart';
import { useToast } from '../ui/Toast';
import { cn, isDealLive } from '../../lib/utils';
import { OfferBadge } from './OfferBadge';
import { offerForProduct, useLiveOffers } from '../../lib/offers';

/**
 * Purchase box for products sold directly by dealox (is_own_product).
 * Affiliate products never render this — they keep the external Shop Now button.
 */
export default function OwnProductPurchase({ product, compact = false, color = null, size = null, onMissingOptions }) {
  const { t } = useI18n();
  const toast = useToast();
  const cart = useCart();
  const [qty, setQty] = useState(1);
  const { data: offers } = useLiveOffers();
  const offer = offerForProduct(offers, product);

  const stock = Math.max(0, product.stock_quantity ?? 0);
  const inCart = productQty(cart.items, product.id);
  const noSizeLeft = product.sizes?.length > 0 && !product.sizes.some((s) => s.is_available);
  const canBuy = isDealLive(product) && stock > 0 && !noSizeLeft;
  const maxQty = Math.max(0, Math.min(stock, MAX_QTY_PER_ITEM) - inCart);

  const addToCart = () => {
    if (!canBuy || maxQty < 1) return;
    if (onMissingOptions?.()) return;
    const n = Math.min(qty, maxQty);
    cart.add(product, n, { color, size });
    toast(t('cart.added', { n }), 'success');
    setQty(1);
  };

  if (compact) {
    return inCart > 0 ? (
      <Link to="/cart" className="btn-primary btn-lg w-full py-3 text-sm">
        <ShoppingBag className="h-4 w-4" /> {t('cart.viewCart', { n: inCart })}
      </Link>
    ) : (
      <button type="button" onClick={addToCart} disabled={!canBuy} className="btn-primary btn-lg w-full py-3 text-sm">
        <ShoppingBag className="h-4 w-4" /> {canBuy ? t('cart.addToCart') : t('cart.outOfStock')}
      </button>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      {offer && (
        <div className="rounded-2xl bg-deal-50 p-4 ring-1 ring-deal-100">
          <OfferBadge offer={offer} size="lg" />
          <p className="mt-2 text-sm text-deal-700">
            {offer.applies_to === 'products' && offer.product_ids?.length === 1 ? t('offers.productHintSingle', { n: offer.buy_qty + offer.get_qty }) : t('offers.productHint', { n: offer.buy_qty + offer.get_qty })}
          </p>
        </div>
      )}
      <p className={cn('flex items-center gap-2 text-sm font-semibold', !canBuy ? 'text-deal-600' : stock <= 5 ? 'text-gold-700' : 'text-emerald-700')}>
        <span className={cn('h-2 w-2 rounded-full', !canBuy ? 'bg-deal-500' : stock <= 5 ? 'bg-gold-500' : 'bg-emerald-500')} />
        {!canBuy ? t('cart.outOfStock') : stock <= 5 ? t('cart.onlyLeft', { n: stock }) : t('cart.inStock')}
      </p>

      {canBuy && (
        <div className="flex items-stretch gap-3">
          <div className="flex items-center rounded-full border border-ink-100 bg-white" role="group" aria-label={t('cart.quantity')}>
            <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-ink-600 hover:bg-cream-200 disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label={t('cart.decrease')}>
              <Minus className="h-4 w-4" />
            </button>
            <input
              type="number"
              min={1}
              max={Math.max(1, maxQty)}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(Number(e.target.value) || 1, Math.max(1, maxQty))))}
              className="w-10 bg-transparent text-center text-sm font-semibold text-ink-800 focus:outline-none"
              aria-label={t('cart.quantity')}
              dir="ltr"
            />
            <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-ink-600 hover:bg-cream-200 disabled:opacity-40" onClick={() => setQty((q) => Math.min(Math.max(1, maxQty), q + 1))} disabled={qty >= maxQty} aria-label={t('cart.increase')}>
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <button type="button" onClick={addToCart} disabled={maxQty < 1} className="btn-primary btn-lg flex-1">
            <ShoppingBag className="h-4 w-4" /> {t('cart.addToCart')}
          </button>
        </div>
      )}

      {inCart > 0 && (
        <Link to="/cart" className="flex items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4" /> {t('cart.inYourCart', { n: inCart })}
          </span>
          <span className="underline-offset-2 hover:underline">{t('cart.goToCart')}</span>
        </Link>
      )}
      {canBuy && maxQty < 1 && inCart > 0 && <p className="text-xs text-ink-400">{t('cart.maxReached')}</p>}

      <ul className="space-y-2 rounded-2xl bg-cream-100 p-4 text-sm text-ink-700">
        <li className="flex items-center gap-2.5">
          <Truck className="h-4 w-4 shrink-0 text-gold-600" /> <span className="font-semibold">{t('cart.freeDelivery')}</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Banknote className="h-4 w-4 shrink-0 text-gold-600" /> {t('cart.codNote')}
        </li>
        <li className="flex items-center gap-2.5">
          <RotateCcw className="h-4 w-4 shrink-0 text-gold-600" />
          <Link to="/returns-policy" className="underline-offset-2 hover:underline">{t('returns.productNote')}</Link>
        </li>
      </ul>
    </div>
  );
}
