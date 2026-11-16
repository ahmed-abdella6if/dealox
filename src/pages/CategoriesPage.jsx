import { Link } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useCatalogCounts, useCategories } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { CategoryCard } from '../components/product/Cards';
import { EmptyState, ErrorState } from '../components/ui/States';
import { genderChildren, topLevelCategories } from '../lib/categories';

export default function CategoriesPage() {
  const { t } = useI18n();
  const categories = useCategories();
  const counts = useCatalogCounts();
  const all = categories.data ?? [];
  const mains = topLevelCategories(all);

  return (
    <>
      <Seo title={t('categories.title')} description={t('categories.sub')} />
      <PageHero title={t('categories.title')} subtitle={t('categories.sub')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('nav.categories') }]} />
      <div className="container py-8 sm:py-12">
        {categories.isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />
            ))}
          </div>
        ) : categories.isError ? (
          <ErrorState error={categories.error} onRetry={categories.refetch} />
        ) : mains.length === 0 ? (
          <EmptyState icon={LayoutGrid} title={t('categories.empty')} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {mains.map((c) => {
              const subs = genderChildren(all, c.id);
              return (
                <div key={c.id}>
                  <CategoryCard category={c} stats={counts.data?.categories?.[c.id]} />
                  {subs.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {subs.map((s) => (
                        <Link key={s.id} to={`/categories/${c.slug}/${s.gender}`} className="chip px-3 py-1 text-xs">
                          {t(`categories.gender.${s.gender}`)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
