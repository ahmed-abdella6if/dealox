import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';
import { DiscountBadge, ExpiryTag, PriceTag } from './DealMeta';
import { OfferBadge } from './OfferBadge';
import { offerForProduct, useLiveOffers } from '../../lib/offers';

function ProductCard({ product, className, priority = false }) {
  const { pick, t } = useI18n();
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);
  const { data: offers } = useLiveOffers();
  const offer = offerForProduct(offers, product);
  const name = pick(product, 'name');
  const brandName = product.brand ? pick(product.brand, 'name') : null;
  const isNew = Date.now() - new Date(product.created_at).getTime() < 3 * 864e5;

  return (
    <article className={cn('group relative flex flex-col rounded-2xl bg-white p-2 shadow-card ring-1 ring-ink-100/60 transition duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-2.5', className)}>
      <Link to={`/product/${product.slug}`} className="absolute inset-0 z-10 rounded-2xl" aria-label={name} />
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-cream-200">
        {product.cover_image_url && !broken ? (
          <img
            src={product.cover_image_url}
            alt={name}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setBroken(true)}
            className={cn(
              'h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.04]',
              loaded ? 'opacity-100' : 'opacity-0',
            )}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-ink-200">
            <ImageOff className="h-8 w-8" />
          </div>
        )}
        {!loaded && product.cover_image_url && !broken && <div className="skeleton absolute inset-0 rounded-none" />}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          <DiscountBadge percent={product.discount_percentage} />
          {isNew && (
            <span className="rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-700 shadow-sm backdrop-blur">
              {t('common.new')}
            </span>
          )}
        </div>
        <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-end justify-between gap-1">
          <ExpiryTag expiresAt={product.deal_expires_at} compact />
          <OfferBadge offer={offer} className="ms-auto" />
        </div>
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-3 sm:px-2">
        <p className="mb-1 truncate text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          {brandName || (product.is_own_product ? t('cart.soldByDealox') : t('common.independent'))}
        </p>
        <h3 className="line-clamp-2 min-h-[2.5rem] text-[13px] font-medium leading-snug text-ink-700 sm:text-sm">{name}</h3>
        <div className="mt-auto pt-2.5">
          <PriceTag product={product} size="md" />
        </div>
        <span className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-full border border-ink-100 py-2 text-xs font-semibold text-ink-700 transition group-hover:border-ink-700 group-hover:bg-ink-700 group-hover:text-white">
          {t('common.viewDeal')}
          <ArrowUpRight className="flip-rtl h-3.5 w-3.5" />
        </span>
      </div>
    </article>
  );
}

export default memo(ProductCard);
