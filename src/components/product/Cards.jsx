import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import BrandLogo from './BrandLogo';
import CategoryIcon from '../ui/CategoryIcon';
import { cn } from '../../lib/utils';

export function BrandCard({ brand, stats }) {
  const { t, pick } = useI18n();
  const count = stats?.count ?? 0;
  return (
    <Link
      to={`/brands/${brand.slug}`}
      className="group relative flex flex-col items-center rounded-2xl border border-ink-100/70 bg-white p-5 text-center shadow-card transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-lift"
    >
      <div className="grid h-16 w-full place-items-center">
        <BrandLogo brand={brand} className="h-12" textClassName="block max-w-full break-words text-center text-lg leading-tight sm:text-xl" />
      </div>
      <div className="mt-4 text-xs text-ink-400">{count === 1 ? t('common.deal') : t('common.deals', { n: count })}</div>
      {stats?.max_discount > 0 && (
        <div className="mt-2 rounded-full bg-deal-50 px-2.5 py-1 text-[11px] font-bold text-deal-600">{t('common.upTo', { n: stats.max_discount })}</div>
      )}
      <ArrowUpRight className="flip-rtl absolute end-3 top-3 h-4 w-4 text-ink-200 transition group-hover:text-gold-500" />
      <span className="sr-only">{pick(brand, 'name')}</span>
    </Link>
  );
}

export function CategoryCard({ category, stats, variant = 'image', className }) {
  const { t, pick } = useI18n();
  const name = pick(category, 'name');
  const count = stats?.count ?? 0;
  if (variant === 'compact' || !category.image_url) {
    return (
      <Link
        to={`/categories/${category.slug}`}
        className={cn('group flex items-center gap-4 rounded-2xl border border-ink-100/70 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-lift', className)}
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-cream-200 text-gold-600 transition group-hover:bg-ink-700 group-hover:text-white">
          <CategoryIcon name={category.icon} className="h-5 w-5" strokeWidth={1.7} />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-800">{name}</span>
          <span className="text-xs text-ink-400">{count === 1 ? t('common.deal') : t('common.deals', { n: count })}</span>
        </span>
      </Link>
    );
  }
  return (
    <Link to={`/categories/${category.slug}`} className={cn('group relative block aspect-[4/5] overflow-hidden rounded-3xl bg-ink-700', className)}>
      <img src={category.image_url} alt={name} loading="lazy" className="h-full w-full object-cover opacity-90 transition duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-900/85 via-ink-900/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        <span className="mb-2 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur">
          <CategoryIcon name={category.icon} className="h-4 w-4" />
        </span>
        <h3 className="font-display text-lg leading-tight text-white sm:text-xl">{name}</h3>
        <p className="mt-1 text-xs text-white/70">
          {count === 1 ? t('common.deal') : t('common.deals', { n: count })}
          {stats?.max_discount > 0 && <> · {t('common.upTo', { n: stats.max_discount })}</>}
        </p>
      </div>
    </Link>
  );
}
