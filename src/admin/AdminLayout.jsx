import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BadgePercent, ExternalLink, Gift, Receipt, RotateCcw, LayoutDashboard, LayoutGrid, LogOut, Mail, Megaphone, Menu, Package, PlusCircle, Settings, Store, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from './auth';
import { useQuery } from '@tanstack/react-query';
import { ordersSummary, returnsSummary } from './api';
import Logo from '../components/ui/Logo';
import { LanguageSwitcher } from '../components/layout/Header';
import { cn } from '../lib/utils';

const GROUPS = [
  {
    key: null,
    items: [{ to: '/admin', key: 'dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    key: 'sales',
    items: [
      { to: '/admin/orders', key: 'orders', icon: Receipt },
      { to: '/admin/returns', key: 'returns', icon: RotateCcw },
      { to: '/admin/offers', key: 'offers', icon: Gift },
    ],
  },
  {
    key: 'catalog',
    items: [
      { to: '/admin/products', key: 'products', icon: Package, end: true },
      { to: '/admin/products/new', key: 'addProduct', icon: PlusCircle },
      { to: '/admin/deals', key: 'deals', icon: BadgePercent },
      { to: '/admin/brands', key: 'brands', icon: Store },
      { to: '/admin/categories', key: 'categories', icon: LayoutGrid },
    ],
  },
  {
    key: 'marketing',
    items: [
      { to: '/admin/promotions', key: 'promotions', icon: Megaphone },
      { to: '/admin/subscribers', key: 'subscribers', icon: Mail },
      { to: '/admin/settings', key: 'settings', icon: Settings },
    ],
  },
];

export default function AdminLayout() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  // Pending orders badge in the sidebar (refreshes every minute).
  const summary = useQuery({ queryKey: ['admin-orders-summary', '', ''], queryFn: () => ordersSummary(), refetchInterval: 60_000 });
  const returns = useQuery({ queryKey: ['admin-returns-summary'], queryFn: returnsSummary, refetchInterval: 60_000 });
  const badges = { orders: summary.data?.pending ?? 0, returns: returns.data?.pending ?? 0 };
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo light to="/admin" />
        <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 lg:hidden" aria-label={t('nav.close')}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-300/80">{t('admin.panel')}</p>
      <nav className="mt-4 flex-1 space-y-6 overflow-y-auto px-3">
        {GROUPS.map((g) => (
          <div key={g.key || 'main'}>
            {g.key && <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/35">{t(`admin.nav.${g.key}`)}</p>}
            <div className="space-y-0.5">
              {g.items.map(({ to, key, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-white text-ink-800 shadow-sm' : 'text-white/70 hover:bg-white/10 hover:text-white')
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{t(`admin.nav.${key}`)}</span>
                  {badges[key] > 0 && (
                    <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-white" title={t(key === 'orders' ? 'admin.orders.pendingOrders' : 'admin.returns.pending')} dir="ltr">
                      {badges[key]}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <p className="text-[11px] text-white/40">{t('admin.signedInAs')}</p>
        <p className="truncate text-sm font-medium text-white/90" dir="ltr">
          {user?.email}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <LanguageSwitcher dark />
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white">
            <LogOut className="flip-rtl h-3.5 w-3.5" /> {t('admin.signOut')}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream-100">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 bg-ink-800 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-ink-900/50" onClick={() => setOpen(false)} aria-label={t('nav.close')} />
          <aside className="absolute inset-y-0 start-0 w-72 animate-fade-up bg-ink-800">{sidebar}</aside>
        </div>
      )}
      <div className="lg:ps-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-100 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-cream-200 lg:hidden" aria-label={t('nav.menu')}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-ink-700 lg:hidden">{t('admin.panel')}</span>
          <div className="ms-auto flex items-center gap-2">
            <Link to="/admin/products/new" className="btn-primary btn-sm hidden sm:inline-flex">
              <PlusCircle className="h-3.5 w-3.5" /> {t('admin.nav.addProduct')}
            </Link>
            <a href="/" target="_blank" rel="noopener" className="btn-outline btn-sm">
              <ExternalLink className="h-3.5 w-3.5" /> {t('admin.viewSite')}
            </a>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
