import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Loader2, Pencil, PlusCircle, Search, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { deleteOffer, listBrandsAdmin, listCategoriesAdmin, listOfferProductsMini, listOffersAdmin, offerStats, saveOffer } from '../api';
import { ConfirmDialog, Field, Modal, PageHeader, Toggle } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import { OfferBadge } from '../../components/product/OfferBadge';
import { offerLabel } from '../../lib/offers';
import { categoryTree } from '../../lib/categories';
import { cn, fromLocalInput, toLocalInput } from '../../lib/utils';

const EMPTY = {
  name_en: '',
  name_ar: '',
  buy_qty: 1,
  get_qty: 1,
  reward: 'free', // free | percent
  get_discount_percent: 50,
  applies_to: 'all',
  product_ids: [],
  category_ids: [],
  brand_ids: [],
  include_affiliate: false,
  is_active: true,
  starts_at: '',
  ends_at: '',
  priority: 0,
};

export function offerState(o) {
  const now = Date.now();
  if (!o.is_active) return 'off';
  if (o.starts_at && new Date(o.starts_at).getTime() > now) return 'scheduled';
  if (o.ends_at && new Date(o.ends_at).getTime() <= now) return 'ended';
  return 'live';
}

const STATE_STYLE = {
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  scheduled: 'bg-gold-50 text-gold-700 ring-gold-200',
  ended: 'bg-ink-50 text-ink-500 ring-ink-100',
  off: 'bg-ink-50 text-ink-500 ring-ink-100',
};

function OfferForm({ open, offer, onClose, onSaved }) {
  const { t, pick, formatPrice } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const products = useQuery({
    queryKey: ['admin-offer-products', form.include_affiliate],
    queryFn: () => listOfferProductsMini(form.include_affiliate),
    enabled: open,
  });
  const categories = useQuery({ queryKey: ['admin-categories'], queryFn: listCategoriesAdmin, enabled: open });
  const brands = useQuery({ queryKey: ['admin-brands'], queryFn: listBrandsAdmin, enabled: open });

  useEffect(() => {
    if (!open) return;
    setForm(
      offer
        ? {
            ...EMPTY,
            ...offer,
            name_en: offer.name_en || '',
            name_ar: offer.name_ar || '',
            brand_ids: offer.brand_ids || [],
            reward: offer.get_discount_percent >= 100 ? 'free' : 'percent',
            get_discount_percent: offer.get_discount_percent >= 100 ? 50 : offer.get_discount_percent,
            starts_at: toLocalInput(offer.starts_at),
            ends_at: toLocalInput(offer.ends_at),
          }
        : EMPTY,
    );
    setErrors({});
    setQ('');
  }, [open, offer]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v && v.target ? v.target.value : v }));
  const toggleIn = (k, id) => setForm((f) => ({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] }));

  const buy = Math.max(1, Math.min(10, Number(form.buy_qty) || 1));
  const get = Math.max(1, Math.min(10, Number(form.get_qty) || 1));
  const pct = form.reward === 'free' ? 100 : Math.max(1, Math.min(99, Number(form.get_discount_percent) || 0));
  const preview = { buy_qty: buy, get_qty: get, get_discount_percent: pct, name_en: form.name_en.trim(), name_ar: form.name_ar.trim() };

  const list = products.data ?? [];
  const term = q.trim().toLowerCase();
  const filtered = term ? list.filter((p) => `${p.name_en} ${p.name_ar || ''} ${p.slug}`.toLowerCase().includes(term)) : list;
  const tree = categoryTree(categories.data ?? []);

  const submit = async () => {
    const e = {};
    if (!(Number(form.buy_qty) >= 1 && Number(form.buy_qty) <= 10)) e.buy_qty = t('admin.offers.qtyRange');
    if (!(Number(form.get_qty) >= 1 && Number(form.get_qty) <= 10)) e.get_qty = t('admin.offers.qtyRange');
    if (form.reward === 'percent' && !(Number(form.get_discount_percent) >= 1 && Number(form.get_discount_percent) <= 99)) e.pct = t('admin.offers.pctRange');
    if (form.applies_to === 'products' && form.product_ids.length === 0) e.scope = t('admin.offers.pickProducts');
    if (form.applies_to === 'categories' && form.category_ids.length === 0) e.scope = t('admin.offers.pickCategories');
    if (form.applies_to === 'brands' && form.brand_ids.length === 0) e.scope = t('admin.offers.pickBrands');
    if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) e.ends_at = t('admin.offers.endsAfter');
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await saveOffer({
        ...(offer?.id ? { id: offer.id } : {}),
        name_en: form.name_en.trim() || null,
        name_ar: form.name_ar.trim() || null,
        buy_qty: buy,
        get_qty: get,
        get_discount_percent: pct,
        applies_to: form.applies_to,
        product_ids: form.applies_to === 'products' ? form.product_ids : [],
        category_ids: form.applies_to === 'categories' ? form.category_ids : [],
        brand_ids: form.applies_to === 'brands' ? form.brand_ids : [],
        include_affiliate: !!form.include_affiliate,
        is_active: form.is_active,
        starts_at: fromLocalInput(form.starts_at),
        ends_at: fromLocalInput(form.ends_at),
        priority: Math.max(-1000, Math.min(1000, Number(form.priority) || 0)),
      });
      toast(offer?.id ? t('admin.offers.updated') : t('admin.offers.created'));
      onSaved();
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={offer?.id ? t('admin.offers.edit') : t('admin.offers.add')}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t('admin.common.cancel')}
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('admin.common.save')}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('admin.offers.buy')} error={errors.buy_qty} htmlFor="of-buy">
            <input id="of-buy" type="number" min={1} max={10} className="input" dir="ltr" value={form.buy_qty} onChange={set('buy_qty')} />
          </Field>
          <Field label={t('admin.offers.get')} error={errors.get_qty} htmlFor="of-get">
            <input id="of-get" type="number" min={1} max={10} className="input" dir="ltr" value={form.get_qty} onChange={set('get_qty')} />
          </Field>
          <Field label={t('admin.offers.reward')} error={errors.pct}>
            <div className="flex gap-2">
              <select className="input" value={form.reward} onChange={set('reward')} aria-label={t('admin.offers.reward')}>
                <option value="free">{t('admin.offers.free')}</option>
                <option value="percent">{t('admin.offers.percentOff')}</option>
              </select>
              {form.reward === 'percent' && (
                <input type="number" min={1} max={99} className="input w-24" dir="ltr" value={form.get_discount_percent} onChange={set('get_discount_percent')} aria-label="%" />
              )}
            </div>
          </Field>
        </div>

        <div className="rounded-2xl bg-cream-100 p-4">
          <OfferBadge offer={preview} size="lg" />
          <p className="mt-2 text-sm text-ink-600">
            {t('admin.offers.example', { total: buy + get, pay: buy, get, what: pct >= 100 ? t('admin.offers.exampleFree') : t('admin.offers.examplePct', { pct }) })}
          </p>
          <p className="mt-1 text-xs text-ink-400">{t('admin.offers.rule')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.offers.nameEn')} hint={t('admin.offers.nameHint')}>
            <input className="input" dir="ltr" maxLength={120} value={form.name_en} onChange={set('name_en')} placeholder={offerLabel({ ...preview, name_en: '' }, t)} />
          </Field>
          <Field label={t('admin.offers.nameAr')}>
            <input className="input" dir="rtl" maxLength={120} value={form.name_ar} onChange={set('name_ar')} />
          </Field>
        </div>

        <fieldset>
          <legend className="label">{t('admin.offers.appliesTo')}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
            {['all', 'brands', 'categories', 'products'].map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={form.applies_to === k}
                onClick={() => setForm((f) => ({ ...f, applies_to: k }))}
                className={cn('rounded-xl px-3 py-2.5 text-sm font-medium ring-1 transition', form.applies_to === k ? 'bg-ink-700 text-white ring-ink-700' : 'bg-white text-ink-700 ring-ink-100 hover:ring-ink-300')}
              >
                {t(`admin.offers.scope.${k}`)}
              </button>
            ))}
          </div>
          {errors.scope && <p className="mt-1.5 text-xs font-medium text-deal-600">{errors.scope}</p>}

          {form.applies_to === 'products' && (
            <div className="mt-3 rounded-2xl ring-1 ring-ink-100">
              <div className="flex items-center gap-2 border-b border-ink-100 px-3 py-2">
                <Search className="h-4 w-4 text-ink-400" />
                <input className="w-full bg-transparent text-sm focus:outline-none" placeholder={t('admin.offers.searchProducts')} value={q} onChange={(e) => setQ(e.target.value)} />
                <span className="shrink-0 text-xs text-ink-400">{t('admin.offers.selected', { n: form.product_ids.length })}</span>
              </div>
              <ul className="max-h-64 divide-y divide-ink-50 overflow-y-auto">
                {products.isLoading && <li className="p-3 text-sm text-ink-400">…</li>}
                {!products.isLoading && filtered.length === 0 && <li className="p-3 text-sm text-ink-400">{t('admin.offers.noOwnProducts')}</li>}
                {filtered.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-cream-100">
                      <input type="checkbox" className="h-4 w-4 accent-ink-700" checked={form.product_ids.includes(p.id)} onChange={() => toggleIn('product_ids', p.id)} />
                      <span className="h-10 w-8 shrink-0 overflow-hidden rounded bg-cream-200">{p.cover_image_url && <img src={p.cover_image_url} alt="" className="h-full w-full object-cover" />}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink-700">{pick(p, 'name')}</span>
                      {!p.is_own_product && <span className="shrink-0 rounded bg-gold-50 px-1.5 text-[10px] font-semibold text-gold-700">{p.brand ? pick(p.brand, 'name') : t('admin.offers.affiliate')}</span>}
                      <span className="shrink-0 text-xs text-ink-400">{formatPrice(p.discounted_price ?? p.original_price, p.currency || 'EGP')}</span>
                      {p.status !== 'active' && <span className="shrink-0 rounded bg-ink-50 px-1.5 text-[10px] text-ink-500">{p.status}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {form.applies_to === 'categories' && (
            <ul className="mt-3 max-h-64 divide-y divide-ink-50 overflow-y-auto rounded-2xl ring-1 ring-ink-100">
              {tree.map(({ category: c, depth }) => (
                <li key={c.id}>
                  <label className={cn('flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-cream-100', depth && 'ps-9')}>
                    <input type="checkbox" className="h-4 w-4 accent-ink-700" checked={form.category_ids.includes(c.id)} onChange={() => toggleIn('category_ids', c.id)} />
                    <span className={cn('text-sm', depth ? 'text-ink-600' : 'font-medium text-ink-800')}>{pick(c, 'name')}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {form.applies_to === 'categories' && <p className="mt-1.5 text-xs text-ink-400">{t('admin.offers.categoriesHint')}</p>}

          {form.applies_to === 'brands' && (
            <>
              <ul className="mt-3 max-h-64 divide-y divide-ink-50 overflow-y-auto rounded-2xl ring-1 ring-ink-100">
                {(brands.data ?? []).map((b) => (
                  <li key={b.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-cream-100">
                      <input type="checkbox" className="h-4 w-4 accent-ink-700" checked={form.brand_ids.includes(b.id)} onChange={() => toggleIn('brand_ids', b.id)} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-800">{pick(b, 'name')}</span>
                      <span className="shrink-0 text-xs text-ink-400">{t('admin.offers.nProductsShort', { n: b.product_count ?? 0 })}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-xs text-ink-400">{t('admin.offers.brandsHint')}</p>
            </>
          )}
          {form.applies_to === 'all' && <p className="mt-1.5 text-xs text-ink-400">{form.include_affiliate ? t('admin.offers.allHintAffiliate') : t('admin.offers.allHint')}</p>}
        </fieldset>

        <div className={cn('rounded-2xl p-4 ring-1', form.include_affiliate ? 'bg-gold-50 ring-gold-200' : 'bg-white ring-ink-100')}>
          <Toggle checked={!!form.include_affiliate} onChange={(v) => setForm((f) => ({ ...f, include_affiliate: v }))} label={t('admin.offers.includeAffiliate')} />
          <p className="mt-2 text-xs leading-relaxed text-ink-500">{t('admin.offers.includeAffiliateHint')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.offers.startsAt')}>
            <input type="datetime-local" className="input" value={form.starts_at} onChange={set('starts_at')} />
          </Field>
          <Field label={t('admin.offers.endsAt')} error={errors.ends_at}>
            <input type="datetime-local" className="input" value={form.ends_at} onChange={set('ends_at')} />
          </Field>
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <Toggle checked={form.is_active} onChange={set('is_active')} label={t('admin.common.active')} />
          <Field label={t('admin.offers.priority')} hint={t('admin.offers.priorityHint')} className="w-60">
            <input type="number" min={-1000} max={1000} className="input" dir="ltr" value={form.priority} onChange={set('priority')} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export default function OffersPage() {
  const { t, pick, formatDate, formatPrice, formatNumber } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const offers = useQuery({ queryKey: ['admin-offers'], queryFn: listOffersAdmin });
  const stats = useQuery({ queryKey: ['admin-offer-stats'], queryFn: offerStats });
  const cats = useQuery({ queryKey: ['admin-categories'], queryFn: listCategoriesAdmin });
  const [modal, setModal] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => ['admin-offers', 'offers', 'admin-offer-stats'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const catName = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, pick(c, 'name')])), [cats.data, pick]);
  const brandsList = useQuery({ queryKey: ['admin-brands'], queryFn: listBrandsAdmin });
  const brandName = useMemo(() => new Map((brandsList.data ?? []).map((b) => [b.id, pick(b, 'name')])), [brandsList.data, pick]);

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteOffer(confirm.id);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const scopeText = (o) =>
    o.applies_to === 'all'
      ? t('admin.offers.scope.all')
      : o.applies_to === 'products'
        ? t('admin.offers.nProducts', { n: o.product_ids.length })
        : o.applies_to === 'brands'
          ? (o.brand_ids || []).map((id) => brandName.get(id) || '—').join(', ')
          : o.category_ids.map((id) => catName.get(id) || '—').join(', ');

  const list = offers.data ?? [];

  return (
    <>
      <PageHeader
        title={t('admin.offers.title')}
        subtitle={t('admin.offers.sub')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setModal({})}>
            <PlusCircle className="h-4 w-4" /> {t('admin.offers.add')}
          </button>
        }
      />
      {offers.isError ? (
        <ErrorState error={offers.error} onRetry={offers.refetch} />
      ) : offers.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-40 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Gift}
          title={t('admin.offers.empty')}
          text={t('admin.offers.emptyText')}
          action={
            <button type="button" className="btn-primary" onClick={() => setModal({})}>
              <PlusCircle className="h-4 w-4" /> {t('admin.offers.add')}
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => {
            const state = offerState(o);
            const s = stats.data?.[o.id];
            return (
              <div key={o.id} className={cn('card flex flex-col p-4', state !== 'live' && 'opacity-75')}>
                <div className="flex items-start justify-between gap-2">
                  <OfferBadge offer={o} size="lg" />
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', STATE_STYLE[state])}>{t(`admin.offers.state.${state}`)}</span>
                </div>
                {(o.name_en || o.name_ar) && <p className="mt-2 text-xs text-ink-400">{offerLabel({ ...o, name_en: '', name_ar: '' }, t)}</p>}
                <p className="mt-2 line-clamp-2 text-sm text-ink-600">{scopeText(o)}</p>
                {o.include_affiliate && <p className="mt-1 text-xs font-medium text-gold-700">{t('admin.offers.alsoAffiliate')}</p>}
                {(o.starts_at || o.ends_at) && (
                  <p className="mt-1 text-xs text-ink-400">
                    {o.starts_at ? formatDate(o.starts_at) : '…'} → {o.ends_at ? formatDate(o.ends_at) : '…'}
                  </p>
                )}
                <p className="mt-2 text-xs text-ink-500">
                  {t('admin.offers.usage', { orders: formatNumber(s?.orders ?? 0), amount: formatPrice(s?.discount ?? 0, 'EGP') })}
                </p>
                <div className="mt-auto flex items-center justify-end gap-1 pt-3">
                  <Toggle
                    checked={o.is_active}
                    onChange={async (v) => {
                      try {
                        await saveOffer({ id: o.id, is_active: v });
                        refresh();
                      } catch (e) {
                        toast(e.message, 'error');
                      }
                    }}
                  />
                  <button type="button" onClick={() => setModal(o)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.edit')}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setConfirm(o)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.delete')}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <OfferForm open={!!modal} offer={modal?.id ? modal : null} onClose={() => setModal(null)} onSaved={refresh} />
      <ConfirmDialog
        open={!!confirm}
        title={t('admin.common.confirmDelete', { name: confirm ? offerLabel(confirm, t, pick) : '' })}
        text={t('admin.offers.deleteText')}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
        busy={busy}
      />
    </>
  );
}
