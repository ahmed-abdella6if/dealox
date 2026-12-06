import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, Eye, ImageOff, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useDeals, useProduct } from '../hooks/useCatalog';
import { trackExternalClick, trackProductView } from '../lib/tracking';
import { cn, isExpired, shopUrlOf } from '../lib/utils';
import Seo, { SITE_URL } from '../components/ui/Seo';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import BrandLogo from '../components/product/BrandLogo';
import ShareButtons from '../components/product/ShareButtons';
import ProductRail from '../components/product/ProductRail';
import SectionHeader from '../components/ui/SectionHeader';
import { DiscountBadge, ExpiryTag, PriceTag } from '../components/product/DealMeta';
import { ErrorState } from '../components/ui/States';
import NotFoundPage from './NotFoundPage';
import OwnProductPurchase from '../components/product/OwnProductPurchase';
import { OfferBadge } from '../components/product/OfferBadge';
import { offerForProduct, useLiveOffers } from '../lib/offers';
import { categoryPath } from '../lib/categories';

export default function ProductPage() {
  const { slug } = useParams();
  const { t, pick, formatPrice, formatDate, locale } = useI18n();
  const { data: p, isLoading, isError, error, refetch } = useProduct(slug);
  const [active, setActive] = useState(0);
  const [colorId, setColorId] = useState(null);
  const [size, setSize] = useState(null);
  const [optionError, setOptionError] = useState(false);

  const isPublic = p && (p.status === 'active' || p.status === 'expired');
  const expired = p && isExpired(p);
  const shopUrl = shopUrlOf(p);

  useEffect(() => {
    setActive(0);
    setColorId(null);
    setSize(null);
    setOptionError(false);
  }, [slug]);
  useEffect(() => {
    if (p && isPublic) trackProductView(p, locale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);

  const related = useDeals(
    { categoryId: p?.category_id, excludeId: p?.id, sort: 'popular', pageSize: 10 },
    { enabled: !!p?.category_id },
  );
  const fromBrand = useDeals({ brandId: p?.brand_id, excludeId: p?.id, sort: 'discount', pageSize: 10 }, { enabled: !!p?.brand_id });
  const { data: offers } = useLiveOffers();

  const baseImages = useMemo(() => {
    if (!p) return [];
    const list = (p.images || []).map((i) => i.url);
    if (!list.length && p.cover_image_url) list.push(p.cover_image_url);
    return list;
  }, [p]);
  const selectedColor = p?.colors?.find((c) => c.id === colorId) || null;
  // The chosen color's photo leads the gallery (added in front when it isn't one of the product photos).
  const images = useMemo(() => {
    const img = selectedColor?.image_url;
    return img && !baseImages.includes(img) ? [img, ...baseImages] : baseImages;
  }, [baseImages, selectedColor]);
  const chooseColor = (c) => {
    setColorId(c.id);
    setOptionError(false);
    if (c.image_url) {
      const i = baseImages.indexOf(c.image_url);
      setActive(i >= 0 ? i : 0);
    }
  };

  if (isLoading) return <ProductSkeleton />;
  if (isError) return <div className="container py-10"><ErrorState error={error} onRetry={refetch} /></div>;
  if (!p) return <NotFoundPage title={t('product.notFound')} text={t('product.notFoundText')} />;

  const name = pick(p, 'name');
  const brandName = p.brand ? pick(p.brand, 'name') : null;
  const affiliateOffer = !p.is_own_product ? offerForProduct(offers, p) : null;
  const description = pick(p, 'description');
  const hasDiscount = p.discounted_price !== null && Number(p.discounted_price) < Number(p.original_price);
  const saving = hasDiscount ? Number(p.original_price) - Number(p.discounted_price) : 0;
  const currentPrice = hasDiscount ? p.discounted_price : p.original_price;
  const shopLabel = brandName ? t('product.shopAt', { brand: brandName }) : t('product.shopNow');
  // Sold directly by dealox → internal cart & Cash on Delivery; affiliate → external redirect.
  const isOwn = !!p.is_own_product;
  const pageUrl = `${SITE_URL}/product/${p.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name_en,
    description: (p.description_en || '').slice(0, 500) || undefined,
    image: images.slice(0, 6),
    sku: p.sku || undefined,
    brand: p.brand ? { '@type': 'Brand', name: p.brand.name_en } : undefined,
    category: p.category?.name_en,
    offers: {
      '@type': 'Offer',
      url: pageUrl,
      priceCurrency: p.currency,
      price: Number(currentPrice),
      ...(p.deal_expires_at ? { priceValidUntil: p.deal_expires_at.slice(0, 10) } : {}),
      availability: expired || !p.is_available || (p.is_own_product && !(p.stock_quantity > 0)) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      ...(hasDiscount
        ? { priceSpecification: { '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/StrikethroughPrice', price: Number(p.original_price), priceCurrency: p.currency } }
        : {}),
    },
  };

  const onShop = () => trackExternalClick(p);
  // Own products with colors / sizes need a choice before going to the cart.
  const missingOptions = () => {
    const needColor = p.colors?.length > 0 && !selectedColor;
    const needSize = p.sizes?.some((s) => s.is_available) && !size;
    if (!needColor && !needSize) return false;
    setOptionError(true);
    document.getElementById(needColor ? 'pick-color' : 'pick-size')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  };

  const ShopButton = ({ className, compact }) =>
    shopUrl ? (
      <a
        href={shopUrl}
        target="_blank"
        rel="nofollow sponsored noopener noreferrer"
        onClick={onShop}
        className={cn(expired ? 'btn-outline' : 'btn-primary', 'btn-lg group w-full', className)}
      >
        {expired ? t('product.visitStore') : shopLabel}
        <ArrowUpRight className="flip-rtl h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
        {compact ? null : null}
      </a>
    ) : (
      <div className={cn('rounded-2xl bg-cream-200 px-4 py-3 text-center text-sm text-ink-500', className)}>{t('product.noLink')}</div>
    );

  return (
    <>
      <Seo
        title={brandName ? `${name} — ${brandName}` : name}
        description={t('seo.productDesc', {
          name,
          brand: brandName || 'dealox',
          price: formatPrice(currentPrice, p.currency),
          discount: p.discount_percentage,
        })}
        image={images[0]}
        type="product"
        jsonLd={isPublic ? jsonLd : undefined}
        noindex={!isPublic || expired}
      />

      {!isPublic && (
        <div className="bg-gold-500 py-2 text-center text-xs font-semibold text-white">
          <Eye className="me-1.5 inline h-3.5 w-3.5" />
          {t('product.preview')} ({p.status})
        </div>
      )}

      <div className="container pb-28 pt-5 sm:pt-8 lg:pb-10">
        <Breadcrumbs
          items={[
            { label: t('common.home'), to: '/' },
            ...(p.category
              ? [
                  // Gender subcategory: Home › Accessories › Men › product
                  ...(p.category.gender && p.category.parent ? [{ label: pick(p.category.parent, 'name'), to: `/categories/${p.category.parent.slug}` }] : []),
                  { label: p.category.gender && p.category.parent ? t(`categories.gender.${p.category.gender}`) : pick(p.category, 'name'), to: categoryPath(p.category) },
                ]
              : [{ label: t('nav.deals'), to: '/deals' }]),
            { label: name },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Gallery */}
          <div className="min-w-0 lg:col-span-7">
            <ProductGallery
              key={p.id}
              images={images}
              frameSrc={baseImages[0] || images[0]}
              active={Math.min(active, Math.max(0, images.length - 1))}
              onChange={setActive}
              name={name}
              badge={<DiscountBadge percent={p.discount_percentage} size="lg" />}
            />
          </div>

          {/* Info */}
          <div className="min-w-0 lg:col-span-5">
            <div className="lg:sticky lg:top-36">
              {p.brand ? (
                <Link to={`/brands/${p.brand.slug}`} className="inline-flex h-10 items-center gap-3 rounded-full bg-white px-4 shadow-card ring-1 ring-ink-100 transition hover:ring-gold-300">
                  <BrandLogo brand={p.brand} className="h-6 max-w-[90px]" textClassName="text-sm" />
                  {p.brand.logo_url && <span className="text-sm font-semibold text-ink-700">{brandName}</span>}
                </Link>
              ) : (
                <span className="eyebrow">{p.is_own_product ? t('cart.soldByDealox') : t('common.independent')}</span>
              )}
              <h1
                className={cn(
                  'mt-4 break-words font-display leading-tight text-ink-800 [overflow-wrap:anywhere]',
                  // Long marketplace names (TVs, appliances…) get a smaller title so they don't fill a phone screen.
                  name.length > 90 ? 'text-xl sm:text-2xl' : name.length > 50 ? 'text-2xl sm:text-3xl' : 'text-[1.75rem] sm:text-4xl',
                )}
              >
                {name}
              </h1>

              {expired && (
                <div className="mt-5 flex gap-3 rounded-2xl border border-gold-200 bg-gold-50 p-4 text-sm">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
                  <div>
                    <p className="font-semibold text-ink-800">{t('product.expiredTitle')}</p>
                    <p className="mt-1 text-ink-500">{t('product.expiredText')}</p>
                  </div>
                </div>
              )}

              <div className="mt-6 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100/70 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="mb-1 text-xs font-medium text-ink-400">{hasDiscount ? t('product.dealPrice') : t('product.original')}</p>
                    <PriceTag product={p} size="lg" className={cn(expired && 'opacity-60')} />
                  </div>
                  {hasDiscount && (
                    <span className="rounded-full bg-deal-50 px-3 py-1.5 text-sm font-bold text-deal-600">
                      {t('product.youSave', { amount: formatPrice(saving, p.currency) })}
                    </span>
                  )}
                </div>
                {p.deal_expires_at && !expired && (
                  <div className="mt-4 flex items-center gap-2 border-t border-ink-100 pt-4 text-sm text-ink-500">
                    <CalendarClock className="h-4 w-4 text-gold-600" />
                    {t('product.expires')}: <span className="font-medium text-ink-700">{formatDate(p.deal_expires_at, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    <ExpiryTag expiresAt={p.deal_expires_at} className="ms-auto" />
                  </div>
                )}

                {p.colors?.length > 0 && (
                  <div className="mt-5" id="pick-color">
                    <p className="label">
                      {t('product.colors')}
                      {selectedColor && <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-700">{pick(selectedColor, 'name')}</span>}
                    </p>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('product.colors')}>
                      {p.colors.map((c) => {
                        const on = c.id === colorId;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => chooseColor(c)}
                            className={cn(
                              'inline-flex items-center gap-2 rounded-full border py-1.5 pe-3.5 ps-1.5 text-sm transition',
                              on ? 'border-ink-700 bg-ink-700 text-white' : 'border-ink-100 text-ink-700 hover:border-ink-300',
                              optionError && isOwn && !colorId && 'border-deal-300',
                            )}
                          >
                            {c.image_url ? (
                              <img src={c.image_url} alt="" className="h-6 w-6 rounded-full object-cover ring-1 ring-ink-100" />
                            ) : (
                              <span className="h-6 w-6 rounded-full ring-1 ring-ink-100" style={{ background: c.hex || '#e5e0d6' }} />
                            )}
                            {pick(c, 'name')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {p.sizes?.length > 0 && (
                  <div className="mt-5" id="pick-size">
                    <p className="label">{t('product.sizes')}</p>
                    {isOwn ? (
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('product.sizes')}>
                        {p.sizes.map((s) => {
                          const on = s.label === size;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              disabled={!s.is_available}
                              onClick={() => {
                                setSize(s.label);
                                setOptionError(false);
                              }}
                              className={cn(
                                'min-w-[2.75rem] rounded-xl border px-3 py-2 text-center text-sm font-medium transition',
                                on ? 'border-ink-700 bg-ink-700 text-white' : 'border-ink-100 text-ink-700 hover:border-ink-300',
                                !s.is_available && 'cursor-not-allowed text-ink-300 line-through hover:border-ink-100',
                                optionError && !size && s.is_available && 'border-deal-300',
                              )}
                            >
                              {s.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {p.sizes.map((s) => (
                          <span key={s.id} className={cn('min-w-[2.75rem] rounded-xl border px-3 py-2 text-center text-sm font-medium', s.is_available ? 'border-ink-100 text-ink-700' : 'border-ink-100 text-ink-300 line-through')}>
                            {s.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {isOwn && optionError && (
                  <p className="mt-3 text-sm font-semibold text-deal-600" role="alert">
                    {t(p.colors?.length && !colorId ? (p.sizes?.length && !size ? 'product.chooseBoth' : 'product.chooseColor') : 'product.chooseSize')}
                  </p>
                )}

                {isOwn ? (
                  <OwnProductPurchase product={p} color={selectedColor} size={size} onMissingOptions={missingOptions} />
                ) : (
                  <>
                    {affiliateOffer && (
                      <div className="mt-6 rounded-2xl bg-deal-50 p-4 ring-1 ring-deal-100">
                        <OfferBadge offer={affiliateOffer} size="lg" />
                        <p className="mt-2 text-sm text-deal-700">
                          {brandName ? t('offers.affiliateNote', { brand: brandName }) : t('offers.affiliateNoteGeneric')}
                        </p>
                      </div>
                    )}
                    <div className={cn('mt-6', shopUrl && 'hidden lg:block')}>
                      <ShopButton />
                    </div>
                    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink-400">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                      {brandName ? t('product.redirectNote', { brand: brandName }) : t('product.redirectNoteGeneric')}
                    </p>
                  </>
                )}
              </div>

              <div className="mt-6">
                <p className="label">{t('product.shareTitle')}</p>
                <ShareButtons url={pageUrl} text={t('product.shareText', { name, discount: p.discount_percentage })} />
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-cream-100 p-4 text-sm">
                {p.brand && (
                  <>
                    <dt className="text-ink-400">{t('product.brand')}</dt>
                    <dd className="font-medium text-ink-700">
                      <Link to={`/brands/${p.brand.slug}`} className="hover:underline">{brandName}</Link>
                    </dd>
                  </>
                )}
                {p.category && (
                  <>
                    <dt className="text-ink-400">{t('product.category')}</dt>
                    <dd className="font-medium text-ink-700">
                      <Link to={categoryPath(p.category)} className="hover:underline">{pick(p.category, 'name')}</Link>
                    </dd>
                  </>
                )}
                {p.sku && (
                  <>
                    <dt className="text-ink-400">{t('product.sku')}</dt>
                    <dd className="font-mono text-xs text-ink-700" dir="ltr">{p.sku}</dd>
                  </>
                )}
                <dt className="text-ink-400">{t('product.expires')}</dt>
                <dd className="font-medium text-ink-700">{p.deal_expires_at ? formatDate(p.deal_expires_at) : t('product.noExpiry')}</dd>
              </dl>
            </div>
          </div>
        </div>

        {description && (
          <section className="mt-12 max-w-3xl">
            <h2 className="mb-4 font-display text-2xl text-ink-800">{t('product.description')}</h2>
            <div className="prose-deal whitespace-pre-line text-[15px] leading-relaxed text-ink-600">{description}</div>
          </section>
        )}
        <p className="mt-8 max-w-3xl text-xs text-ink-300">{t('product.disclaimer')}</p>

        {(related.isLoading || (related.data?.items?.length ?? 0) > 0) && p.category_id && (
          <section className="mt-14">
            <SectionHeader title={t('product.related')} to={p.category ? categoryPath(p.category) : '/deals'} />
            <ProductRail items={related.data?.items ?? []} loading={related.isLoading} />
          </section>
        )}
        {(fromBrand.data?.items?.length ?? 0) > 0 && (
          <section className="mt-14">
            <SectionHeader title={t('product.moreFrom', { brand: brandName })} to={`/brands/${p.brand.slug}`} />
            <ProductRail items={fromBrand.data.items} />
          </section>
        )}
      </div>

      {/* Mobile sticky buy bar */}
      <div className={cn('fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-white/95 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden', !shopUrl && !isOwn && 'hidden')}>
        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <PriceTag product={p} size="sm" />
            {p.discount_percentage > 0 && <span className="text-[11px] font-bold text-deal-600">-{p.discount_percentage}%</span>}
          </div>
          <div className="flex-1">
            {isOwn ? <OwnProductPurchase product={p} compact color={selectedColor} size={size} onMissingOptions={missingOptions} /> : <ShopButton className="btn py-3 text-sm" />}
          </div>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Gallery
// The frame takes the shape of the product's FIRST photo (clamped between 3:4
// portrait and 3:2 landscape) and keeps it while browsing that product, so the
// page never jumps. Every photo is shown whole (object-contain on white): no
// cropping, no stretching. Phones swipe (CSS scroll-snap, no library);
// thumbnails, arrows, keyboard and swipe all drive the same `active` index.
// ---------------------------------------------------------------------------
const DEFAULT_RATIO = 4 / 5; // until the first photo's size is known (matches the skeleton)
const MIN_RATIO = 3 / 4; // tallest frame (portrait)
const MAX_RATIO = 3 / 2; // widest frame (landscape)
const ratioCache = new Map(); // src → width / height, shared across visits

function useFrameRatio(src) {
  const [ratio, setRatio] = useState(() => (src && ratioCache.get(src)) || DEFAULT_RATIO);
  useEffect(() => {
    if (!src) return undefined;
    if (ratioCache.has(src)) {
      setRatio(ratioCache.get(src));
      return undefined;
    }
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const r = Math.min(MAX_RATIO, Math.max(MIN_RATIO, img.naturalWidth / img.naturalHeight));
      ratioCache.set(src, r);
      if (alive) setRatio(r);
    };
    img.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return ratio;
}

// Frame height: width ÷ ratio, but never taller than 70% of a phone screen / 80% on desktop.
const FRAME_MAX_H = 'max-h-[70svh] lg:max-h-[80vh]';

function ProductGallery({ images, frameSrc, active, onChange, name, badge }) {
  const trackRef = useRef(null);
  const settleRef = useRef(null);
  const ratio = useFrameRatio(frameSrc);
  const count = images.length;
  const wrap = (i) => ((i % count) + count) % count;
  const go = (i) => onChange(wrap(i));
  // Relative moves use the latest index, so quick repeated clicks all count.
  const step = (d) => onChange((cur) => wrap(Math.min(cur, count - 1) + d));

  // Which slide the track is showing (works in RTL, where scrollLeft is negative).
  const shownIndex = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return 0;
    return Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
  };

  // While WE scroll the track (thumbnail / arrow / color), its scroll events must not
  // be read back as a swipe — otherwise a smooth scroll that pauses half-way could
  // snap the index back. { target, until } — cleared on arrival or after a timeout.
  const autoRef = useRef(null);

  // Thumbnails / arrows / color choice → scroll the track to that slide.
  useEffect(() => {
    const el = trackRef.current;
    if (!el || shownIndex() === active) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    autoRef.current = { target: active, until: Date.now() + 1000 };
    // Animate only when the page is visible (background tabs don't run scroll animations).
    el.scrollTo({ left: (rtl ? -1 : 1) * active * el.clientWidth, behavior: document.hidden ? 'auto' : 'smooth' });
  }, [active]);

  // Swipe → update the active index once the scroll settles (no flicker through
  // the thumbnails on the way).
  const settle = () => {
    clearTimeout(settleRef.current);
    const i = shownIndex();
    const auto = autoRef.current;
    if (auto) {
      if (i === auto.target || Date.now() > auto.until) autoRef.current = null;
      if (Date.now() <= auto.until) return; // our own animation, not a swipe
    }
    if (i !== active && i < count) onChange(i);
  };
  const settleLatest = useRef(settle);
  settleLatest.current = settle;
  // Fallback for browsers without the `scrollend` event: settle 120 ms after the last scroll.
  const onScroll = () => {
    clearTimeout(settleRef.current);
    settleRef.current = setTimeout(() => settleLatest.current(), 120);
  };
  // Modern browsers: settle the moment the swipe / snap finishes.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    const onEnd = () => settleLatest.current();
    el.addEventListener('scrollend', onEnd);
    return () => {
      el.removeEventListener('scrollend', onEnd);
      clearTimeout(settleRef.current);
    };
  }, []);

  // Keep the same slide in view when the frame is resized (rotation, window resize).
  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return; // only real size changes, not every re-render
      width = el.clientWidth;
      const rtl = getComputedStyle(el).direction === 'rtl';
      el.scrollTo({ left: (rtl ? -1 : 1) * active * el.clientWidth });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  const onKeyDown = (e) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(rtl ? -1 : 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(rtl ? 1 : -1);
    }
  };

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row">
      {count > 1 && (
        <div className="scrollbar-none flex gap-2 overflow-x-auto sm:max-h-[640px] sm:w-20 sm:flex-col sm:overflow-y-auto">
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => go(i)}
              aria-label={`${i + 1} / ${count}`}
              aria-current={i === active ? 'true' : undefined}
              className={cn(
                'aspect-square w-16 shrink-0 overflow-hidden rounded-xl bg-white ring-2 transition sm:w-full',
                i === active ? 'ring-ink-700' : 'ring-ink-100 opacity-70 hover:opacity-100',
              )}
            >
              <img src={src} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
            </button>
          ))}
        </div>
      )}

      <div className="group relative min-w-0 flex-1 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
        {count ? (
          <div
            ref={trackRef}
            onScroll={onScroll}
            onKeyDown={onKeyDown}
            tabIndex={count > 1 ? 0 : undefined}
            role="region"
            aria-roledescription="carousel"
            aria-label={name}
            className={cn('scrollbar-none flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain focus:outline-none', FRAME_MAX_H)}
            style={{ aspectRatio: String(ratio) }}
          >
            {images.map((src, i) => (
              <div key={src + i} className="relative h-full w-full shrink-0 snap-center snap-always" aria-hidden={i !== active || undefined}>
                <img
                  src={src}
                  alt={i === 0 ? name : `${name} (${i + 1})`}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  className="h-full w-full select-none object-contain"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className={cn('grid w-full place-items-center text-ink-200', FRAME_MAX_H)} style={{ aspectRatio: String(DEFAULT_RATIO) }}>
            <ImageOff className="h-10 w-10" />
          </div>
        )}

        <div className="pointer-events-none absolute start-4 top-4">{badge}</div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              className="absolute start-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink-700 shadow-card opacity-0 ring-1 ring-ink-100 transition focus-visible:opacity-100 group-hover:opacity-100 sm:grid"
              aria-label="Previous"
            >
              <ChevronLeft className="flip-rtl h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              className="absolute end-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink-700 shadow-card opacity-0 ring-1 ring-ink-100 transition focus-visible:opacity-100 group-hover:opacity-100 sm:grid"
              aria-label="Next"
            >
              <ChevronRight className="flip-rtl h-5 w-5" />
            </button>
            {/* Position dots (phones: shows there is more to swipe) */}
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5 sm:hidden" aria-hidden>
              {images.map((src, i) => (
                <span key={src + i} className={cn('h-1.5 rounded-full transition-all', i === active ? 'w-4 bg-ink-700' : 'w-1.5 bg-ink-300')} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="container py-8">
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <div className="skeleton aspect-[4/5] max-h-[70svh] w-full rounded-3xl lg:max-h-[80vh]" />
        </div>
        <div className="space-y-4 lg:col-span-5">
          <div className="skeleton h-10 w-32 rounded-full" />
          <div className="skeleton h-10 w-full" />
          <div className="skeleton h-10 w-2/3" />
          <div className="skeleton h-56 w-full rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
