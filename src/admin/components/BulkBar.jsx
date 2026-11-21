import { Trash2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';

/** Floating bar shown while items are selected: "3 selected · Clear · Delete selected". */
export default function BulkBar({ count, onClear, onDelete }) {
  const { t, formatNumber } = useI18n();
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4" role="region" aria-label={t('admin.bulk.selected', { n: count })}>
      <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-ink-800 py-2 pe-2 ps-4 text-sm text-white shadow-lift">
        <span className="font-semibold">{t('admin.bulk.selected', { n: formatNumber(count) })}</span>
        <button type="button" onClick={onClear} className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" /> {t('admin.bulk.clear')}
        </button>
        <button type="button" onClick={onDelete} className="inline-flex items-center gap-1.5 rounded-xl bg-deal-500 px-3 py-2 font-semibold hover:bg-deal-600">
          <Trash2 className="h-4 w-4" /> {t('admin.bulk.delete')}
        </button>
      </div>
    </div>
  );
}
