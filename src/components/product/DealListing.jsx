import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { fetchDeals } from '../../lib/api';
import { useBrands, useCategories } from '../../hooks/useCatalog';
import { categoryTree, withChildren } from '../../lib/categories';
import { cn } from '../../lib/utils';
import ProductGrid from './ProductGrid';
import { EmptyState, ErrorState, GridSkeleton, Spinner } from '../ui/States';

const PAGE_SIZE = 24;
const DISCOUNTS = [0, 20, 30, 50, 70];

/**
 * Filterable, sortable, paginated deal grid. Filter state lives in the URL so
 * results are shareable and survive refresh.
 * fixed: params that the page forces (e.g. { brandId } on a brand page).
 */
export default function DealListing({
  fixed = {},
  defaultSort = 'newest',
  hideBrand = false,
  hideCategory = false,
  minDiscountFloor = 0,
  emptyTitle,
  emptyText,
  emptyAction,
}) {
  const { t, pick, formatNumber } = useI18n();
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const { data: brands = [] } = useBrands();
  const { data: categories = [] } = useCategories();

  const sort = params.get('sort') || defaultSort;
  const brandSlug = params.get('brand') || '';
  const categorySlug = params.get('category') || '';
  const minDiscount = Math.max(Number(params.get('min') || 0), minDiscountFloor);
  const pmin = params.get('pmin') || '';
  const pmax = params.get('pmax') || '';

  const brandId = brands.find((b) => b.slug === brandSlug)?.id;
  const categoryId = categories.find((c) => c.slug === categorySlug)?.id;
  // A main category also includes its Men / Women / Kids subcategories.
  const categoryIds = useMemo(() => withChildren(categories, categoryId), [categories, categoryId]);
  const waitingForLookup = (brandSlug && !brands.length) || (categorySlug && !categories.length);

  const query = useMemo(
    () => ({
      sort,
      minDiscount: minDiscount || undefined,
      minPrice: pmin || undefined,
      maxPrice: pmax || undefined,
      brandId: hideBrand ? undefined : brandId,
      categoryIds: hideCategory || !categoryId ? undefined : categoryIds,
      ...fixed,
    }),
    [sort, minDiscount, pmin, pmax, brandId, categoryId, categoryIds, hideBrand, hideCategory, fixed],
  );

  const result = useInfiniteQuery({
    queryKey: ['deal-listing', query],
    queryFn: ({ pageParam }) => fetchDeals({ ...query, page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last.page + 1) * last.pageSize < last.count ? last.page + 1 : undefined),
    enabled: !waitingForLookup,
  });

  const items = result.data?.pages.flatMap((p) => p.items) ?? [];
  const total = result.data?.pages[0]?.count ?? 0;

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => {
      if (v === '' || v === null || v === undefined || v === 0) next.delete(k);
      else next.set(k, String(v));
    });
    setParams(next, { replace: true });
  };

  const activeCount = [brandSlug && !hideBrand, categorySlug && !hideCategory, minDiscount > minDiscountFloor, pmin, pmax].filter(Boolean).length;
  const clearAll = () => update({ brand: '', category: '', min: '', pmin: '', pmax: '' });

  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawer]);

  const sortSelect = (
    <label className="relative flex items-center gap-2 text-sm">
      <span className="hidden text-ink-400 sm:inline">{t('filters.sort')}</span>
      <select value={sort} onChange={(e) => update({ sort: e.target.value === defaultSort ? '' : e.target.value })} className="input w-auto cursor-pointer rounded-full py-2 pe-9 font-medium">
        <option value="newest">{t('filters.newest')}</option>
        <option value="discount">{t('filters.discount')}</option>
        <option value="popular">{t('filters.popular')}</option>
        <option value="priceLow">{t('filters.priceLow')}</option>
        <option value="priceHigh">{t('filters.priceHigh')}</option>
        <option value="endingSoon">{t('filters.endingSoon')}</option>
      </select>
    </label>
  );

  const filterControls = (
    <>
      {!hideBrand && (
        <div>
          <span className="label lg:sr-only">{t('filters.brand')}</span>
          <select value={brandSlug} onChange={(e) => update({ brand: e.target.value })} className="input cursor-pointer rounded-full py-2 lg:w-44">
            <option value="">{t('filters.allBrands')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.slug}>
                {pick(b, 'name')}
              </option>
            ))}
          </select>
        </div>
      )}
      {!hideCategory && (
        <div>
          <span className="label lg:sr-only">{t('filters.category')}</span>
          <select value={categorySlug} onChange={(e) => update({ category: e.target.value })} className="input cursor-pointer rounded-full py-2 lg:w-48">
            <option value="">{t('filters.allCategories')}</option>
            {categoryTree(categories).map(({ category: c, depth }) => (
              <option key={c.id} value={c.slug}>
                {depth ? `   ${c.gender ? t(`categories.gender.${c.gender}`) : pick(c, 'name')}` : pick(c, 'name')}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <span className="label lg:sr-only">{t('filters.minDiscount')}</span>
        <div className="flex flex-wrap gap-1.5">
          {DISCOUNTS.filter((d) => d === 0 || d > minDiscountFloor).map((d) => {
            const active = (d === 0 && minDiscount <= minDiscountFloor) || (d > 0 && minDiscount === d);
            return (
              <button key={d} type="button" onClick={() => update({ min: d })} className={cn('chip py-1.5 text-xs', active && 'chip-active')}>
                {d === 0 ? t('filters.any') : `${d}%+`}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <span className="label lg:sr-only">{t('filters.priceRange')}</span>
        <PriceInputs pmin={pmin} pmax={pmax} onApply={(a, b) => update({ pmin: a, pmax: b })} />
      </div>
    </>
  );

  return (
    <div>
      {/* Toolbar */}
      <div className="sticky top-[64px] z-20 -mx-4 mb-6 border-b border-ink-100/70 bg-cream-50/90 px-4 py-3 backdrop-blur-md sm:top-[72px] lg:static lg:mx-0 lg:rounded-2xl lg:border lg:bg-white lg:px-4 lg:shadow-card">
        <div className="flex items-center justify-between gap-3">
          <div className="hidden flex-1 flex-wrap items-center gap-2.5 lg:flex">{filterControls}</div>
          <button type="button" onClick={() => setDrawer(true)} className="btn-outline btn-sm lg:hidden">
            <SlidersHorizontal className="h-4 w-4" />
            {t('filters.title')}
            {activeCount > 0 && <span className="grid h-5 w-5 place-items-center rounded-full bg-ink-700 text-[10px] text-white">{activeCount}</span>}
          </button>
          {sortSelect}
        </div>
        <div className="mt-2 flex items-center gap-3 text-xs text-ink-400">
          {!result.isLoading && <span>{t('listing.results', { n: formatNumber(total) })}</span>}
          {activeCount > 0 && (
            <button type="button" onClick={clearAll} className="font-semibold text-ink-600 underline-offset-2 hover:underline">
              {t('filters.clear')}
            </button>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-ink-900/40 backdrop-blur-sm" onClick={() => setDrawer(false)} aria-label={t('nav.close')} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] animate-fade-up overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-display text-xl">{t('filters.title')}</h3>
              <button type="button" onClick={() => setDrawer(false)} className="grid h-9 w-9 place-items-center rounded-full bg-cream-200" aria-label={t('nav.close')}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-5">{filterControls}</div>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={clearAll} className="btn-outline flex-1">
                {t('filters.clear')}
              </button>
              <button type="button" onClick={() => setDrawer(false)} className="btn-primary flex-1">
                {t('filters.show')}
              </button>
            </div>
          </div>
        </div>
      )}

      {result.isLoading || waitingForLookup ? (
        <GridSkeleton count={8} />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={emptyTitle || t('listing.empty')} text={emptyText || t('listing.emptyHint')} action={emptyAction} />
      ) : (
        <>
          <ProductGrid items={items} className={cn(result.isFetching && !result.isFetchingNextPage && 'opacity-60 transition-opacity')} />
          {result.hasNextPage && (
            <div className="mt-10 flex justify-center">
              <button type="button" onClick={() => result.fetchNextPage()} disabled={result.isFetchingNextPage} className="btn-outline btn-lg min-w-[12rem]">
                {result.isFetchingNextPage ? <Spinner /> : t('common.loadMore')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PriceInputs({ pmin, pmax, onApply }) {
  const { t } = useI18n();
  const [a, setA] = useState(pmin);
  const [b, setB] = useState(pmax);
  useEffect(() => {
    setA(pmin);
    setB(pmax);
  }, [pmin, pmax]);
  const submit = (e) => {
    e.preventDefault();
    onApply(a && Number(a) > 0 ? a : '', b && Number(b) > 0 ? b : '');
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-1.5">
      <input type="number" min="0" inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} placeholder={t('filters.min')} className="input w-full rounded-full py-2 lg:w-20" aria-label={t('filters.min')} />
      <span className="text-ink-300">–</span>
      <input type="number" min="0" inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} placeholder={t('filters.max')} className="input w-full rounded-full py-2 lg:w-20" aria-label={t('filters.max')} />
      <button type="submit" className="btn-primary btn-sm py-2">
        {t('filters.apply')}
      </button>
    </form>
  );
}
