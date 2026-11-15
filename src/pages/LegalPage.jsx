import { Link } from 'react-router-dom';
import { ArrowRight, Facebook, Instagram, MessageCircle } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import { LEGAL_PAGES, LEGAL_UPDATED } from '../content/legal';
import { SOCIAL_LINKS } from '../lib/social';

const SOCIAL_ICONS = { instagram: Instagram, facebook: Facebook };

/** Privacy, Terms, Affiliate disclosure and Contact — content lives in src/content/legal.js */
export default function LegalPage({ page }) {
  const { locale, t, formatDate } = useI18n();
  const doc = LEGAL_PAGES[page][locale] || LEGAL_PAGES[page].en;
  const isContact = page === 'contact';

  return (
    <>
      <Seo title={doc.title} description={doc.intro} />
      <PageHero
        title={doc.title}
        subtitle={doc.intro}
        crumbs={[{ label: t('common.home'), to: '/' }, { label: doc.title }]}
      >
        {!isContact && <p className="mt-3 text-xs text-ink-400">{t('footer.updated', { date: formatDate(LEGAL_UPDATED, { dateStyle: 'long' }) })}</p>}
      </PageHero>

      <div className="container py-10 sm:py-14">
        <div className="mx-auto max-w-3xl">
          {isContact && SOCIAL_LINKS.length > 0 && (
            <div className="mb-10 grid gap-3 sm:grid-cols-2">
              {SOCIAL_LINKS.map(({ key, label, href }) => {
                const Icon = SOCIAL_ICONS[key] || MessageCircle;
                return (
                  <a
                    key={key}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-4 rounded-2xl border border-ink-100/70 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-lift"
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-cream-200 text-gold-600 transition group-hover:bg-ink-700 group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink-800">{label}</span>
                      <span className="text-xs text-ink-400">{t('footer.messageUs')}</span>
                    </span>
                    <ArrowRight className="flip-rtl h-4 w-4 text-ink-300 transition group-hover:text-gold-600" />
                  </a>
                );
              })}
            </div>
          )}

          {page === 'returns' && (
            <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-200 bg-gold-50/60 px-5 py-4">
              <div>
                <p className="font-semibold text-ink-800">{t('returns.ctaTitle')}</p>
                <p className="text-sm text-ink-500">{t('returns.ctaText')}</p>
              </div>
              <Link to="/returns" className="btn-primary btn-sm">
                {t('returns.title')} <ArrowRight className="flip-rtl h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <div className="space-y-8">
            {doc.sections.map((s) => (
              <section key={s.h}>
                <h2 className="font-display text-xl text-ink-800 sm:text-2xl">{s.h}</h2>
                <div className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-ink-600">
                  {s.p.map((para) => (
                    <p key={para} className={para.startsWith('•') ? 'ps-3' : undefined}>
                      {para}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {!isContact && (
            <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-cream-100 px-5 py-4">
              <p className="text-sm text-ink-600">{t('footer.questions')}</p>
              <Link to="/contact" className="btn-primary btn-sm">
                {t('footer.contact')} <ArrowRight className="flip-rtl h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
