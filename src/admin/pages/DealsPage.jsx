import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Clock4, Info, Pencil, Power, RefreshCw, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { listProducts, runExpiry, updateProductFields } from '../api';
import { PageHeader, Pagination, StatusBadge } from '../components/ui';
import { EmptyState, ErrorState, Spinner } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import { cn, fromLocalInput, toLocalInput } from '../../lib/utils';

const TABS = ['live', 'scheduled', 'expired', 'inactive'];
const PAGE_SIZE = 25;

export default function DealsPage() {
  const { t, pick, formatPrice, formatDate } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'live';
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null); // { id, value }
  const [running, setRunning] = useState(false);

  const sort = tab === 'expired' ? 'deal_expires_at' : tab === 'live' ? 'deal_expires_at' : 'created_at';
  const list = useQuery({
    queryKey: ['admin-deals', tab, page],
    queryFn: () => listProducts({ deal: tab, sort, asc: tab === 'live', page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const counts = useQuery({
    queryKey: ['admin-deal-counts'],
    queryFn: async () => Object.fromEntries(await Promise.all(TABS.map(async (k) => [k, (await listProducts({ deal: k, pageSize: 1 })).count]))),
  });

  const refresh = () => {
    ['admin-deals', 'admin-deal-counts', 'admin-products', 'deals', 'deal-listing', 'catalog-counts', 'admin-stats'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const patch = async (p, fields, msg) => {
    try {
      await updateProductFields(p.id, fields);
      toast(msg || t('admin.common.saved'));
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const extend = (p) => {
    const base = p.deal_expires_at && new Date(p.deal_expires_at) > new Date() ? new Date(p.deal_expires_at) : new Date();
    const next = new Date(base.getTime() + 7 * 864e5).toISOString();
    patch(p, { deal_expires_at: next, ...(p.status === 'expired' ? { status: 'active' } : {}) });
  };

  const expireNow = async () => {
    setRunning(true);
    try {
      const n = await runExpiry();
      toast(t('admin.deals.expiredNow', { n }));
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const items = list.data?.items ?? [];

  return (
    <>
      <PageHeader
        title={t('admin.deals.title')}
        subtitle={t('admin.deals.sub')}
        actions={
          <button type="button" className="btn-outline" onClick={expireNow} disabled={running}>
            {running ? <Spinner /> : <RefreshCw className="h-4 w-4" />} {t('admin.deals.runExpiry')}
          </button>
        }
      />
      <p className="mb-5 flex items-start gap-2 rounded-2xl bg-white px-4 py-3 text-xs text-ink-500 ring-1 ring-ink-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" /> {t('admin.deals.autoNote')}
      </p>

      <div className="scrollbar-none mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setParams(k === 'live' ? {} : { tab: k }, { replace: true });
              setPage(0);
            }}
            className={cn('chip shrink-0', tab === k && 'chip-active')}
          >
            {t(`admin.deals.${k}`)}
            <span className={cn('rounded-full px-1.5 text-[11px]', tab === k ? 'bg-white/20' : 'bg-cream-200')}>{counts.data?.[k] ?? '…'}</span>
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        {list.isError ? (
          <div className="p-6">
            <ErrorState error={list.error} onRetry={list.refetch} />
          </div>
        ) : list.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Clock4} title={t('admin.deals.empty')} />
          </div>
        ) : (
          <ul className={cn('divide-y divide-ink-100/70', list.isFetching && 'opacity-60')}>
            {items.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-cream-200">{p.cover_image_url && <img src={p.cover_image_url} alt="" className="h-full w-full object-cover" />}</div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-800">{pick(p, 'name')}</p>
                    <p className="text-xs text-ink-400">
                      {p.brand ? pick(p.brand, 'name') : t('common.independent')} · {formatPrice(p.discounted_price ?? p.original_price, p.currency)}
                      {p.discount_percentage > 0 && <span className="ms-1 font-bold text-deal-600" dir="ltr">-{p.discount_percentage}%</span>}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <StatusBadge status={p.status} expiresAt={p.deal_expires_at} />
                  {editing?.id === p.id ? (
                    <span className="flex items-center gap-1">
                      <input type="datetime-local" className="input w-auto py-1.5 text-xs" value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} />
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => {
                          const iso = fromLocalInput(editing.value);
                          const reactivate = p.status === 'expired' && (!iso || new Date(iso) > new Date());
                          patch(p, { deal_expires_at: iso, ...(reactivate ? { status: 'active' } : {}) });
                          setEditing(null);
                        }}
                      >
                        {t('admin.common.save')}
                      </button>
                      <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-cream-200" onClick={() => setEditing(null)} aria-label={t('admin.common.cancel')}>
                        <X className="h-4 w-4" />
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setEditing({ id: p.id, value: toLocalInput(p.deal_expires_at) })} className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 px-3 py-1.5 text-xs text-ink-600 hover:bg-cream-200">
                      <Clock4 className="h-3.5 w-3.5" />
                      {p.deal_expires_at ? formatDate(p.deal_expires_at, { dateStyle: 'medium', timeStyle: 'short' }) : t('admin.deals.noExpiry')}
                    </button>
                  )}
                  <button type="button" className="btn-outline btn-sm" onClick={() => extend(p)} title={t('admin.deals.extend')}>
                    <CalendarPlus className="h-3.5 w-3.5" /> {t('admin.deals.extend')}
                  </button>
                  {p.deal_expires_at && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => patch(p, { deal_expires_at: null, ...(p.status === 'expired' ? { status: 'active' } : {}) })}>
                      {t('admin.deals.clearExpiry')}
                    </button>
                  )}
                  <button
                    type="button"
                    className={cn('btn-sm btn', p.status === 'active' ? 'bg-ink-50 text-ink-600 hover:bg-ink-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100')}
                    onClick={() => patch(p, { status: p.status === 'active' ? 'inactive' : 'active' })}
                  >
                    <Power className="h-3.5 w-3.5" /> {p.status === 'active' ? t('admin.common.deactivate') : t('admin.common.activate')}
                  </button>
                  <Link to={`/admin/products/${p.id}/edit`} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.edit')}>
                    <Pencil className="h-4 w-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.count ?? 0} onPage={setPage} />
      </div>
    </>
  );
}
