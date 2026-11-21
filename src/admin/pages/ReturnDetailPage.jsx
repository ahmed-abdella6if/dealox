import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, ImageOff, Loader2, Phone, Receipt, Save, User } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { getReturn, getReturnPhotos, updateReturn } from '../api';
import { PageHeader } from '../components/ui';
import { ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import ReturnStatusBadge from '../../components/returns/ReturnStatusBadge';
import { REFUND_METHODS, RETURN_STATUSES } from '../../lib/returns';
import VariantText from '../../components/product/VariantText';
import { OrderStatusBadge } from './OrdersPage';

export default function ReturnDetailPage() {
  const { id } = useParams();
  const { t, pick, formatPrice, formatDate } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const req = useQuery({ queryKey: ['admin-return', id], queryFn: () => getReturn(id) });
  const photos = useQuery({ queryKey: ['admin-return-photos', id], queryFn: () => getReturnPhotos(id), staleTime: 30 * 60_000 });
  const r = req.data;
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (r) {
      setForm({
        status: r.status,
        refundAmount: r.refund_amount ?? '',
        refundMethod: r.refund_method ?? '',
        refundReference: r.refund_reference ?? '',
        adminNote: r.admin_note ?? '',
      });
    }
  }, [r]);

  if (req.isLoading || (r && !form)) return <div className="skeleton h-[60vh] rounded-3xl" />;
  if (req.isError) return <ErrorState error={req.error} onRetry={req.refetch} />;
  if (!r) return <ErrorState error={{ message: t('admin.returns.notFound') }} />;

  const o = r.ord;
  const currency = o.currency;
  // What the customer actually paid per unit (offer discounts spread over the line).
  const paidUnit = (oi) => (Number(oi.line_total) - (Number(oi.discount_amount) || 0)) / (oi.quantity || 1);
  const itemsValue = Math.round(r.items.reduce((a, i) => a + paidUnit(i.order_item) * i.quantity, 0) * 100) / 100;
  const hasOfferDiscount = r.items.some((i) => Number(i.order_item.discount_amount) > 0);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty =
    form.status !== r.status ||
    String(form.refundAmount) !== String(r.refund_amount ?? '') ||
    form.refundMethod !== (r.refund_method ?? '') ||
    form.refundReference !== (r.refund_reference ?? '') ||
    form.adminNote !== (r.admin_note ?? '');
  const needsRefund = form.status === 'refunded';

  const save = async () => {
    if (needsRefund && (!(Number(form.refundAmount) > 0) || !form.refundMethod)) {
      toast(t('admin.returns.refundRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      await updateReturn(r.id, form);
      toast(t('admin.returns.updated'));
      ['admin-return', 'admin-returns', 'admin-returns-summary', 'admin-order'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      const msg = String(e.message || '');
      if (msg.startsWith('refund_exceeds_total')) toast(t('admin.returns.refundTooHigh', { max: formatPrice(Number(msg.split(':')[1] || 0), currency) }), 'error');
      else toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="mb-4">
        <Link to="/admin/returns" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
          <ArrowLeft className="flip-rtl h-4 w-4" /> {t('admin.nav.returns')}
        </Link>
      </div>
      <PageHeader
        title={<span dir="ltr" className="font-mono">{r.reference}</span>}
        subtitle={formatDate(r.created_at, { dateStyle: 'full', timeStyle: 'short' })}
        actions={<ReturnStatusBadge status={r.status} />}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold text-ink-800">{t('admin.returns.request')}</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink-400">{t('returns.type')}</dt>
                <dd className="font-semibold text-ink-800">{t(`returns.types.${r.request_type}`)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-400">{t('returns.reason')}</dt>
                <dd className="font-semibold text-ink-800">{t(`returns.reasons.${r.reason}`)}</dd>
              </div>
              {r.details && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-400">{t('returns.details')}</dt>
                  <dd className="whitespace-pre-wrap rounded-xl bg-cream-100 p-3 text-ink-700">{r.details}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold text-ink-800">{t('admin.returns.items')}</h2>
            <ul className="divide-y divide-ink-100">
              {r.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-3">
                  <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-cream-200">
                    {i.order_item.image_url ? <img src={i.order_item.image_url} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-auto mt-5 h-5 w-5 text-ink-200" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium text-ink-800">{pick({ name_en: i.order_item.product_name_en, name_ar: i.order_item.product_name_ar }, 'name')}</p>
                    <VariantText colorEn={i.order_item.color_name_en} colorAr={i.order_item.color_name_ar} size={i.order_item.size_label} className="text-xs font-semibold text-ink-600" />
                    <p className="text-xs text-ink-500" dir="ltr">
                      {i.quantity} × {formatPrice(i.order_item.unit_price, currency)}
                      <span className="text-ink-300"> · {t('admin.returns.ordered', { n: i.order_item.quantity })}</span>
                    </p>
                  </div>
                  <p className="font-semibold text-ink-800">{formatPrice(Number(i.order_item.unit_price) * i.quantity, currency)}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-ink-100 pt-3 text-sm">
              <span className="text-ink-500">{t('admin.returns.itemsValue')}</span>
              <span className="font-bold text-ink-800">{formatPrice(itemsValue, currency)}</span>
            </p>
            {hasOfferDiscount && <p className="mt-1 text-end text-[11px] text-deal-600">{t('offers.refundNote')}</p>}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink-800">
              <Camera className="h-4 w-4 text-gold-600" /> {t('returns.photos')}
            </h2>
            {photos.isLoading ? (
              <div className="skeleton h-28" />
            ) : photos.isError ? (
              <ErrorState error={photos.error} onRetry={photos.refetch} />
            ) : photos.data.length === 0 ? (
              <p className="text-sm text-ink-400">{t('admin.returns.noPhotos')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {photos.data.map((p) => (
                  <a key={p.path} href={p.url} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-xl bg-cream-200 ring-1 ring-ink-100 transition hover:ring-ink-400">
                    <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-ink-400">{t('admin.returns.photosPrivate')}</p>
          </section>
        </div>

        <div className="space-y-6">
          <div className="space-y-6 xl:sticky xl:top-24">
            <section className="card p-5 sm:p-6">
              <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink-800">
                <Receipt className="h-4 w-4 text-gold-600" /> {t('admin.returns.order')}
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/admin/orders/${o.id}`} className="font-mono font-bold text-ink-800 hover:underline" dir="ltr">{o.reference}</Link>
                  <OrderStatusBadge status={o.status} />
                </div>
                <p className="flex items-center gap-2 text-ink-700"><User className="h-3.5 w-3.5 text-ink-400" /> {o.full_name}</p>
                <p className="flex items-center gap-2" dir="ltr">
                  <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1.5 text-ink-700 hover:underline"><Phone className="h-3.5 w-3.5 text-ink-400" />{o.phone}</a>
                  <a href={`https://wa.me/2${o.phone}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">WhatsApp</a>
                </p>
                <p className="text-xs text-ink-500">
                  {t('admin.returns.orderTotal')}: <span className="font-semibold text-ink-800">{formatPrice(o.total, currency)}</span>
                  {o.delivered_at && <> · {t('returns.deliveredOn', { date: formatDate(o.delivered_at, { dateStyle: 'medium' }) })}</>}
                </p>
              </div>
            </section>

            <section className="card space-y-4 p-5 sm:p-6">
              <h2 className="font-semibold text-ink-800">{t('admin.returns.manage')}</h2>
              <div>
                <label htmlFor="rt-status" className="label">{t('admin.returns.status')}</label>
                <select id="rt-status" className="input" value={form.status} onChange={set('status')}>
                  {RETURN_STATUSES.map((st) => (
                    <option key={st} value={st}>{t(`returns.status.${st}`)}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rt-amount" className="label">
                    {t('admin.returns.refundAmount')}{needsRefund && <span className="text-deal-500"> *</span>}
                  </label>
                  <input id="rt-amount" type="number" min="0" step="0.01" inputMode="decimal" className="input" dir="ltr" value={form.refundAmount} onChange={set('refundAmount')} placeholder={String(itemsValue)} />
                </div>
                <div>
                  <label htmlFor="rt-method" className="label">
                    {t('admin.returns.refundMethod')}{needsRefund && <span className="text-deal-500"> *</span>}
                  </label>
                  <select id="rt-method" className="input" value={form.refundMethod} onChange={set('refundMethod')}>
                    <option value="">—</option>
                    {REFUND_METHODS.map((m) => (
                      <option key={m} value={m}>{t(`returns.methods.${m}`)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="rt-refref" className="label">{t('admin.returns.refundReference')}</label>
                <input id="rt-refref" className="input" maxLength={120} value={form.refundReference} onChange={set('refundReference')} placeholder={t('admin.returns.refundReferenceHint')} />
              </div>
              <div>
                <label htmlFor="rt-note" className="label">{t('admin.returns.adminNote')}</label>
                <textarea id="rt-note" rows={3} maxLength={1000} className="input" value={form.adminNote} onChange={set('adminNote')} placeholder={t('admin.returns.adminNoteHint')} />
              </div>
              <button type="button" className="btn-primary w-full" onClick={save} disabled={!dirty || saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('admin.common.save')}
              </button>
              {r.refunded_at && <p className="text-xs text-emerald-700">{t('admin.returns.refundedOn', { date: formatDate(r.refunded_at, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
              <p className="text-xs text-ink-400">{t('admin.returns.stockNote')}</p>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
