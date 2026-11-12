import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';

export default function SectionHeader({ eyebrow, title, subtitle, to, action }) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="font-display text-2xl leading-tight text-ink-800 sm:text-3xl lg:text-[2.1rem]">{title}</h2>
        {subtitle && <p className="mt-1.5 text-sm text-ink-400 sm:text-base">{subtitle}</p>}
      </div>
      {action}
      {to && (
        <Link to={to} className="group hidden shrink-0 items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-gold-600 sm:inline-flex">
          {t('common.viewAll')}
          <ArrowRight className="flip-rtl h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}
