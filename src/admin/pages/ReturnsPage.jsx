import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BadgeCheck, Clock4, RotateCcw, Search, Wallet } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { listReturns, returnsSummary } from '../api';
import { PageHeader, Pagination } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import ReturnStatusBadge from '../../components/returns/ReturnStatusBadge';
import { RETURN_STATUSES } from '../../lib/returns';
import { cn, debounce } from '../../lib/utils';

const PAGE_SIZE = 20;

export default function ReturnsPage() {
  const { t, formatPrice, formatDate, formatNumber } = useI18n();
  const [params, setParams] = useSearchParams();
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const [search, setSearch] = useState(params.get('q') || '');

  const filters = { q: params.get('q') || '', status: params.get('status') || '', page: Number(params.get('page') || 0), pageSize: PAGE_SIZE };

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

  const list = useQuery({ queryKey: ['admin-returns', filters], queryFn: () => listReturns(filters), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const summary = useQuery({ queryKey: ['admin-returns-summary'], queryFn: returnsSummary, refetchInterval: 60_000 });
  const s = summary.data || {};
  const items = list.data?.items ?? [];
  const filtered = filters.q || filters.status;

  return (
    <>
      <PageHeader title={t('admin.returns.title')} subtitle={t('admin.returns.sub')} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [RotateCcw, t('admin.returns.total'), formatNumber(s.total ?? 0), 'ink'],
          [Clock4, t('admin.returns.pending'), formatNumber(s.pending ?? 0), 'gold', () => setParam({ status: 'pending' })],
          [BadgeCheck, t('admin.returns.approved'), formatNumber(s.approved ?? 0), 'ink', () => setParam({ status: 'approved' })],
          [Wallet, t('admin.returns.refundedAmount'), formatPrice(s.refunded_amount ?? 0, 'EGP'), 'green', () => setParam({ status: 'refunded' })],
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
        <div className="grid gap-2 border-b border-ink-100 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                pushSearch(e.target.value);
              }}
              placeholder={t('admin.returns.searchPlaceholder')}
              className="input ps-9"
              aria-label={t('admin.returns.searchPlaceholder')}
            />
          </div>
          <select className="input" value={filters.status} onChange={(e) => setParam({ status: e.target.value })} aria-label={t('admin.returns.status')}>
            <option value="">{t('admin.returns.allStatuses')}</option>
            {RETURN_STATUSES.map((st) => (
              <option key={st} value={st}>{t(`returns.status.${st}`)}</option>
            ))}
          </select>
        </div>
        {filtered && (
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-2 text-xs text-ink-500">
            <span>{t('admin.returns.results', { n: formatNumber(list.data?.count ?? 0) })}</span>
            <button type="button" className="font-semibold text-ink-700 hover:underline" onClick={() => setParams({}, { replace: true })}>
              {t('filters.clear')}
            </button>
          </div>
        )}

        {list.isError ? (
          <div className="p-6"><ErrorState error={list.error} onRetry={list.refetch} /></div>
        ) : list.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-14" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={RotateCcw} title={filtered ? t('admin.common.noResults') : t('admin.returns.empty')} text={filtered ? null : t('admin.returns.emptyText')} />
          </div>
        ) : (
          <div className={cn('overflow-x-auto', list.isFetching && 'opacity-60')}>
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-cream-100 text-xs uppercase tracking-wide text-ink-400">
                <tr>
                  {['request', 'order', 'customer', 'type', 'date', 'refund', 'status'].map((h) => (
                    <th key={h} className={cn('px-4 py-3 text-start font-semibold', h === 'refund' && 'text-end')}>{t(`admin.returns.col.${h}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100/70">
                {items.map((r) => (
                  <tr key={r.id} className="transition hover:bg-cream-50">
                    <td className="px-4 py-3">
                      <Link to={`/admin/returns/${r.id}`} className="font-mono text-xs font-bold text-ink-800 hover:underline" dir="ltr">{r.reference}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/admin/orders/${r.ord.id}`} className="font-mono text-xs text-ink-600 hover:underline" dir="ltr">{r.ord.reference}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-800">{r.ord.full_name}</p>
                      <p className="font-mono text-xs text-ink-400" dir="ltr">{r.ord.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-600">
                      <p className="font-semibold">{t(`returns.types.${r.request_type}`)} · {t('returns.itemsCount', { n: r.items.reduce((a, i) => a + i.quantity, 0) })}</p>
                      <p className="text-ink-400">{t(`returns.reasons.${r.reason}`)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-500">{formatDate(r.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="px-4 py-3 text-end font-semibold text-ink-800">{r.status === 'refunded' ? formatPrice(r.refund_amount, r.ord.currency) : '—'}</td>
                    <td className="px-4 py-3"><ReturnStatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={filters.page} pageSize={PAGE_SIZE} total={list.data?.count ?? 0} onPage={(p) => setParam({ page: p || '' })} />
      </div>
    </>
  );
}
