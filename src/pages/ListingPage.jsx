import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import DealListing from '../components/product/DealListing';

// One page component for All / New / Best / Popular — each a preset of filters.
const PRESETS = {
  deals: { title: 'listing.dealsTitle', sub: 'listing.dealsSub', nav: 'nav.deals', sort: 'newest' },
  new: { title: 'listing.newTitle', sub: 'listing.newSub', nav: 'nav.new', sort: 'newest', fixed: { sinceDays: 14 } },
  best: { title: 'listing.bestTitle', sub: 'listing.bestSub', nav: 'nav.best', sort: 'discount', floor: 30 },
  popular: { title: 'listing.popularTitle', sub: 'listing.popularSub', nav: 'nav.popular', sort: 'popular' },
};

const FIXED_NONE = {};

export default function ListingPage({ preset = 'deals' }) {
  const { t } = useI18n();
  const p = PRESETS[preset];
  return (
    <>
      <Seo title={t(p.title)} description={t(p.sub)} />
      <PageHero
        title={t(p.title)}
        subtitle={t(p.sub)}
        crumbs={[{ label: t('common.home'), to: '/' }, { label: t(p.nav) }]}
      />
      <div className="container py-6 sm:py-8">
        <DealListing
          key={preset}
          defaultSort={p.sort}
          fixed={p.fixed || FIXED_NONE}
          minDiscountFloor={p.floor || 0}
          emptyAction={
            preset !== 'deals' ? (
              <Link to="/deals" className="btn-primary">
                {t('notFound.deals')}
              </Link>
            ) : null
          }
        />
      </div>
    </>
  );
}
