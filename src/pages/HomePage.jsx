import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useCatalogCounts, useCategories, useDeals } from '../hooks/useCatalog';
import Seo, { SITE_URL } from '../components/ui/Seo';
import SectionHeader from '../components/ui/SectionHeader';
import BrandsMarquee from '../components/home/BrandsMarquee';
import ProductGrid from '../components/product/ProductGrid';
import { CategoryCard } from '../components/product/Cards';
import { topLevelCategories } from '../lib/categories';
import { cn } from '../lib/utils';
import { settingText, useSiteSettings } from '../lib/siteSettings';
import { EmptyState, ErrorState, GridSkeleton } from '../components/ui/States';

/** One homepage block: heading, product grid, and a "View all" link. */
function DealSection({ title, subtitle, to, query, count }) {
  const { t } = useI18n();
  const items = query.data?.items ?? [];
  if (!query.isLoading && !query.isError && items.length === 0) return null;
  return (
    <section className="container py-10 sm:py-14">
      <SectionHeader title={title} subtitle={subtitle} to={to} />
      {query.isLoading ? (
        <GridSkeleton count={count} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : (
        <ProductGrid items={items} />
      )}
      <Link to={to} className="btn-outline mt-6 w-full sm:hidden">
        {t('common.viewAll')} <ArrowRight className="flip-rtl h-4 w-4" />
      </Link>
    </section>
  );
}

export default function HomePage() {
  const { t, locale } = useI18n();
  // Slogan: the admin's text (Admin → Site settings) for this language, else the default.
  const siteSettings = useSiteSettings();
  const heroLine = settingText(siteSettings.data, 'hero_line', locale) || t('home.heroLine');
  const categories = useCategories();
  const counts = useCatalogCounts();

  const featured = useDeals({ featured: true, sort: 'newest', pageSize: 8 });
  const newest = useDeals({ sort: 'newest', sinceDays: 14, pageSize: 4 });
  const best = useDeals({ sort: 'discount', minDiscount: 30, pageSize: 4 });
  const popular = useDeals({ sort: 'popular', pageSize: 8 });

  const nothingYet =
    !featured.isLoading && !newest.isLoading && !best.isLoading && !popular.isLoading &&
    [featured, newest, best, popular].every((q) => !q.isError && (q.data?.items?.length ?? 0) === 0);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'dealox',
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <>
      <Seo jsonLd={jsonLd} />
      <h1 className="sr-only">{t('seo.homeTitle')}</h1>

      {/* Intro */}
      <section className="container pb-4 pt-10 text-center sm:pt-14">
        <p
          className={cn(
            'font-display font-semibold leading-tight tracking-normal text-ink-700 transition-opacity sm:tracking-wide',
            // Short slogans stay on one line (sized to fit); longer custom ones wrap.
            heroLine.length <= 48 ? 'whitespace-nowrap text-[clamp(0.6rem,3.2vw,2.25rem)]' : 'text-balance text-[clamp(1rem,4.2vw,2.25rem)]',
            siteSettings.isLoading && 'invisible',
          )}
        >
          {heroLine}
        </p>
      </section>

      {/* 1. Brands marquee */}
      <section className="border-b border-ink-100/60 py-5 sm:py-7">
        <BrandsMarquee />
      </section>

      {nothingYet && (
        <div className="container py-14">
          <EmptyState title={t('home.emptyTitle')} text={t('home.emptyText')} />
        </div>
      )}

      {/* 2–5. Deals */}
      <DealSection title={t('home.featured')} subtitle={t('home.featuredSub')} to="/deals" query={featured} count={8} />
      <DealSection title={t('home.newDeals')} subtitle={t('home.newDealsSub')} to="/new" query={newest} count={4} />
      <DealSection title={t('home.best')} subtitle={t('home.bestSub')} to="/best-discounts" query={best} count={4} />
      <DealSection title={t('home.popular')} subtitle={t('home.popularSub')} to="/popular" query={popular} count={8} />

      {/* 6. Categories */}
      {(categories.isLoading || (categories.data?.length ?? 0) > 0) && (
        <section className="container py-10 sm:py-14">
          <SectionHeader title={t('home.categories')} subtitle={t('home.categoriesSub')} to="/categories" />
          {categories.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton h-20 rounded-2xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {topLevelCategories(categories.data).map((c) => (
                <CategoryCard key={c.id} category={c} stats={counts.data?.categories?.[c.id]} variant="compact" />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
