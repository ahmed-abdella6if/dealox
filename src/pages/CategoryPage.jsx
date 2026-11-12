import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { useCatalogCounts, useCategories, useCategory } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import CategoryIcon from '../components/ui/CategoryIcon';
import DealListing from '../components/product/DealListing';
import { ErrorState } from '../components/ui/States';
import NotFoundPage from './NotFoundPage';
import { cn } from '../lib/utils';

export default function CategoryPage() {
  const { slug } = useParams();
  const { t, pick, formatNumber } = useI18n();
  const category = useCategory(slug);
  const all = useCategories();
  const counts = useCatalogCounts();
  const c = category.data;
  const fixed = useMemo(() => (c ? { categoryId: c.id } : null), [c]);

  if (category.isLoading) {
    return (
      <div className="container py-10">
        <div className="skeleton h-40 rounded-[28px]" />
      </div>
    );
  }
  if (category.isError) return <div className="container py-10"><ErrorState error={category.error} onRetry={category.refetch} /></div>;
  if (!c || !c.is_active) return <NotFoundPage title={t('categories.notFound')} />;

  const name = pick(c, 'name');
  const stats = counts.data?.categories?.[c.id];

  return (
    <>
      <Seo title={name} description={pick(c, 'description') || t('seo.categoryDesc', { name })} image={c.image_url || undefined} />
      <PageHero
        title={name}
        subtitle={pick(c, 'description')}
        crumbs={[{ label: t('common.home'), to: '/' }, { label: t('nav.categories'), to: '/categories' }, { label: name }]}
      >
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-white px-3 py-1.5 text-ink-600 ring-1 ring-ink-100">{stats?.count === 1 ? t('common.deal') : t('common.deals', { n: formatNumber(stats?.count ?? 0) })}</span>
          {stats?.max_discount > 0 && <span className="rounded-full bg-deal-500 px-3 py-1.5 font-semibold text-white">{t('common.upTo', { n: stats.max_discount })}</span>}
        </div>
        <div className="scrollbar-none -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {(all.data ?? []).map((x) => (
            <Link key={x.id} to={`/categories/${x.slug}`} className={cn('chip shrink-0', x.id === c.id && 'chip-active')}>
              <CategoryIcon name={x.icon} className="h-3.5 w-3.5" />
              {pick(x, 'name')}
            </Link>
          ))}
        </div>
      </PageHero>
      <div className="container py-6 sm:py-8">
        {fixed && (
          <DealListing
            key={c.id}
            fixed={fixed}
            hideCategory
            emptyTitle={t('categories.noDeals')}
            emptyAction={
              <Link to="/deals" className="btn-primary">
                {t('notFound.deals')}
              </Link>
            }
          />
        )}
      </div>
    </>
  );
}
