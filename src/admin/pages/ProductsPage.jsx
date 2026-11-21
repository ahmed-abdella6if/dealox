import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Eye, ImageOff, Package, Pencil, PlusCircle, Power, Search, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { categoryTree, withChildren } from '../../lib/categories';
import { deleteProduct, deleteProducts, listBrandsAdmin, listCategoriesAdmin, listProducts, updateProductFields } from '../api';
import { ConfirmDialog, PageHeader, Pagination, StatusBadge } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import BulkBar from '../components/BulkBar';
import { cn, debounce } from '../../lib/utils';

const PAGE_SIZE = 20;

export default function ProductsPage() {
  const { t, pick, formatPrice, formatDate, formatNumber } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const toggleOne = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const filters = {
    q: params.get('q') || '',
    status: params.get('status') || '',
    brandId: params.get('brand') || '',
    categoryId: params.get('category') || '',
    type: params.get('type') || '',
    sort: params.get('sort') || 'created_at',
    asc: params.get('dir') === 'asc',
    page: Number(params.get('page') || 0),
    pageSize: PAGE_SIZE,
  };

  const paramsRef = useRef(params);
  paramsRef.current = params;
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

  const brands = useQuery({ queryKey: ['admin-brands'], queryFn: listBrandsAdmin });
  const categories = useQuery({ queryKey: ['admin-categories'], queryFn: listCategoriesAdmin });
  // Filtering by a main category also shows its Men / Women / Kids products.
  const categoryIds = filters.categoryId && filters.categoryId !== 'none' && categories.data ? withChildren(categories.data, filters.categoryId) : undefined;
  const products = useQuery({
    queryKey: ['admin-products', filters, categoryIds],
    queryFn: () => listProducts({ ...filters, categoryIds }),
    placeholderData: keepPreviousData,
    enabled: !filters.categoryId || filters.categoryId === 'none' || !!categories.data,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-products'] });
    qc.invalidateQueries({ queryKey: ['deals'] });
    qc.invalidateQueries({ queryKey: ['deal-listing'] });
    qc.invalidateQueries({ queryKey: ['catalog-counts'] });
  };

  const toggle = async (p) => {
    try {
      await updateProductFields(p.id, { status: p.status === 'active' ? 'inactive' : 'active' });
      toast(t('admin.products.toggled'));
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteProduct(confirm);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const doBulkDelete = async () => {
    setBusy(true);
    try {
      await deleteProducts([...selected]);
      toast(t('admin.bulk.deleted', { n: selected.size }));
      setSelected(new Set());
      setBulkConfirm(false);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const SortTh = ({ col, children, className }) => {
    const active = filters.sort === col;
    return (
      <th className={cn('px-3 py-3 font-semibold', className)}>
        <button type="button" onClick={() => setParam({ sort: col, dir: active && !filters.asc ? 'asc' : '' })} className={cn('inline-flex items-center gap-1 hover:text-ink-800', active && 'text-ink-800')}>
          {children}
          {active && (filters.asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
        </button>
      </th>
    );
  };

  const items = products.data?.items ?? [];

  return (
    <>
      <PageHeader
        title={t('admin.products.title')}
        subtitle={t('admin.products.sub')}
        actions={
          <Link to="/admin/products/new" className="btn-primary">
            <PlusCircle className="h-4 w-4" /> {t('admin.products.add')}
          </Link>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                pushSearch(e.target.value);
              }}
              placeholder={t('admin.common.search')}
              className="input ps-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <select className="input lg:w-40" value={filters.status} onChange={(e) => setParam({ status: e.target.value })}>
              <option value="">{t('admin.products.filterStatus')}</option>
              {['active', 'inactive', 'draft', 'expired'].map((s) => (
                <option key={s} value={s}>
                  {t(`admin.common.${s}`)}
                </option>
              ))}
            </select>
            <select className="input lg:w-44" value={filters.brandId} onChange={(e) => setParam({ brand: e.target.value })}>
              <option value="">{t('admin.products.filterBrand')}</option>
              <option value="none">— {t('admin.products.noBrand')} —</option>
              {(brands.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b, 'name')}
                </option>
              ))}
            </select>
            <select className="input lg:w-40" value={filters.type} onChange={(e) => setParam({ type: e.target.value })} aria-label={t('admin.products.filterType')}>
              <option value="">{t('admin.products.filterType')}</option>
              <option value="own">{t('admin.products.typeOwn')}</option>
              <option value="affiliate">{t('admin.products.typeAffiliate')}</option>
            </select>
            <select className="col-span-2 input sm:col-span-1 lg:w-48" value={filters.categoryId} onChange={(e) => setParam({ category: e.target.value })}>
              <option value="">{t('admin.products.filterCategory')}</option>
              {categoryTree(categories.data ?? []).map(({ category: c, depth }) => (
                <option key={c.id} value={c.id}>
                  {depth ? `   ${c.gender ? t(`categories.gender.${c.gender}`) : pick(c, 'name')}` : pick(c, 'name')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {products.isError ? (
          <div className="p-6">
            <ErrorState error={products.error} onRetry={products.refetch} />
          </div>
        ) : products.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Package}
              title={filters.q || filters.status || filters.brandId || filters.categoryId || filters.type ? t('admin.common.noResults') : t('admin.products.empty')}
              text={t('admin.products.emptyHint')}
              action={
                <Link to="/admin/products/new" className="btn-primary">
                  <PlusCircle className="h-4 w-4" /> {t('admin.products.add')}
                </Link>
              }
            />
          </div>
        ) : (
          <div className={cn('overflow-x-auto', products.isFetching && 'opacity-60')}>
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="bg-cream-100 text-start text-xs uppercase tracking-wide text-ink-400">
                <tr className="text-start">
                  <th className="w-10 ps-4 pe-0 py-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-ink-700"
                      aria-label={t('admin.bulk.selectPage')}
                      checked={items.length > 0 && items.every((p) => selected.has(p.id))}
                      ref={(el) => el && (el.indeterminate = items.some((p) => selected.has(p.id)) && !items.every((p) => selected.has(p.id)))}
                      onChange={(e) => setSelected((s) => { const n = new Set(s); items.forEach((p) => (e.target.checked ? n.add(p.id) : n.delete(p.id))); return n; })}
                    />
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">{t('admin.products.image')}</th>
                  <SortTh col="name_en" className="text-start">{t('admin.products.product')}</SortTh>
                  <th className="px-3 py-3 text-start font-semibold">{t('admin.products.brand')}</th>
                  <th className="px-3 py-3 text-start font-semibold">{t('admin.products.category')}</th>
                  <SortTh col="original_price" className="text-end">{t('admin.products.original')}</SortTh>
                  <SortTh col="effective_price" className="text-end">{t('admin.products.discounted')}</SortTh>
                  <SortTh col="discount_percentage" className="text-center">{t('admin.products.discount')}</SortTh>
                  <SortTh col="view_count" className="text-center">{t('admin.products.views')}</SortTh>
                  <th className="px-3 py-3 text-start font-semibold">{t('admin.common.status')}</th>
                  <SortTh col="created_at" className="text-start">{t('admin.common.created')}</SortTh>
                  <th className="px-4 py-3 text-end font-semibold">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100/70">
                {items.map((p) => (
                  <tr key={p.id} className={cn('transition hover:bg-cream-50', selected.has(p.id) && 'bg-gold-50/60')}>
                    <td className="ps-4 pe-0 py-2.5">
                      <input type="checkbox" className="h-4 w-4 accent-ink-700" checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} aria-label={t('admin.bulk.selectItem', { name: pick(p, 'name') })} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="h-14 w-11 overflow-hidden rounded-lg bg-cream-200">
                        {p.cover_image_url ? <img src={p.cover_image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <ImageOff className="m-auto mt-4 h-5 w-5 text-ink-200" />}
                      </div>
                    </td>
                    <td className="max-w-[260px] px-3 py-2.5">
                      <Link to={`/admin/products/${p.id}/edit`} className="line-clamp-2 font-medium text-ink-800 hover:underline">
                        {pick(p, 'name')}
                      </Link>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-ink-300" dir="ltr">/{p.slug}</p>
                      {p.is_own_product ? (
                        <span className={cn('mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1', p.stock_quantity > 0 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-deal-50 text-deal-600 ring-deal-100')}>
                          {t('admin.products.typeOwn')} · {p.stock_quantity > 0 ? t('admin.products.inStock', { n: p.stock_quantity }) : t('admin.products.outOfStock')}
                        </span>
                      ) : (
                        <span className="mt-1 inline-flex rounded-full bg-ink-50 px-2 py-0.5 text-[10px] font-semibold text-ink-500 ring-1 ring-ink-100">{t('admin.products.typeAffiliate')}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-600">{p.brand ? pick(p.brand, 'name') : <span className="text-ink-300">—</span>}</td>
                    <td className="px-3 py-2.5 text-ink-600">{p.category ? pick(p.category, 'name') : <span className="text-ink-300">—</span>}</td>
                    <td className="px-3 py-2.5 text-end text-ink-500">{formatPrice(p.original_price, p.currency)}</td>
                    <td className="px-3 py-2.5 text-end font-semibold text-ink-800">{p.discounted_price !== null ? formatPrice(p.discounted_price, p.currency) : '—'}</td>
                    <td className="px-3 py-2.5 text-center">
                      {p.discount_percentage > 0 ? <span className="rounded-full bg-deal-50 px-2 py-1 text-xs font-bold text-deal-600" dir="ltr">-{p.discount_percentage}%</span> : <span className="text-ink-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center text-xs text-ink-500">
                      {formatNumber(p.view_count)} / <span className="text-gold-600">{formatNumber(p.click_count)}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={p.status} expiresAt={p.deal_expires_at} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-400">{formatDate(p.created_at)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Link to={`/admin/products/${p.id}/edit`} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200 hover:text-ink-800" title={t('admin.common.edit')} aria-label={t('admin.common.edit')}>
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <a href={`/product/${p.slug}`} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200 hover:text-ink-800" title={t('admin.common.preview')} aria-label={t('admin.common.preview')}>
                          <Eye className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => toggle(p)}
                          className={cn('grid h-8 w-8 place-items-center rounded-lg hover:bg-cream-200', p.status === 'active' ? 'text-emerald-600' : 'text-ink-300')}
                          title={p.status === 'active' ? t('admin.common.deactivate') : t('admin.common.activate')}
                          aria-label={p.status === 'active' ? t('admin.common.deactivate') : t('admin.common.activate')}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setConfirm(p)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" title={t('admin.common.delete')} aria-label={t('admin.common.delete')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={filters.page} pageSize={PAGE_SIZE} total={products.data?.count ?? 0} onPage={(p) => setParam({ page: p || '' })} />
      </div>

      <BulkBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={() => setBulkConfirm(true)} />
      <ConfirmDialog
        open={bulkConfirm}
        title={t('admin.bulk.confirmProducts', { n: selected.size })}
        text={`${t('admin.bulk.productsNote')} ${t('admin.common.confirmDeleteText')}`}
        onConfirm={doBulkDelete}
        onCancel={() => setBulkConfirm(false)}
        busy={busy}
      />
      <ConfirmDialog
        open={!!confirm}
        title={t('admin.common.confirmDelete', { name: confirm ? pick(confirm, 'name') : '' })}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
        busy={busy}
      />
    </>
  );
}
