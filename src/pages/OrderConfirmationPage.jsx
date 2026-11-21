import { useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Banknote, CheckCircle2, PhoneCall, Truck } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { LAST_ORDER_KEY } from '../lib/orders';
import Seo from '../components/ui/Seo';
import { offerLabel } from '../lib/offers';
import VariantText from '../components/product/VariantText';

/**
 * Shown after a successful order. Order data comes from the checkout response
 * (navigation state / sessionStorage) — customer data is never fetched from a
 * public endpoint.
 */
export default function OrderConfirmationPage() {
  const { reference } = useParams();
  const { state } = useLocation();
  const { t, pick, formatPrice, formatDate } = useI18n();

  const order = useMemo(() => {
    if (state?.order?.reference === reference) return state.order;
    try {
      const saved = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) || 'null');
      return saved?.reference === reference ? saved : null;
    } catch {
      return null;
    }
  }, [state, reference]);

  const currency = order?.currency || 'EGP';

  return (
    <>
      <Seo title={t('order.title')} noindex />
      <section className="container max-w-3xl py-10 sm:py-16">
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-6 font-display text-3xl text-ink-800 sm:text-4xl">{t('order.title')}</h1>
          <p className="mt-2 text-ink-500">{t('order.thanks')}</p>
          <div className="mx-auto mt-6 inline-flex flex-col items-center rounded-2xl bg-cream-200 px-6 py-4">
            <span className="text-xs font-semibold uppercase tracking-widest text-ink-400">{t('order.reference')}</span>
            <span className="mt-1 font-mono text-xl font-bold tracking-wider text-ink-800 sm:text-2xl" dir="ltr">{reference}</span>
            {order?.created_at && <span className="mt-1 text-xs text-ink-400">{formatDate(order.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</span>}
          </div>
          <p className="mt-3 text-xs text-ink-400">{t('order.keepReference')}</p>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {[
            [Banknote, t('order.payOnDelivery'), t('order.payOnDeliveryText', { total: order ? formatPrice(order.total, currency) : '' })],
            [PhoneCall, t('order.weWillCall'), t('order.weWillCallText')],
            [Truck, t('cart.freeDelivery'), t('order.freeText')],
          ].map(([Icon, title, text]) => (
            <div key={title} className="card p-4">
              <Icon className="h-5 w-5 text-gold-600" />
              <p className="mt-2 text-sm font-semibold text-ink-800">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-500">{text}</p>
            </div>
          ))}
        </div>

        {order && (
          <div className="card mt-6 p-5 sm:p-6">
            <h2 className="mb-4 font-semibold text-ink-800">{t('cart.summary')}</h2>
            <ul className="divide-y divide-ink-100">
              {order.items?.map((i, k) => (
                <li key={k} className="flex items-center gap-3 py-3">
                  <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-cream-200">{i.image_url && <img src={i.image_url} alt="" className="h-full w-full object-cover" />}</div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm text-ink-700">{pick(i, 'name')}</p>
                    <VariantText colorEn={i.color_name_en} colorAr={i.color_name_ar} size={i.size_label} className="text-[11px] text-ink-500" />
                    <p className="text-xs text-ink-400" dir="ltr">
                      {i.quantity} × {formatPrice(i.unit_price, currency)}
                    </p>
                  </div>
                  <div className="text-end">
                    {Number(i.discount) > 0 && <p className="text-[11px] text-ink-400 line-through">{formatPrice(i.line_total, currency)}</p>}
                    <p className="text-sm font-semibold text-ink-800">{formatPrice(i.line_total - (Number(i.discount) || 0), currency)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-2 border-t border-ink-100 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-500">{t('cart.subtotalPlain')}</dt>
                <dd>{formatPrice(order.subtotal, currency)}</dd>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-ink-500">
                    {t('offers.discount')}
                    {order.offers?.length > 0 && <span className="block text-xs text-ink-400">{order.offers.map((o) => offerLabel(o, t, pick)).join(' · ')}</span>}
                  </dt>
                  <dd className="font-semibold text-deal-600">−{formatPrice(order.discount, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-ink-500">{t('cart.shipping')}</dt>
                <dd className="font-semibold text-emerald-700">{t('cart.free')} ({formatPrice(0, currency)})</dd>
              </div>
              <div className="flex justify-between text-base">
                <dt className="font-semibold text-ink-800">{t('cart.total')}</dt>
                <dd className="font-bold text-ink-800">{formatPrice(order.total, currency)}</dd>
              </div>
              <div className="flex justify-between text-xs">
                <dt className="text-ink-500">{t('checkout.payment')}</dt>
                <dd className="font-semibold text-ink-700">{t('checkout.cod')}</dd>
              </div>
            </dl>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-ink-500">
          {t('returns.confirmationNote')}{' '}
          <Link to="/returns-policy" className="font-semibold underline underline-offset-2">{t('footer.returnsPolicy')}</Link>
        </p>

        <div className="mt-8 flex justify-center">
          <Link to="/deals" className="btn-primary btn-lg">
            {t('cart.continue')}
          </Link>
        </div>
      </section>
    </>
  );
}
