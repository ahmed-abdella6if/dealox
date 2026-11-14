import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Clock4, Receipt, Search, ShoppingBag, Wallet } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { listOrders, ordersSummary } from '../api';
import { PageHeader, Pagination } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { cn, debounce } from '../../lib/utils';

export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAGE_SIZE = 20;

export function OrderStatusBadge({ status }) {
  const { t } = useI18n();
  const styles = {
    pending: 'bg-gold-50 text-gold-800 ring-gold-200',
    confirmed: 'bg-ink-50 text-ink-700 ring-ink-200',
    processing: 'bg-ink-50 text-ink-700 ring-ink-200',
    shipped: 'bg-sky-50 text-sky-700 ring-sky-200',
    delivered: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    cancelled: 'bg-deal-50 text-deal-600 ring-deal-100',
  };
  return <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1', styles[status])}>{t(`admin.orders.status.${status}`)}</span>;
}

export function PaymentBadge({ status }) {
  const { t } = useI18n();
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1', status === 'paid' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-cream-200 text-ink-600 ring-ink-100')}>
      {t(`admin.orders.payment.${status}`)}
    </span>
  );
}

export default function OrdersPage() {
  const { t, formatPrice, formatDate, formatNumber } = useI18n();
  const [params, setParams] = useSearchParams();
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const [search, setSearch] = useState(params.get('q') || '');

  const filters = {
    q: params.get('q') || '',
    status: params.get('status') || '',
    payment: params.get('payment') || '',
    dateFrom: params.get('from') || '',
    dateTo: params.get('to') || '',
    page: Number(params.get('page') || 0),
    pageSize: PAGE_SIZE,
  };

  const setParam = (patch) => {
    const next = new URLSearchParams(paramsRef.current);
    Object.entries(patch).forEach(([k, v]) => (v === '' || v === null || v === undefined ? next.delete(k) : next.set(k, String(v))));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pushSearch = useMemo(() => debounce((v) => setParam({ q: v.trim() }), 350), []);
  const urlQ = params.get('q') || '';
  useEffect(() => setSearch((cur) => (cur.trim() === urlQ ? cur : urlQ)), [urlQ]);

  const orders = useQuery({ queryKey: ['admin-orders', filters], queryFn: () => listOrders(filters), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const summary = useQuery({
    queryKey: ['admin-orders-summary', filters.dateFrom, filters.dateTo],
    queryFn: () => ordersSummary({ dateFrom: filters.dateFrom, dateTo: filters.dateTo }),
    refetchInterval: 60_000,
  });
  const s = summary.data || {};
  const items = orders.data?.items ?? [];
  const filtered = filters.q || filters.status || filters.payment || filters.dateFrom || filters.dateTo;

  return (
    <>
      <PageHeader title={t('admin.orders.title')} subtitle={t('admin.orders.sub')} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [Receipt, t('admin.orders.totalOrders'), formatNumber(s.orders ?? 0), 'ink'],
          [Clock4, t('admin.orders.pendingOrders'), formatNumber(s.pending ?? 0), 'gold', () => setParam({ status: 'pending' })],
          [Wallet, t('admin.orders.totalSales'), formatPrice(s.sales ?? 0, 'EGP'), 'green'],
          [ShoppingBag, t('admin.orders.collected'), formatPrice(s.paid ?? 0, 'EGP'), 'ink'],
        ].map(([Icon, label, value, tone, onClick]) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            disabled={!onClick}
            className={cn('card flex items-start gap-3 p-4 text-start transition', onClick && 'hover:shadow-lift', tone === 'gold' && (s.pending ?? 0) > 0 && 'ring-2 ring-gold-300')}
          >
            <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tone === 'gold' ? 'bg-gold-50 text-gold-700' : tone === 'green' ? 'bg-emerald-50 text-emerald-600' : 'bg-ink-50 text-ink-700')}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-ink-400">{label}</span>
              <span className="mt-0.5 block truncate text-xl font-bold text-ink-800" dir="ltr">{summary.isLoading ? '…' : value}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="grid gap-2 border-b border-ink-100 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                pushSearch(e.target.value);
              }}
              placeholder={t('admin.orders.searchPlaceholder')}
              className="input ps-9"
              aria-label={t('admin.orders.searchPlaceholder')}
            />
          </div>
          <select className="input" value={filters.status} onChange={(e) => setParam({ status: e.target.value })} aria-label={t('admin.orders.orderStatus')}>
            <option value="">{t('admin.orders.allStatuses')}</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`admin.orders.status.${st}`)}
              </option>
            ))}
          </select>
          <select className="input" value={filters.payment} onChange={(e) => setParam({ payment: e.target.value })} aria-label={t('admin.orders.paymentStatus')}>
            <option value="">{t('admin.orders.allPayments')}</option>
            <option value="unpaid">{t('admin.orders.payment.unpaid')}</option>
            <option value="paid">{t('admin.orders.payment.paid')}</option>
          </select>
          <input type="date" className="input" value={filters.dateFrom} onChange={(e) => setParam({ from: e.target.value })} aria-label={t('admin.orders.from')} title={t('admin.orders.from')} />
          <input type="date" className="input" value={filters.dateTo} onChange={(e) => setParam({ to: e.target.value })} aria-label={t('admin.orders.to')} title={t('admin.orders.to')} />
        </div>
        {filtered && (
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-2 text-xs text-ink-500">
            <span>{t('admin.orders.results', { n: formatNumber(orders.data?.count ?? 0) })}</span>
            <button type="button" className="font-semibold text-ink-700 hover:underline" onClick={() => setParams({}, { replace: true })}>
              {t('filters.clear')}
            </button>
          </div>
        )}

        {orders.isError ? (
          <div className="p-6">
            <ErrorState error={orders.error} onRetry={orders.refetch} />
          </div>
        ) : orders.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Receipt} title={filtered ? t('admin.common.noResults') : t('admin.orders.empty')} text={filtered ? null : t('admin.orders.emptyText')} />
          </div>
        ) : (
          <div className={cn('overflow-x-auto', orders.isFetching && 'opacity-60')}>
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-cream-100 text-xs uppercase tracking-wide text-ink-400">
                <tr>
                  {['reference', 'customer', 'phone', 'date', 'total', 'method', 'paymentStatus', 'orderStatus'].map((h) => (
                    <th key={h} className={cn('px-4 py-3 text-start font-semibold', h === 'total' && 'text-end')}>
                      {t(`admin.orders.col.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100/70">
                {items.map((o) => (
                  <tr key={o.id} className="transition hover:bg-cream-50">
                    <td className="px-4 py-3">
                      <Link to={`/admin/orders/${o.id}`} className="font-mono text-xs font-bold text-ink-800 hover:underline" dir="ltr">
                        {o.reference}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/admin/orders/${o.id}`} className="font-medium text-ink-800 hover:underline">
                        {o.full_name}
                      </Link>
                      <p className="text-xs text-ink-400">{o.city} · {t('admin.orders.itemsCount', { n: o.item_count })}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-600" dir="ltr">{o.phone}</td>
                    <td className="px-4 py-3 text-xs text-ink-500">{formatDate(o.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="px-4 py-3 text-end font-semibold text-ink-800">{formatPrice(o.total, o.currency)}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-ink-500">{t('admin.orders.cod')}</td>
                    <td className="px-4 py-3"><PaymentBadge status={o.payment_status} /></td>
                    <td className="px-4 py-3"><OrderStatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={filters.page} pageSize={PAGE_SIZE} total={orders.data?.count ?? 0} onPage={(p) => setParam({ page: p || '' })} />
      </div>
    </>
  );
}
