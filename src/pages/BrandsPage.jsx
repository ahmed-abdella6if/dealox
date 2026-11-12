import { useMemo, useState } from 'react';
import { Search, Store } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useBrands, useCatalogCounts } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { BrandCard } from '../components/product/Cards';
import { EmptyState, ErrorState } from '../components/ui/States';

export default function BrandsPage() {
  const { t, pick } = useI18n();
  const brands = useBrands();
  const counts = useCatalogCounts();
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const all = brands.data ?? [];
    const filtered = term ? all.filter((b) => [b.name_en, b.name_ar, b.slug].some((v) => v?.toLowerCase().includes(term))) : all;
    return filtered;
  }, [brands.data, q]);

  // A–Z groups by the localised name
  const groups = useMemo(() => {
    const map = new Map();
    [...list]
      .sort((a, b) => pick(a, 'name').localeCompare(pick(b, 'name')))
      .forEach((b) => {
        const letter = pick(b, 'name').charAt(0).toUpperCase();
        if (!map.has(letter)) map.set(letter, []);
        map.get(letter).push(b);
      });
    return [...map.entries()];
  }, [list, pick]);

  return (
    <>
      <Seo title={t('brands.title')} description={t('brands.sub')} />
      <PageHero title={t('brands.title')} subtitle={t('brands.sub')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('nav.brands') }]}>
        <div className="relative mt-6 max-w-md">
          <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('brands.search')} className="input rounded-full py-3 ps-11" aria-label={t('brands.search')} />
        </div>
      </PageHero>
      <div className="container py-8 sm:py-12">
        {brands.isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="skeleton h-40 rounded-2xl" />
            ))}
          </div>
        ) : brands.isError ? (
          <ErrorState error={brands.error} onRetry={brands.refetch} />
        ) : list.length === 0 ? (
          <EmptyState icon={Store} title={q ? t('admin.common.noResults') : t('brands.empty')} />
        ) : (
          <div className="space-y-10">
            {groups.map(([letter, items]) => (
              <section key={letter}>
                <h2 className="mb-4 flex items-center gap-3 font-display text-2xl text-ink-800">
                  {letter}
                  <span className="h-px flex-1 bg-ink-100" />
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                  {items.map((b) => (
                    <BrandCard key={b.id} brand={b} stats={counts.data?.brands?.[b.id]} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
