import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { useCatalogCounts, useCategories, useCategory } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import CategoryIcon from '../components/ui/CategoryIcon';
import DealListing from '../components/product/DealListing';
import { ErrorState } from '../components/ui/States';
import NotFoundPage from './NotFoundPage';
import { GENDERS, genderChildren, topLevelCategories, withChildren } from '../lib/categories';
import { cn } from '../lib/utils';

/**
 * /categories/:slug           a main category (all of its products, incl. Men/Women/Kids)
 * /categories/:slug/:gender   one gender subcategory, e.g. /categories/accessories/men
 * /categories/accessories-men (subcategory slug) redirects to the nested URL.
 */
export default function CategoryPage() {
  const { slug, gender } = useParams();
  const { t, pick, formatNumber } = useI18n();
  const category = useCategory(slug);
  const all = useCategories();
  const counts = useCatalogCounts();
  const main = category.data;
  const cats = all.data ?? [];

  const subs = useMemo(() => (main ? genderChildren(cats, main.id) : []), [cats, main]);
  const current = gender ? subs.find((s) => s.gender === gender) : main;
  const fixed = useMemo(() => {
    if (!current || !all.data) return null;
    return { categoryIds: gender ? [current.id] : withChildren(cats, current.id) };
  }, [current, gender, cats, all.data]);

  if (category.isLoading || all.isLoading) {
    return (
      <div className="container py-10">
        <div className="skeleton h-40 rounded-[28px]" />
      </div>
    );
  }
  if (category.isError) return <div className="container py-10"><ErrorState error={category.error} onRetry={category.refetch} /></div>;
  if (!main || !main.is_active) return <NotFoundPage title={t('categories.notFound')} />;

  // Old-style subcategory URL → canonical nested URL.
  if (main.gender && !gender) {
    const parent = cats.find((p) => p.id === main.parent_id);
    if (parent) return <Navigate to={`/categories/${parent.slug}/${main.gender}`} replace />;
  }
  if (gender && (!GENDERS.includes(gender) || !current)) return <NotFoundPage title={t('categories.notFound')} />;

  const base = `/categories/${main.slug}`;
  const mainName = pick(main, 'name');
  const name = pick(current, 'name');
  const stats = counts.data?.categories?.[current.id];
  const tabs = subs.length
    ? [
        { key: 'all', to: base, label: t('categories.all'), id: main.id, active: !gender },
        ...subs.map((s) => ({ key: s.gender, to: `${base}/${s.gender}`, label: t(`categories.gender.${s.gender}`), id: s.id, active: gender === s.gender })),
      ]
    : [];

  return (
    <>
      <Seo title={name} description={pick(current, 'description') || pick(main, 'description') || t('seo.categoryDesc', { name })} image={main.image_url || undefined} />
      <PageHero
        title={name}
        subtitle={pick(current, 'description') || (gender ? null : pick(main, 'description'))}
        crumbs={[
          { label: t('common.home'), to: '/' },
          { label: t('nav.categories'), to: '/categories' },
          ...(gender ? [{ label: mainName, to: base }, { label: t(`categories.gender.${gender}`) }] : [{ label: mainName }]),
        ]}
      >
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-white px-3 py-1.5 text-ink-600 ring-1 ring-ink-100">{stats?.count === 1 ? t('common.deal') : t('common.deals', { n: formatNumber(stats?.count ?? 0) })}</span>
          {stats?.max_discount > 0 && <span className="rounded-full bg-deal-500 px-3 py-1.5 font-semibold text-white">{t('common.upTo', { n: stats.max_discount })}</span>}
        </div>

        {tabs.length > 0 && (
          <nav aria-label={t('categories.shopBy')} className="mt-6 grid grid-cols-4 gap-2 sm:flex sm:max-w-xl">
            {tabs.map((x) => {
              const n = counts.data?.categories?.[x.id]?.count ?? 0;
              return (
                <Link
                  key={x.key}
                  to={x.to}
                  aria-current={x.active ? 'page' : undefined}
                  className={cn(
                    'flex flex-1 flex-col items-center justify-center rounded-2xl px-2 py-3 text-center ring-1 transition sm:px-4',
                    x.active ? 'bg-ink-700 text-white shadow-sm ring-ink-700' : 'bg-white text-ink-700 ring-ink-100 hover:-translate-y-0.5 hover:ring-ink-300',
                  )}
                >
                  <span className="text-sm font-semibold">{x.label}</span>
                  <span className={cn('text-[11px]', x.active ? 'text-white/70' : 'text-ink-400')}>{n === 1 ? t('common.deal') : t('common.deals', { n: formatNumber(n) })}</span>
                </Link>
              );
            })}
          </nav>
        )}

        <div className="scrollbar-none -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {topLevelCategories(cats).map((x) => (
            <Link key={x.id} to={`/categories/${x.slug}`} className={cn('chip shrink-0', x.id === main.id && 'chip-active')}>
              <CategoryIcon name={x.icon} className="h-3.5 w-3.5" />
              {pick(x, 'name')}
            </Link>
          ))}
        </div>
      </PageHero>
      <div className="container py-6 sm:py-8">
        {fixed && (
          <DealListing
            key={current.id}
            fixed={fixed}
            hideCategory
            emptyTitle={t('categories.noDeals')}
            emptyAction={
              <Link to={gender ? base : '/deals'} className="btn-primary">
                {gender ? t('categories.seeAll', { name: mainName }) : t('notFound.deals')}
              </Link>
            }
          />
        )}
      </div>
    </>
  );
}
