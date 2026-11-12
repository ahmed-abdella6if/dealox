import { Link } from 'react-router-dom';
import { ArrowRight, Home } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import Seo from '../components/ui/Seo';

export default function NotFoundPage({ title, text }) {
  const { t } = useI18n();
  return (
    <>
      <Seo title={title || t('notFound.title')} noindex />
      <section className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <div className="relative">
          <span className="font-display text-[7rem] leading-none text-cream-300 sm:text-[10rem]" dir="ltr">
            404
          </span>
          <img src="/logo-icon.png" alt="" className="absolute inset-x-0 top-1/2 mx-auto h-14 -translate-y-1/2 sm:h-20" />
        </div>
        <h1 className="mt-6 font-display text-3xl text-ink-800 sm:text-4xl">{title || t('notFound.title')}</h1>
        <p className="mt-3 max-w-md text-ink-400">{text || t('notFound.text')}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-outline btn-lg">
            <Home className="h-4 w-4" /> {t('notFound.home')}
          </Link>
          <Link to="/deals" className="btn-primary btn-lg">
            {t('notFound.deals')} <ArrowRight className="flip-rtl h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
