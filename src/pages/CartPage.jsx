import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Banknote, ImageOff, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { MAX_QTY_PER_ITEM, productQty, useCart } from '../lib/cart';
import VariantText from '../components/product/VariantText';
import { fetchCartProducts } from '../lib/orders';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { EmptyState, Spinner } from '../components/ui/States';
import { cn } from '../lib/utils';
import { useCartQuote } from '../lib/offers';
import { CartOfferHints, OfferBadge } from '../components/product/OfferBadge';

/** Re-reads prices, stock and availability for everything in the cart. */
export function useCartSync() {
  const cart = useCart();
  const [state, setState] = useState({ loading: cart.items.length > 0, error: null });
  const ids = [...new Set(cart.items.map((i) => i.id))].sort().join(',');
  useEffect(() => {
    let alive = true;
    if (!ids) {
      setState({ loading: false, error: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true }));
    fetchCartProducts(ids.split(','))
      .then((products) => {
        if (!alive) return;
        cart.sync(products);
        setState({ loading: false, error: null });
      })
      .catch((error) => alive && setState({ loading: false, error }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const problems = cart.items.filter((i) => itemIssue(i, null, cart.items));
  return { ...state, problems };
}

/** Problem with a cart line (stock counts every color / size of the product together). */
export function itemIssue(item, t, items = []) {
  const say = (k, v) => (t ? t(k, v) : k);
  if (item.unavailable || item.stock <= 0) return say('cart.unavailable');
  if (item.needsChoice) return say('cart.chooseOptions');
  const total = productQty(items, item.id) || item.qty;
  if (item.stock < total) return say('cart.onlyLeft', { n: item.stock });
  return null;
}

export default function CartPage() {
  const { t, pick, formatPrice } = useI18n();
  const cart = useCart();
  const navigate = useNavigate();
  const { loading, problems } = useCartSync();
  const quote = useCartQuote(cart.items);
  const total = Math.max(0, cart.subtotal - quote.discount);

  const currency = cart.items[0]?.currency || 'EGP';

  return (
    <>
      <Seo title={t('cart.title')} noindex />
      <PageHero title={t('cart.title')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('cart.title') }]} />
      <div className="container py-8 sm:py-12">
        {cart.items.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title={t('cart.empty')}
            text={t('cart.emptyText')}
            action={
              <Link to="/deals" className="btn-primary">
                {t('cart.continue')} <ArrowRight className="flip-rtl h-4 w-4" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-3">
            <ul className="space-y-3 lg:col-span-2">
              {cart.items.map((item) => {
                const issue = itemIssue(item, t, cart.items);
                const max = Math.max(1, Math.min(item.stock || 1, MAX_QTY_PER_ITEM) - productQty(cart.items, item.id, item.key));
                return (
                  <li key={item.key} className={cn('card flex gap-4 p-3 sm:p-4', issue && 'ring-1 ring-deal-100')}>
                    <Link to={`/product/${item.slug}`} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-cream-200 sm:h-32 sm:w-28">
                      {item.image ? <img src={item.image} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-auto mt-10 h-6 w-6 text-ink-200" />}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={`/product/${item.slug}`} className="line-clamp-2 font-medium text-ink-800 hover:underline">
                          {pick(item, 'name')}
                        </Link>
                        <button type="button" onClick={() => cart.remove(item.key)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('cart.remove')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <VariantText color={item.color} size={item.size} className="mt-1 text-xs text-ink-500" />
                      <p className="mt-1 text-sm text-ink-500">
                        {formatPrice(item.price, item.currency)} <span className="text-xs text-ink-300">{t('cart.each')}</span>
                      </p>
                      {quote.lineOffer(item.id) && <OfferBadge offer={quote.lineOffer(item.id)} className="mt-1.5 self-start" />}
                      {issue && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-deal-600">
                          <AlertTriangle className="h-3.5 w-3.5" /> {issue}
                          {item.needsChoice && !item.unavailable && (
                            <Link to={`/product/${item.slug}`} className="underline underline-offset-2">{t('cart.chooseNow')}</Link>
                          )}
                        </p>
                      )}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                        <div className="flex items-center rounded-full border border-ink-100 bg-white" role="group" aria-label={t('cart.quantity')}>
                          <button type="button" className="grid h-9 w-9 place-items-center rounded-full text-ink-600 hover:bg-cream-200 disabled:opacity-40" onClick={() => cart.setQty(item.key, item.qty - 1)} disabled={item.qty <= 1} aria-label={t('cart.decrease')}>
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold" dir="ltr">{item.qty}</span>
                          <button type="button" className="grid h-9 w-9 place-items-center rounded-full text-ink-600 hover:bg-cream-200 disabled:opacity-40" onClick={() => cart.setQty(item.key, item.qty + 1)} disabled={item.unavailable || item.qty >= max} aria-label={t('cart.increase')}>
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="text-end">
                          {quote.lineDiscount(item.key) > 0 && <p className="text-xs text-ink-400 line-through">{formatPrice(item.price * item.qty, item.currency)}</p>}
                          <p className="font-bold text-ink-800">{formatPrice(item.price * item.qty - quote.lineDiscount(item.key), item.currency)}</p>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <aside className="lg:col-span-1">
              <div className="card space-y-4 p-5 lg:sticky lg:top-24">
                <h2 className="font-display text-xl text-ink-800">{t('cart.summary')}</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink-500">{t('cart.subtotal', { n: cart.count })}</dt>
                    <dd className="font-medium text-ink-800">{formatPrice(cart.subtotal, currency)}</dd>
                  </div>
                  {quote.discount > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ink-500">{t('offers.discount')}</dt>
                      <dd className="font-semibold text-deal-600">−{formatPrice(quote.discount, currency)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-ink-500">{t('cart.shipping')}</dt>
                    <dd className="font-semibold text-emerald-700">{t('cart.free')} ({formatPrice(0, currency)})</dd>
                  </div>
                  <div className="flex justify-between border-t border-ink-100 pt-3 text-base">
                    <dt className="font-semibold text-ink-800">{t('cart.total')}</dt>
                    <dd className="font-bold text-ink-800">{formatPrice(total, currency)}</dd>
                  </div>
                </dl>
                <CartOfferHints quote={quote} currency={currency} />
                {problems.length > 0 && <p className="rounded-xl bg-deal-50 px-3 py-2 text-xs font-medium text-deal-700">{t('cart.fixProblems')}</p>}
                <button type="button" className="btn-primary btn-lg w-full" disabled={loading || problems.length > 0} onClick={() => navigate('/checkout')}>
                  {loading ? <Spinner /> : null} {t('cart.checkout')} <ArrowRight className="flip-rtl h-4 w-4" />
                </button>
                <ul className="space-y-1.5 text-xs text-ink-500">
                  <li className="flex items-center gap-2"><Truck className="h-3.5 w-3.5 text-gold-600" /> {t('cart.freeDelivery')}</li>
                  <li className="flex items-center gap-2"><Banknote className="h-3.5 w-3.5 text-gold-600" /> {t('cart.codNote')}</li>
                </ul>
                <Link to="/deals" className="block text-center text-sm font-medium text-ink-500 hover:text-ink-800">
                  {t('cart.continue')}
                </Link>
              </div>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
