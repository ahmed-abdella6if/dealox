import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useBrands, useCatalogCounts } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import DealListing from '../components/product/DealListing';
import { SearchBox } from '../components/layout/Header';
import { BrandCard } from '../components/product/Cards';
import { EmptyState } from '../components/ui/States';

export default function SearchPage() {
  const { t, pick } = useI18n();
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const { data: brands = [] } = useBrands();
  const counts = useCatalogCounts();
  const fixed = useMemo(() => ({ q }), [q]);

  const matchedBrands = useMemo(() => {
    const term = q.toLowerCase();
    if (!term) return [];
    return brands.filter((b) => [b.name_en, b.name_ar, b.slug].some((v) => v?.toLowerCase().includes(term))).slice(0, 5);
  }, [brands, q]);

  return (
    <>
      <Seo title={q ? t('search.resultsFor', { q }) : t('search.title')} noindex />
      <PageHero title={q ? t('search.resultsFor', { q }) : t('search.start')} subtitle={q ? null : t('search.startHint')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('search.title') }]}>
        <SearchBox className="mt-6 max-w-xl" />
        {!q && brands.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-400">{t('search.suggestions')}:</span>
            {brands.slice(0, 6).map((b) => (
              <Link key={b.id} to={`/search?q=${encodeURIComponent(b.name_en)}`} className="chip py-1 text-xs">
                {pick(b, 'name')}
              </Link>
            ))}
          </div>
        )}
      </PageHero>
      <div className="container py-6 sm:py-8">
        {matchedBrands.length > 0 && (
          <section className="mb-8">
            <h2 className="label">{t('search.brandsMatched')}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {matchedBrands.map((b) => (
                <BrandCard key={b.id} brand={b} stats={counts.data?.brands?.[b.id]} />
              ))}
            </div>
          </section>
        )}
        {q ? (
          <DealListing
            key={q}
            fixed={fixed}
            defaultSort="popular"
            emptyTitle={t('search.empty', { q })}
            emptyText={t('search.emptyHint')}
            emptyAction={
              <Link to="/deals" className="btn-primary">
                {t('notFound.deals')}
              </Link>
            }
          />
        ) : (
          <EmptyState icon={SearchX} title={t('search.start')} text={t('search.startHint')} />
        )}
      </div>
    </>
  );
}
