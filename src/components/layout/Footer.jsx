import { Link } from 'react-router-dom';
import { Facebook, Instagram } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useCategories } from '../../hooks/useCatalog';
import Logo from '../ui/Logo';
import { LanguageSwitcher, SITE_PAGES } from './Header';
import Newsletter from '../home/Newsletter';
import { SOCIAL_LINKS } from '../../lib/social';
import { topLevelCategories } from '../../lib/categories';

const ICONS = { facebook: Facebook, instagram: Instagram };
const SOCIAL = SOCIAL_LINKS.map((s) => ({ ...s, Icon: ICONS[s.key] || null }));

export default function Footer() {
  const { t, pick } = useI18n();
  const { data: categories = [] } = useCategories();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 bg-ink-800 text-white/80">
      <div className="border-b border-white/10">
        <div className="container py-12">
          <Newsletter dark />
        </div>
      </div>
      <div className="container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/60">{t('footer.about')}</p>
          {SOCIAL.length > 0 && (
            <div className="mt-6">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-white/40">{t('footer.follow')}</p>
              <div className="flex gap-2">
                {SOCIAL.map(({ href, label, Icon }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-gold-500">
                    {Icon ? <Icon className="h-4 w-4" /> : <span className="text-xs font-bold">TT</span>}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="lg:col-span-2">
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-gold-300">{t('footer.explore')}</h4>
          <ul className="space-y-2.5 text-sm">
            {SITE_PAGES.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="text-white/70 transition hover:text-white">
                  {t(`nav.${n.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-3">
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-gold-300">{t('nav.categories')}</h4>
          <ul className="space-y-2.5 text-sm">
            {topLevelCategories(categories).slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link to={`/categories/${c.slug}`} className="text-white/70 transition hover:text-white">
                  {pick(c, 'name')}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-3">
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-gold-300">{t('footer.company')}</h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link to="/#how-it-works" className="text-white/70 transition hover:text-white">
                {t('footer.aboutLink')}
              </Link>
            </li>
            {[
              ['/contact', 'footer.contact'],
              ['/returns', 'footer.requestReturn'],
              ['/returns-policy', 'footer.returnsPolicy'],
              ['/privacy', 'footer.privacy'],
              ['/terms', 'footer.terms'],
              ['/affiliate-disclosure', 'footer.affiliateDisclosure'],
            ].map(([to, key]) => (
              <li key={to}>
                <Link to={to} className="text-white/70 transition hover:text-white">
                  {t(key)}
                </Link>
              </li>
            ))}
            <li>
              <a href="/sitemap.xml" className="text-white/70 transition hover:text-white">
                Sitemap
              </a>
            </li>
            <li>
              <Link to="/admin" className="text-white/70 transition hover:text-white" rel="nofollow">
                {t('footer.admin')}
              </Link>
            </li>
          </ul>
          <div className="mt-6">
            <LanguageSwitcher dark />
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container flex flex-col gap-2 py-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>{t('footer.rights', { year })}</p>
          <p className="max-w-xl sm:text-end">
            {t('footer.affiliate')}{' '}
            <Link to="/affiliate-disclosure" className="underline underline-offset-2 hover:text-white">
              {t('footer.affiliateDisclosure')}
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
