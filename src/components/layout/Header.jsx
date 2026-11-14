import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Globe, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../../lib/cart';
import { useI18n } from '../../i18n/I18nProvider';
import Logo from '../ui/Logo';
import { cn } from '../../lib/utils';

/** Primary navigation — intentionally short. */
export const NAV = [
  { to: '/', key: 'home', end: true },
  { to: '/deals', key: 'deals' },
  { to: '/brands', key: 'brands' },
  { to: '/categories', key: 'categories' },
];

/** Every public listing page (used by the footer). */
export const SITE_PAGES = [
  { to: '/deals', key: 'deals' },
  { to: '/brands', key: 'brands' },
  { to: '/categories', key: 'categories' },
  { to: '/new', key: 'new' },
  { to: '/best-discounts', key: 'best' },
  { to: '/popular', key: 'popular' },
];

export function LanguageSwitcher({ className, dark = false }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className={cn('inline-flex items-center rounded-full p-0.5 text-xs font-semibold', dark ? 'bg-white/10' : 'bg-cream-200', className)} role="group" aria-label={t('nav.language')}>
      <Globe className={cn('mx-1.5 h-3.5 w-3.5', dark ? 'text-white/60' : 'text-ink-400')} />
      {[
        ['en', 'EN'],
        ['ar', 'ع'],
      ].map(([code, label]) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          aria-pressed={locale === code}
          className={cn(
            'min-w-[2rem] rounded-full px-2.5 py-1 transition',
            locale === code ? (dark ? 'bg-white text-ink-800' : 'bg-ink-700 text-white shadow-sm') : dark ? 'text-white/70 hover:text-white' : 'text-ink-500 hover:text-ink-800',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ className, autoFocus = false, onDone }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { search, pathname } = useLocation();
  const [q, setQ] = useState('');
  useEffect(() => {
    if (pathname === '/search') setQ(new URLSearchParams(search).get('q') || '');
  }, [pathname, search]);
  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    navigate(`/search?q=${encodeURIComponent(term)}`);
    onDone?.();
  };
  return (
    <form onSubmit={submit} className={cn('relative', className)} role="search">
      <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('search.placeholder')}
        aria-label={t('search.submit')}
        autoFocus={autoFocus}
        maxLength={80}
        className="w-full rounded-full border border-ink-100 bg-cream-100 py-2.5 pe-24 ps-11 text-sm text-ink-800 placeholder:text-ink-300 transition focus:border-gold-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-gold-100"
      />
      <button type="submit" className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-full bg-ink-700 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-ink-800">
        {t('search.submit')}
      </button>
    </form>
  );
}

function CartButton() {
  const { t } = useI18n();
  const { count } = useCart();
  return (
    <NavLink
      to="/cart"
      className={({ isActive }) => cn('relative grid h-10 w-10 place-items-center rounded-full text-ink-700 transition hover:bg-cream-200', isActive && 'bg-cream-200')}
      aria-label={count ? t('cart.headerLabelCount', { n: count }) : t('cart.title')}
      title={t('cart.title')}
    >
      <ShoppingBag className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -end-0.5 -top-0.5 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-deal-500 px-1 text-[10px] font-bold text-white" dir="ltr">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
}

export default function Header() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const drawerRef = useRef(null);

  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ink-700 focus:px-4 focus:py-2 focus:text-white">
        {t('nav.skip')}
      </a>
      <header className={cn('sticky top-0 z-40 border-b bg-cream-50/90 backdrop-blur-xl transition-shadow', scrolled ? 'border-ink-100/80 shadow-[0_6px_24px_-18px_rgba(20,37,79,.45)]' : 'border-transparent')}>
        <div className="container flex h-16 items-center gap-3 sm:h-[72px] lg:gap-10">
          <button type="button" onClick={() => setOpen(true)} className="-ms-2 grid h-10 w-10 place-items-center rounded-full text-ink-700 hover:bg-cream-200 lg:hidden" aria-label={t('nav.menu')} aria-expanded={open}>
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map(({ to, key, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                    isActive ? 'bg-ink-700 text-white' : 'text-ink-500 hover:bg-cream-200 hover:text-ink-800',
                  )
                }
              >
                {t(`nav.${key}`)}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <SearchBox className="hidden w-72 md:block xl:w-80" />
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-full text-ink-700 hover:bg-cream-200 md:hidden" aria-label={t('search.submit')} aria-expanded={searchOpen}>
              {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>
            <CartButton />
            {/* On phones the switcher lives in the menu drawer, leaving room for the cart. */}
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>
          </div>
        </div>
        {searchOpen && (
          <div className="container animate-fade-up pb-3 md:hidden">
            <SearchBox autoFocus onDone={() => setSearchOpen(false)} />
          </div>
        )}
      </header>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 z-50 lg:hidden', open ? 'visible' : 'invisible')} aria-hidden={!open}>
        <button type="button" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} className={cn('absolute inset-0 bg-ink-900/40 backdrop-blur-sm transition-opacity', open ? 'opacity-100' : 'opacity-0')} aria-label={t('nav.close')} />
        <aside
          ref={drawerRef}
          className={cn(
            'absolute inset-y-0 start-0 flex w-[86%] max-w-sm flex-col bg-cream-50 shadow-2xl transition-transform duration-300',
            open ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full',
          )}
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.menu')}
        >
          <div className="flex h-16 items-center justify-between border-b border-ink-100 px-5">
            <Logo />
            <button type="button" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-cream-200" aria-label={t('nav.close')}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5">
            <SearchBox onDone={() => setOpen(false)} />
            <nav className="mt-5 space-y-0.5" aria-label="Mobile">
              {NAV.map(({ to, key, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  tabIndex={open ? 0 : -1}
                  className={({ isActive }) => cn('flex items-center justify-between rounded-xl px-3 py-3.5 text-base font-medium', isActive ? 'bg-ink-700 text-white' : 'text-ink-700 hover:bg-cream-200')}
                >
                  {t(`nav.${key}`)}
                  <ArrowRight className="flip-rtl h-4 w-4 opacity-40" />
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center justify-between border-t border-ink-100 px-5 py-4">
            <span className="text-xs text-ink-400">{t('nav.language')}</span>
            <LanguageSwitcher />
          </div>
        </aside>
      </div>
    </>
  );
}
