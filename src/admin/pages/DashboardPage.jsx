import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BadgePercent, Clock4, Eye, LayoutGrid, Mail, MousePointerClick, Package, PlusCircle, Store, Target } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { getDashboardStats } from '../api';
import { PageHeader } from '../components/ui';
import { ErrorState } from '../../components/ui/States';
import { cn } from '../../lib/utils';

const NAVY = '#14254F';
const GOLD = '#B8976A';

function StatCard({ icon: Icon, label, value, sub, tone = 'ink', to }) {
  const body = (
    <div className="card flex items-start gap-4 p-5 transition hover:shadow-lift">
      <span
        className={cn(
          'grid h-11 w-11 shrink-0 place-items-center rounded-xl',
          tone === 'ink' && 'bg-ink-50 text-ink-700',
          tone === 'gold' && 'bg-gold-50 text-gold-600',
          tone === 'deal' && 'bg-deal-50 text-deal-600',
          tone === 'green' && 'bg-emerald-50 text-emerald-600',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-400">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-ink-800" dir="ltr">
          {value}
        </p>
        {sub && <p className="mt-0.5 text-[11px] text-ink-400">{sub}</p>}
      </div>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function TopList({ title, items, metric, empty }) {
  const { pick, formatNumber, t } = useI18n();
  return (
    <div className="card p-5">
      <h3 className="mb-4 font-semibold text-ink-800">{title}</h3>
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-300">{empty}</p>
      ) : (
        <ol className="space-y-3">
          {items.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3">
              <span className="w-4 text-xs font-bold text-ink-300">{i + 1}</span>
              <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-cream-200">{p.cover_image_url && <img src={p.cover_image_url} alt="" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <Link to={`/admin/products/${p.id}/edit`} className="block truncate text-sm font-medium text-ink-700 hover:underline">
                  {pick(p, 'name')}
                </Link>
                <p className="truncate text-[11px] text-ink-400">{(pick({ name_en: p.brand_en, name_ar: p.brand_ar }, 'name')) || t('common.independent')}</p>
              </div>
              <div className="text-end">
                <p className="text-sm font-bold text-ink-800">{formatNumber(p[metric])}</p>
                <p className="text-[10px] text-ink-400">{metric === 'views' ? t('admin.products.views') : t('admin.products.clicks')}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { t, pick, formatNumber, formatDate, locale } = useI18n();
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['admin-stats', days], queryFn: () => getDashboardStats(days) });

  const totals = data?.totals ?? {};
  const ctr = totals.views ? ((totals.clicks / totals.views) * 100).toFixed(1) : '0.0';
  const daily = (data?.daily ?? []).map((d) => ({ ...d, label: formatDate(d.day, { month: 'short', day: 'numeric' }) }));
  const brands = (data?.top_brands ?? []).map((b) => ({ name: pick(b, 'name'), views: Number(b.views), clicks: Number(b.clicks) }));

  return (
    <>
      <PageHeader
        title={t('admin.dashboard.title')}
        subtitle={t('admin.dashboard.sub')}
        actions={
          <Link to="/admin/products/new" className="btn-primary">
            <PlusCircle className="h-4 w-4" /> {t('admin.nav.addProduct')}
          </Link>
        }
      />
      {isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isLoading
              ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-[92px] rounded-2xl" />)
              : [
                  { icon: Package, label: t('admin.dashboard.products'), value: formatNumber(totals.products), to: '/admin/products' },
                  { icon: Store, label: t('admin.dashboard.brands'), value: formatNumber(totals.brands), to: '/admin/brands', tone: 'gold' },
                  { icon: LayoutGrid, label: t('admin.dashboard.categories'), value: formatNumber(totals.categories), to: '/admin/categories', tone: 'gold' },
                  { icon: BadgePercent, label: t('admin.dashboard.active'), value: formatNumber(totals.active_deals), to: '/admin/deals', tone: 'green' },
                  { icon: Clock4, label: t('admin.dashboard.expired'), value: formatNumber(totals.expired_deals), to: '/admin/deals?tab=expired', tone: 'deal' },
                  { icon: Eye, label: t('admin.dashboard.views'), value: formatNumber(totals.views), sub: t('admin.dashboard.inPeriod', { n: formatNumber(totals.views_period) }) },
                  { icon: MousePointerClick, label: t('admin.dashboard.clicks'), value: formatNumber(totals.clicks), sub: t('admin.dashboard.inPeriod', { n: formatNumber(totals.clicks_period) }), tone: 'gold' },
                  { icon: Target, label: t('admin.dashboard.ctr'), value: `${ctr}%`, sub: `${t('admin.dashboard.subscribers')}: ${formatNumber(totals.subscribers)}`, tone: 'green' },
                ].map((s) => <StatCard key={s.label} {...s} />)}
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <div className="card p-5 xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold text-ink-800">{t('admin.dashboard.activity')}</h3>
                <div className="flex gap-1 rounded-full bg-cream-200 p-1 text-xs font-semibold">
                  {[7, 30, 90].map((d) => (
                    <button key={d} type="button" onClick={() => setDays(d)} className={cn('rounded-full px-3 py-1', days === d ? 'bg-white text-ink-800 shadow-sm' : 'text-ink-500')}>
                      {t(`admin.dashboard.last${d}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-72" dir="ltr">
                {isLoading ? (
                  <div className="skeleton h-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={locale === 'ar' ? [...daily].reverse() : daily} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gViews" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={NAVY} stopOpacity={0.25} />
                          <stop offset="100%" stopColor={NAVY} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gClicks" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={GOLD} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#EEF1F8" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7F92C0' }} tickLine={false} axisLine={false} minTickGap={24} reversed={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#7F92C0' }} tickLine={false} axisLine={false} orientation={locale === 'ar' ? 'right' : 'left'} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #D9DFEE', fontSize: 12 }} />
                      <Area type="monotone" dataKey="views" name={t('admin.dashboard.views')} stroke={NAVY} strokeWidth={2} fill="url(#gViews)" />
                      <Area type="monotone" dataKey="clicks" name={t('admin.dashboard.clicks')} stroke={GOLD} strokeWidth={2} fill="url(#gClicks)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
            <div className="card p-5">
              <h3 className="mb-4 font-semibold text-ink-800">{t('admin.dashboard.topBrands')}</h3>
              <div className="h-72" dir="ltr">
                {isLoading ? (
                  <div className="skeleton h-full" />
                ) : brands.length === 0 ? (
                  <p className="grid h-full place-items-center text-sm text-ink-300">{t('admin.dashboard.noData')}</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={brands} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid stroke="#EEF1F8" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#7F92C0' }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: '#2A417A' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #D9DFEE', fontSize: 12 }} />
                      <Bar dataKey="views" name={t('admin.dashboard.views')} fill={NAVY} radius={[0, 6, 6, 0]} barSize={10} />
                      <Bar dataKey="clicks" name={t('admin.dashboard.clicks')} fill={GOLD} radius={[0, 6, 6, 0]} barSize={10} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <TopList title={t('admin.dashboard.topViewed')} items={data?.top_viewed ?? []} metric="views" empty={t('admin.dashboard.noData')} />
            <TopList title={t('admin.dashboard.topClicked')} items={data?.top_clicked ?? []} metric="clicks" empty={t('admin.dashboard.noData')} />
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <span className="me-2 self-center text-xs font-semibold uppercase tracking-wider text-ink-400">{t('admin.dashboard.quick')}</span>
            <Link to="/admin/brands" className="btn-outline btn-sm">
              <Store className="h-3.5 w-3.5" /> {t('admin.brands.add')}
            </Link>
            <Link to="/admin/categories" className="btn-outline btn-sm">
              <LayoutGrid className="h-3.5 w-3.5" /> {t('admin.categories.add')}
            </Link>
            <Link to="/admin/subscribers" className="btn-outline btn-sm">
              <Mail className="h-3.5 w-3.5" /> {t('admin.nav.subscribers')}
            </Link>
          </div>
        </>
      )}
    </>
  );
}
