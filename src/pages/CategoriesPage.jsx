import { LayoutGrid } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useCatalogCounts, useCategories } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { CategoryCard } from '../components/product/Cards';
import { EmptyState, ErrorState } from '../components/ui/States';

export default function CategoriesPage() {
  const { t } = useI18n();
  const categories = useCategories();
  const counts = useCatalogCounts();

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
        ) : (categories.data?.length ?? 0) === 0 ? (
          <EmptyState icon={LayoutGrid} title={t('categories.empty')} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {categories.data.map((c) => (
              <CategoryCard key={c.id} category={c} stats={counts.data?.categories?.[c.id]} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
