import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Store } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useBrand, useCatalogCounts } from '../hooks/useCatalog';
import Seo from '../components/ui/Seo';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import BrandLogo from '../components/product/BrandLogo';
import DealListing from '../components/product/DealListing';
import { ErrorState } from '../components/ui/States';
import NotFoundPage from './NotFoundPage';

export default function BrandPage() {
  const { slug } = useParams();
  const { t, pick, formatNumber } = useI18n();
  const brand = useBrand(slug);
  const counts = useCatalogCounts();
  const b = brand.data;
  const fixed = useMemo(() => (b ? { brandId: b.id } : null), [b]);

  if (brand.isLoading) {
    return (
      <div className="container py-10">
        <div className="skeleton h-48 rounded-[28px]" />
      </div>
    );
  }
  if (brand.isError) return <div className="container py-10"><ErrorState error={brand.error} onRetry={brand.refetch} /></div>;
  if (!b || !b.is_active) return <NotFoundPage title={t('brands.notFound')} />;

  const name = pick(b, 'name');
  const stats = counts.data?.brands?.[b.id];
  const description = pick(b, 'description');

  return (
    <>
      <Seo
        title={t('brands.dealsFrom', { name })}
        description={t('seo.brandDesc', { name, max: stats?.max_discount ?? 0 })}
        image={b.cover_image_url || b.logo_url || undefined}
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Brand', name: b.name_en, alternateName: b.name_ar || undefined, logo: b.logo_url || undefined, url: b.website_url || undefined }}
      />
      <section className="relative overflow-hidden border-b border-ink-100/60 bg-ink-800 text-white">
        {b.cover_image_url && <img src={b.cover_image_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
        <div className="absolute -end-32 -top-32 h-96 w-96 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="container relative py-8 sm:py-12">
          <div className="[&_a]:text-white/60 [&_a:hover]:text-white [&_span]:text-white/90">
            <Breadcrumbs items={[{ label: t('common.home'), to: '/' }, { label: t('nav.brands'), to: '/brands' }, { label: name }]} />
          </div>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="grid h-24 w-24 shrink-0 place-items-center rounded-3xl bg-white p-3 shadow-lift sm:h-28 sm:w-28">
              <BrandLogo brand={b} className="max-h-16" textClassName="text-lg text-center leading-tight" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl sm:text-5xl">{name}</h1>
              {description && <p className="mt-2 max-w-2xl text-sm text-white/70 sm:text-base">{description}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm">
                <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15">{stats?.count === 1 ? t('common.deal') : t('common.deals', { n: formatNumber(stats?.count ?? 0) })}</span>
                {stats?.max_discount > 0 && <span className="rounded-full bg-deal-500 px-3 py-1.5 font-semibold">{t('common.upTo', { n: stats.max_discount })}</span>}
                {b.website_url && (
                  <a href={b.website_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-semibold text-ink-800 transition hover:bg-gold-400 hover:text-white">
                    {t('brands.visit')} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="container py-6 sm:py-8">
        {fixed && (
          <DealListing
            key={b.id}
            fixed={fixed}
            hideBrand
            emptyTitle={t('brands.noDeals', { name })}
            emptyText={t('brands.noDealsHint')}
            emptyAction={
              <Link to="/brands" className="btn-primary">
                <Store className="h-4 w-4" /> {t('nav.brands')}
              </Link>
            }
          />
        )}
      </div>
    </>
  );
}
