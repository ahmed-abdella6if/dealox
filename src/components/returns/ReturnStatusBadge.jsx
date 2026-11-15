import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

const STYLES = {
  pending: 'bg-gold-50 text-gold-800 ring-gold-200',
  approved: 'bg-sky-50 text-sky-700 ring-sky-200',
  rejected: 'bg-deal-50 text-deal-600 ring-deal-100',
  refunded: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

export default function ReturnStatusBadge({ status, className }) {
  const { t } = useI18n();
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1', STYLES[status], className)}>
      {t(`returns.status.${status}`)}
    </span>
  );
}
