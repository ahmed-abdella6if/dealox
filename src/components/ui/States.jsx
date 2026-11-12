import { AlertTriangle, PackageSearch, RotateCw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

export function EmptyState({ icon: Icon = PackageSearch, title, text, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-3xl border border-dashed border-ink-100 bg-white/60 px-6 py-16 text-center', className)}>
      <div className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-cream-200 text-gold-600">
        <Icon className="h-7 w-7" strokeWidth={1.6} />
      </div>
      <h3 className="font-display text-xl text-ink-800">{title}</h3>
      {text && <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-400">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  const { t } = useI18n();
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-3xl border border-deal-100 bg-deal-50/50 px-6 py-14 text-center', className)} role="alert">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-white text-deal-500 shadow-sm">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h3 className="font-display text-lg text-ink-800">{t('common.error')}</h3>
      <p className="mt-1.5 max-w-md text-sm text-ink-400">{t('common.errorHint')}</p>
      {error?.message && <p className="mt-2 font-mono text-xs text-ink-300">{error.message}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-outline btn-sm mt-5">
          <RotateCw className="h-3.5 w-3.5" /> {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white p-2.5 shadow-card">
      <div className="skeleton aspect-[4/5] rounded-xl" />
      <div className="space-y-2 p-2 pt-3">
        <div className="skeleton h-3 w-16" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-2/3" />
        <div className="skeleton mt-3 h-5 w-24" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8, className }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function Spinner({ className }) {
  return <span className={cn('inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent', className)} />;
}
