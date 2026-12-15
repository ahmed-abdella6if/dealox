import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pencil, PlusCircle, Search, Star, Store, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { deleteBrand, deleteBrands, listBrandsAdmin, saveBrand } from '../api';
import { ConfirmDialog, PageHeader, Toggle } from '../components/ui';
import BrandForm from '../components/BrandForm';
import BrandLogo from '../../components/product/BrandLogo';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import BulkBar from '../components/BulkBar';
import { hostOf } from '../../lib/utils';

export default function BrandsAdminPage() {
  const { t, pick } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const brands = useQuery({ queryKey: ['admin-brands'], queryFn: listBrandsAdmin });
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null); // brand or {} for new
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const toggleOne = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const refresh = () => ['admin-brands', 'brands', 'brand', 'catalog-counts', 'deals', 'deal-listing'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (brands.data ?? []).filter((b) => !term || [b.name_en, b.name_ar, b.slug, ...(b.domains || [])].some((v) => v?.toLowerCase().includes(term)));
  }, [brands.data, q]);

  const doBulkDelete = async () => {
    setBusy(true);
    try {
      await deleteBrands([...selected]);
      toast(t('admin.bulk.deleted', { n: selected.size }));
      setSelected(new Set());
      setBulkConfirm(false);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const quick = async (b, fields) => {
    try {
      await saveBrand({ id: b.id, ...fields });
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteBrand(confirm.id);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('admin.brands.title')}
        subtitle={t('admin.brands.sub')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setModal({})}>
            <PlusCircle className="h-4 w-4" /> {t('admin.brands.add')}
          </button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.common.search')} className="input ps-9" />
        </div>
        {list.length > 0 && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-600">
            <input
              type="checkbox"
              className="h-4 w-4 accent-ink-700"
              checked={list.every((b) => selected.has(b.id))}
              ref={(el) => el && (el.indeterminate = list.some((b) => selected.has(b.id)) && !list.every((b) => selected.has(b.id)))}
              onChange={(e) => setSelected((s) => { const n = new Set(s); list.forEach((b) => (e.target.checked ? n.add(b.id) : n.delete(b.id))); return n; })}
            />
            {q ? t('admin.bulk.selectShown', { n: list.length }) : t('admin.bulk.selectAll')}
          </label>
        )}
      </div>
      {brands.isError ? (
        <ErrorState error={brands.error} onRetry={brands.refetch} />
      ) : brands.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-44 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={Store} title={q ? t('admin.common.noResults') : t('admin.brands.empty')} action={<button type="button" className="btn-primary" onClick={() => setModal({})}>{t('admin.brands.add')}</button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((b) => (
            <div key={b.id} className={`card relative flex flex-col p-5 ${b.is_active ? '' : 'opacity-70'} ${selected.has(b.id) ? 'ring-2 ring-ink-700' : ''}`}>
              <div className="flex items-start gap-4">
                <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-ink-700" checked={selected.has(b.id)} onChange={() => toggleOne(b.id)} aria-label={t('admin.bulk.selectItem', { name: pick(b, 'name') })} />
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-cream-100 p-2">
                  <BrandLogo brand={b} className="max-h-12" textClassName="text-xs text-center leading-tight" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold text-ink-800">
                    {pick(b, 'name')}
                    {b.is_featured && <Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" />}
                  </p>
                  <p className="text-xs text-ink-400">{b.name_ar && b.name_en !== pick(b, 'name') ? b.name_en : b.name_ar}</p>
                  {b.affiliate_code && <p className="mt-1 truncate text-xs font-medium text-emerald-700" dir="ltr" title={b.affiliate_code}>{b.affiliate_code}</p>}
                  {b.website_url && (
                    <a href={b.website_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-gold-700 hover:underline" dir="ltr">
                      {hostOf(b.website_url)} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <span className="rounded-full bg-cream-200 px-2.5 py-1 text-xs font-semibold text-ink-600">{b.product_count}</span>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3">
                <Toggle checked={b.is_active} onChange={(v) => quick(b, { is_active: v })} label={b.is_active ? t('admin.common.active') : t('admin.common.inactive')} />
                <div className="flex gap-1">
                  <a href={`/brands/${b.slug}`} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.preview')}>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button type="button" onClick={() => setModal(b)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.edit')}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setConfirm(b)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.delete')}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <BulkBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={() => setBulkConfirm(true)} />
      <ConfirmDialog
        open={bulkConfirm}
        title={t('admin.bulk.confirmBrands', { n: selected.size })}
        text={`${t('admin.brands.deleteWarn')} ${t('admin.common.confirmDeleteText')}`}
        onConfirm={doBulkDelete}
        onCancel={() => setBulkConfirm(false)}
        busy={busy}
      />
      <BrandForm open={!!modal} brand={modal?.id ? modal : null} onClose={() => setModal(null)} onSaved={refresh} />
      <ConfirmDialog
        open={!!confirm}
        title={t('admin.common.confirmDelete', { name: confirm ? pick(confirm, 'name') : '' })}
        text={`${t('admin.brands.deleteWarn')} ${t('admin.common.confirmDeleteText')}`}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
        busy={busy}
      />
    </>
  );
}
