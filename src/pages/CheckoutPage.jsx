import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertTriangle, Banknote, Loader2, Lock, Truck } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useCart } from '../lib/cart';
import VariantText from '../components/product/VariantText';
import { LAST_ORDER_KEY, placeOrder } from '../lib/orders';
import { GOVERNORATES, normalizeEgyptMobile } from '../lib/egypt';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { useCartSync } from './CartPage';
import { cn } from '../lib/utils';
import { useCartQuote } from '../lib/offers';
import { CartOfferHints } from '../components/product/OfferBadge';

const KEY_STORAGE = 'dealox-checkout-key';

/** One idempotency key per checkout attempt; reused on retries so an order is never created twice. */
function getCheckoutKey() {
  try {
    let k = sessionStorage.getItem(KEY_STORAGE);
    if (!k) {
      k = crypto.randomUUID();
      sessionStorage.setItem(KEY_STORAGE, k);
    }
    return k;
  } catch {
    return crypto.randomUUID();
  }
}

const EMPTY = { full_name: '', phone: '', email: '', city: '', area: '', address: '', building: '', apartment: '', floor: '', landmark: '', notes: '' };
const REQUIRED = ['full_name', 'phone', 'city', 'area', 'address', 'building'];

function Input({ id, label, required, optional, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-deal-500"> *</span>}
        {optional && <span className="ms-1 font-normal normal-case tracking-normal text-ink-300">({optional})</span>}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs font-medium text-deal-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-ink-400">{hint}</p> : null}
    </div>
  );
}

export default function CheckoutPage() {
  const { t, pick, formatPrice, locale } = useI18n();
  const cart = useCart();
  const navigate = useNavigate();
  const { loading, problems } = useCartSync();
  const quote = useCartQuote(cart.items);
  const total = Math.max(0, cart.subtotal - quote.discount);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const submittingRef = useRef(false);
  const placedRef = useRef(false);

  useEffect(() => {
    getCheckoutKey();
  }, []);

  if (cart.items.length === 0 && !placedRef.current) return <Navigate to="/cart" replace />;

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const validate = () => {
    const e = {};
    REQUIRED.forEach((k) => {
      if (!form[k].trim()) e[k] = t('checkout.required');
    });
    if (form.full_name.trim() && form.full_name.trim().length < 2) e.full_name = t('checkout.nameShort');
    if (form.phone.trim() && !normalizeEgyptMobile(form.phone)) e.phone = t('checkout.phoneInvalid');
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = t('checkout.emailInvalid');
    if (form.address.trim() && form.address.trim().length < 5) e.address = t('checkout.addressShort');
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (submittingRef.current) return; // ignore double clicks
    setFormError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`co-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    if (problems.length) {
      setFormError(t('cart.fixProblems'));
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    const customer = {
      ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])),
      phone: normalizeEgyptMobile(form.phone),
    };
    const res = await placeOrder({ idempotencyKey: getCheckoutKey(), customer, items: cart.items, locale });
    if (res.ok) {
      placedRef.current = true;
      try {
        sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(res.order));
        sessionStorage.removeItem(KEY_STORAGE);
      } catch {
        /* ignore */
      }
      cart.clear(); // only after the order exists
      navigate(`/order/${res.order.reference}`, { replace: true, state: { order: res.order } });
      return;
    }
    submittingRef.current = false;
    setSubmitting(false);
    const item = cart.items.find((i) => i.id === res.productId);
    const name = item ? pick(item, 'name') : '';
    const messages = {
      invalid_phone: t('checkout.phoneInvalid'),
      invalid_email: t('checkout.emailInvalid'),
      missing_field: t('checkout.required'),
      insufficient_stock: t('checkout.errStock', { name, n: res.available ?? 0 }),
      product_unavailable: t('checkout.errUnavailable', { name }),
      too_many_orders: t('checkout.errTooMany'),
      empty_cart: t('cart.empty'),
      choose_color: t('checkout.errOptions', { name }),
      choose_size: t('checkout.errOptions', { name }),
      invalid_variant: t('checkout.errOptions', { name }),
    };
    if (res.code === 'invalid_phone') setErrors((x) => ({ ...x, phone: messages.invalid_phone }));
    if (res.code === 'invalid_email') setErrors((x) => ({ ...x, email: messages.invalid_email }));
    if (res.code === 'missing_field' && res.field) setErrors((x) => ({ ...x, [res.field]: messages.missing_field }));
    if (res.code === 'insufficient_stock' && item) cart.setQty(item.key, Math.max(1, res.available || 1));
    setFormError(messages[res.code] || t('checkout.errGeneric'));
  };

  const currency = cart.items[0]?.currency || 'EGP';
  const field = (k, props = {}) => (
    <input id={`co-${k}`} className={cn('input', errors[k] && 'input-error')} value={form[k]} onChange={set(k)} aria-invalid={!!errors[k]} {...props} />
  );

  return (
    <>
      <Seo title={t('checkout.title')} noindex />
      <PageHero title={t('checkout.title')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('cart.title'), to: '/cart' }, { label: t('checkout.title') }]} />
      <form onSubmit={submit} noValidate className="container grid gap-8 py-8 sm:py-12 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-semibold text-ink-800">{t('checkout.contact')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="co-full_name" label={t('checkout.fullName')} required error={errors.full_name}>
                {field('full_name', { autoComplete: 'name', maxLength: 120 })}
              </Input>
              <Input id="co-phone" label={t('checkout.phone')} required error={errors.phone} hint={t('checkout.phoneHint')}>
                {field('phone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '01X XXXX XXXX', dir: 'ltr', maxLength: 20 })}
              </Input>
              <Input id="co-email" label={t('checkout.email')} optional={t('checkout.optional')} error={errors.email} hint={t('checkout.emailHint')}>
                {field('email', { type: 'email', autoComplete: 'email', dir: 'ltr', maxLength: 254 })}
              </Input>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-semibold text-ink-800">{t('checkout.delivery')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="co-city" label={t('checkout.city')} required error={errors.city}>
                <select id="co-city" className={cn('input', errors.city && 'input-error')} value={form.city} onChange={set('city')}>
                  <option value="">{t('checkout.chooseCity')}</option>
                  {GOVERNORATES.map((g) => (
                    <option key={g.en} value={g.en}>
                      {locale === 'ar' ? g.ar : g.en}
                    </option>
                  ))}
                </select>
              </Input>
              <Input id="co-area" label={t('checkout.area')} required error={errors.area}>
                {field('area', { maxLength: 120, autoComplete: 'address-level3' })}
              </Input>
              <div className="sm:col-span-2">
                <Input id="co-address" label={t('checkout.address')} required error={errors.address} hint={t('checkout.addressHint')}>
                  {field('address', { maxLength: 300, autoComplete: 'street-address' })}
                </Input>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                <Input id="co-building" label={t('checkout.building')} required error={errors.building}>
                  {field('building', { maxLength: 40 })}
                </Input>
                <Input id="co-floor" label={t('checkout.floor')} optional={t('checkout.optional')}>
                  {field('floor', { maxLength: 20 })}
                </Input>
                <Input id="co-apartment" label={t('checkout.apartment')} optional={t('checkout.ifAny')}>
                  {field('apartment', { maxLength: 40 })}
                </Input>
              </div>
              <Input id="co-landmark" label={t('checkout.landmark')} optional={t('checkout.optional')}>
                {field('landmark', { maxLength: 200 })}
              </Input>
              <Input id="co-notes" label={t('checkout.notes')} optional={t('checkout.optional')}>
                <textarea id="co-notes" className="input min-h-[46px]" rows={2} value={form.notes} onChange={set('notes')} maxLength={500} />
              </Input>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold text-ink-800">{t('checkout.payment')}</h2>
            <div className="flex items-start gap-3 rounded-2xl border-2 border-ink-700 bg-cream-50 p-4">
              <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
              <div>
                <p className="font-semibold text-ink-800">{t('checkout.cod')}</p>
                <p className="mt-0.5 text-sm text-ink-500">{t('checkout.codText')}</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-1">
          <div className="card space-y-4 p-5 lg:sticky lg:top-24">
            <h2 className="font-display text-xl text-ink-800">{t('cart.summary')}</h2>
            <ul className="max-h-72 space-y-3 overflow-y-auto">
              {cart.items.map((i) => (
                <li key={i.key} className="flex items-center gap-3">
                  <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-cream-200">
                    {i.image && <img src={i.image} alt="" className="h-full w-full object-cover" />}
                    <span className="absolute -end-1 -top-1 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-ink-700 px-1 text-[10px] font-bold text-white" dir="ltr">{i.qty}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm text-ink-700">{pick(i, 'name')}</p>
                    <VariantText color={i.color} size={i.size} className="text-[11px] text-ink-400" />
                  </div>
                  <div className="text-end">
                    {quote.lineDiscount(i.key) > 0 && <p className="text-[11px] text-ink-400 line-through">{formatPrice(i.price * i.qty, i.currency)}</p>}
                    <p className="text-sm font-semibold text-ink-800">{formatPrice(i.price * i.qty - quote.lineDiscount(i.key), i.currency)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-ink-100 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-500">{t('cart.subtotal', { n: cart.count })}</dt>
                <dd className="font-medium">{formatPrice(cart.subtotal, currency)}</dd>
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
              <div className="flex justify-between text-xs">
                <dt className="text-ink-500">{t('checkout.payment')}</dt>
                <dd className="font-semibold text-ink-700">{t('checkout.cod')}</dd>
              </div>
            </dl>
            <CartOfferHints quote={quote} currency={currency} />
            {(formError || problems.length > 0) && (
              <p className="flex items-start gap-2 rounded-xl bg-deal-50 px-3 py-2.5 text-sm font-medium text-deal-700" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {formError || t('cart.fixProblems')}
              </p>
            )}
            {problems.length > 0 && (
              <Link to="/cart" className="block text-center text-sm font-semibold text-ink-700 underline">
                {t('checkout.reviewCart')}
              </Link>
            )}
            <button type="submit" className="btn-primary btn-lg w-full" disabled={submitting || loading || problems.length > 0}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              {submitting ? t('checkout.placing') : t('checkout.placeOrder', { total: formatPrice(total, currency) })}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-ink-400">
              <Truck className="h-3.5 w-3.5" /> {t('cart.freeDelivery')}
            </p>
          </div>
        </aside>
      </form>
    </>
  );
}
