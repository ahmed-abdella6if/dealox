import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, ImageOff, Loader2, MapPin, Phone, Save, User } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { getOrder, updateOrder } from '../api';
import { PageHeader } from '../components/ui';
import { ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import { GOVERNORATES } from '../../lib/egypt';
import { ORDER_STATUSES, OrderStatusBadge, PaymentBadge } from './OrdersPage';
import { offerLabel } from '../../lib/offers';
import VariantText from '../../components/product/VariantText';
import ReturnStatusBadge from '../../components/returns/ReturnStatusBadge';

function Row({ label, value, dir }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-3 gap-3 py-2 text-sm">
      <dt className="text-ink-400">{label}</dt>
      <dd className="col-span-2 break-words font-medium text-ink-800" dir={dir}>{value}</dd>
    </div>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const { t, pick, formatPrice, formatDate, locale } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const order = useQuery({ queryKey: ['admin-order', id], queryFn: () => getOrder(id) });
  const o = order.data;
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (o) {
      setStatus(o.status);
      setPayment(o.payment_status);
    }
  }, [o]);

  if (order.isLoading) return <div className="skeleton h-[60vh] rounded-3xl" />;
  if (order.isError) return <ErrorState error={order.error} onRetry={order.refetch} />;
  if (!o) return <ErrorState error={{ message: t('admin.orders.notFound') }} />;

  const dirty = status !== o.status || payment !== o.payment_status;
  const cityLabel = (() => {
    const g = GOVERNORATES.find((x) => x.en === o.city);
    return g ? (locale === 'ar' ? g.ar : g.en) : o.city;
  })();

  const save = async () => {
    if (status === 'cancelled' && o.status !== 'cancelled' && !window.confirm(t('admin.orders.confirmCancel'))) return;
    setSaving(true);
    try {
      await updateOrder(o.id, { status: status !== o.status ? status : null, paymentStatus: payment !== o.payment_status ? payment : null });
      toast(t('admin.orders.updated'));
      ['admin-order', 'admin-orders', 'admin-orders-summary', 'admin-products'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      const msg = String(e.message || '');
      toast(msg.startsWith('insufficient_stock_to_restore') ? t('admin.orders.restoreFailed', { items: msg.split(':')[1] || '' }) : msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t('common.copied'));
    } catch {
      /* ignore */
    }
  };

  const fullAddress = [o.address, `${t('checkout.building')} ${o.building}`, o.floor && `${t('checkout.floor')} ${o.floor}`, o.apartment && `${t('checkout.apartment')} ${o.apartment}`, o.area, cityLabel]
    .filter(Boolean)
    .join('، ');

  return (
    <>
      <div className="mb-4">
        <Link to="/admin/orders" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
          <ArrowLeft className="flip-rtl h-4 w-4" /> {t('admin.nav.orders')}
        </Link>
      </div>
      <PageHeader
        title={<span dir="ltr" className="font-mono">{o.reference}</span>}
        subtitle={formatDate(o.created_at, { dateStyle: 'full', timeStyle: 'short' })}
        actions={
          <div className="flex items-center gap-2">
            <OrderStatusBadge status={o.status} />
            <PaymentBadge status={o.payment_status} />
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink-800">
              <User className="h-4 w-4 text-gold-600" /> {t('admin.orders.customer')}
            </h2>
            <dl className="divide-y divide-ink-100">
              <Row label={t('checkout.fullName')} value={o.full_name} />
              <div className="grid grid-cols-3 gap-3 py-2 text-sm">
                <dt className="text-ink-400">{t('checkout.phone')}</dt>
                <dd className="col-span-2 flex flex-wrap items-center gap-2 font-medium text-ink-800" dir="ltr">
                  <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="h-3.5 w-3.5" />{o.phone}</a>
                  <a href={`https://wa.me/2${o.phone}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">WhatsApp</a>
                </dd>
              </div>
              <Row label={t('checkout.email')} value={o.email} dir="ltr" />
            </dl>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold text-ink-800">
                <MapPin className="h-4 w-4 text-gold-600" /> {t('admin.orders.delivery')}
              </h2>
              <button type="button" className="btn-ghost btn-sm" onClick={() => copy(`${o.full_name} — ${o.phone}\n${fullAddress}${o.landmark ? `\n${o.landmark}` : ''}`)}>
                <Copy className="h-3.5 w-3.5" /> {t('admin.orders.copyAddress')}
              </button>
            </div>
            <dl className="divide-y divide-ink-100">
              <Row label={t('checkout.city')} value={cityLabel} />
              <Row label={t('checkout.area')} value={o.area} />
              <Row label={t('checkout.address')} value={o.address} />
              <Row label={t('checkout.building')} value={o.building} />
              <Row label={t('checkout.floor')} value={o.floor} />
              <Row label={t('checkout.apartment')} value={o.apartment} />
              <Row label={t('checkout.landmark')} value={o.landmark} />
              <Row label={t('checkout.notes')} value={o.notes} />
            </dl>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold text-ink-800">{t('admin.orders.items')}</h2>
            <ul className="divide-y divide-ink-100">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-3">
                  <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-cream-200">
                    {i.image_url ? <img src={i.image_url} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-auto mt-5 h-5 w-5 text-ink-200" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    {i.product_id ? (
                      <Link to={`/admin/products/${i.product_id}/edit`} className="line-clamp-2 text-sm font-medium text-ink-800 hover:underline">{pick({ name_en: i.product_name_en, name_ar: i.product_name_ar }, 'name')}</Link>
                    ) : (
                      <p className="line-clamp-2 text-sm font-medium text-ink-800">{pick({ name_en: i.product_name_en, name_ar: i.product_name_ar }, 'name')}</p>
                    )}
                    <VariantText colorEn={i.color_name_en} colorAr={i.color_name_ar} size={i.size_label} className="text-xs font-semibold text-ink-700" />
                    {i.sku && <p className="font-mono text-[10px] text-ink-400" dir="ltr">{i.sku}</p>}
                    <p className="text-xs text-ink-500" dir="ltr">{i.quantity} × {formatPrice(i.unit_price, o.currency)}</p>
                  </div>
                  <div className="text-end">
                    {Number(i.discount_amount) > 0 && <p className="text-xs text-ink-400 line-through">{formatPrice(i.line_total, o.currency)}</p>}
                    <p className="font-semibold text-ink-800">{formatPrice(i.line_total - (Number(i.discount_amount) || 0), o.currency)}</p>
                    {Number(i.discount_amount) > 0 && <p className="text-[11px] font-semibold text-deal-600">{t('offers.discount')} −{formatPrice(i.discount_amount, o.currency)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {o.returns?.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="mb-3 font-semibold text-ink-800">{t('admin.nav.returns')}</h2>
              <ul className="divide-y divide-ink-100">
                {o.returns.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link to={`/admin/returns/${r.id}`} className="font-mono text-sm font-bold text-ink-800 hover:underline" dir="ltr">{r.reference}</Link>
                    <span className="text-xs text-ink-500">{t(`returns.types.${r.request_type}`)} · {formatDate(r.created_at, { dateStyle: 'medium' })}</span>
                    <ReturnStatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <div className="space-y-6 xl:sticky xl:top-24">
            <section className="card p-5 sm:p-6">
              <h2 className="mb-3 font-semibold text-ink-800">{t('cart.summary')}</h2>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-ink-500">{t('cart.subtotalPlain')}</dt><dd>{formatPrice(o.subtotal, o.currency)}</dd></div>
                {Number(o.discount_total) > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">
                      {t('offers.discount')}
                      {o.offers?.length > 0 && <span className="block text-xs text-ink-400">{o.offers.map((x) => offerLabel(x, t, pick)).join(' · ')}</span>}
                    </dt>
                    <dd className="font-semibold text-deal-600">−{formatPrice(o.discount_total, o.currency)}</dd>
                  </div>
                )}
                <div className="flex justify-between"><dt className="text-ink-500">{t('cart.shipping')}</dt><dd className="font-semibold text-emerald-700">{formatPrice(o.shipping_fee, o.currency)}</dd></div>
                <div className="flex justify-between border-t border-ink-100 pt-2 text-base"><dt className="font-semibold">{t('cart.total')}</dt><dd className="font-bold">{formatPrice(o.total, o.currency)}</dd></div>
                <div className="flex justify-between text-xs"><dt className="text-ink-500">{t('checkout.payment')}</dt><dd className="font-semibold">{t('checkout.cod')}</dd></div>
              </dl>
            </section>

            <section className="card space-y-4 p-5 sm:p-6">
              <h2 className="font-semibold text-ink-800">{t('admin.orders.manage')}</h2>
              <div>
                <label htmlFor="ord-status" className="label">{t('admin.orders.orderStatus')}</label>
                <select id="ord-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>{t(`admin.orders.status.${st}`)}</option>
                  ))}
                </select>
                {status === 'cancelled' && o.status !== 'cancelled' && <p className="mt-1.5 text-xs text-gold-800">{t('admin.orders.cancelRestock')}</p>}
              </div>
              <div>
                <label htmlFor="ord-payment" className="label">{t('admin.orders.paymentStatus')}</label>
                <select id="ord-payment" className="input" value={payment} onChange={(e) => setPayment(e.target.value)}>
                  <option value="unpaid">{t('admin.orders.payment.unpaid')}</option>
                  <option value="paid">{t('admin.orders.payment.paid')}</option>
                </select>
              </div>
              <button type="button" className="btn-primary w-full" onClick={save} disabled={!dirty || saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('admin.common.save')}
              </button>
              <p className="text-xs text-ink-400">{t('admin.orders.lastChange', { date: formatDate(o.status_changed_at, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
