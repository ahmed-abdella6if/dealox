import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

export function DiscountBadge({ percent, size = 'md', className }) {
  const { t } = useI18n();
  if (!percent || percent <= 0) return null;
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-0.5 rounded-full bg-deal-500 font-bold leading-none text-white shadow-[0_6px_16px_-6px_rgba(214,64,47,.7)]',
        size === 'sm' && 'px-2 py-1 text-[11px]',
        size === 'md' && 'px-2.5 py-1.5 text-xs',
        size === 'lg' && 'px-3.5 py-2 text-base',
        className,
      )}
      dir="ltr"
    >
      -{percent}%<span className="sr-only"> {t('common.off')}</span>
    </span>
  );
}

export function PriceTag({ product, size = 'md', className }) {
  const { formatPrice } = useI18n();
  const hasDiscount = product.discounted_price !== null && product.discounted_price !== undefined && Number(product.discounted_price) < Number(product.original_price);
  const current = hasDiscount ? product.discounted_price : product.original_price;
  return (
    <div className={cn('flex flex-wrap items-baseline gap-x-2 gap-y-0.5', className)}>
      <span
        className={cn(
          'font-bold tracking-tight',
          hasDiscount ? 'text-deal-600' : 'text-ink-800',
          size === 'sm' && 'text-sm',
          size === 'md' && 'text-base sm:text-lg',
          size === 'lg' && 'text-3xl sm:text-4xl',
        )}
      >
        {formatPrice(current, product.currency)}
      </span>
      {hasDiscount && (
        <span className={cn('text-ink-300 line-through decoration-ink-300/70', size === 'lg' ? 'text-lg' : 'text-xs sm:text-sm')}>
          {formatPrice(product.original_price, product.currency)}
        </span>
      )}
    </div>
  );
}

function remaining(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return null;
  const d = Math.floor(ms / 864e5);
  const h = Math.floor((ms % 864e5) / 36e5);
  const m = Math.floor((ms % 36e5) / 6e4);
  return { ms, d, h, m };
}

/** "Ends in 2d 4h" — only shown when an expiry date exists. */
export function ExpiryTag({ expiresAt, className, compact = false }) {
  const { t } = useI18n();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, [expiresAt]);
  if (!expiresAt) return null;
  const r = remaining(expiresAt);
  if (!r) {
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-1 text-[11px] font-semibold text-ink-500', className)}>
        {t('common.expired')}
      </span>
    );
  }
  const parts = [];
  if (r.d) parts.push(t('common.days', { n: r.d }));
  if (r.h || r.d) parts.push(t('common.hours', { n: r.h }));
  if (!r.d) parts.push(t('common.minutes', { n: r.m }));
  const urgent = r.ms < 48 * 36e5;
  if (compact && !urgent) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold',
        urgent ? 'bg-gold-500 text-white' : 'bg-cream-200 text-ink-600',
        className,
      )}
    >
      <Clock className="h-3 w-3" />
      {t('common.endsIn', { time: parts.join(' ') })}
    </span>
  );
}
