import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CornerDownRight, ExternalLink, LayoutGrid, Pencil, PlusCircle, Star, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { deleteCategory, listCategoriesAdmin, saveCategory } from '../api';
import { categoryPath, categoryTree } from '../../lib/categories';
import { ConfirmDialog, PageHeader, Toggle } from '../components/ui';
import CategoryForm from '../components/CategoryForm';
import CategoryIcon from '../../components/ui/CategoryIcon';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export default function CategoriesAdminPage() {
  const { t, pick } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const categories = useQuery({ queryKey: ['admin-categories'], queryFn: listCategoriesAdmin });
  const [modal, setModal] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => ['admin-categories', 'categories', 'category', 'catalog-counts'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const quick = async (c, fields) => {
    try {
      await saveCategory({ id: c.id, ...fields });
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteCategory(confirm.id);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const list = categories.data ?? [];

  return (
    <>
      <PageHeader
        title={t('admin.categories.title')}
        subtitle={t('admin.categories.sub')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setModal({})}>
            <PlusCircle className="h-4 w-4" /> {t('admin.categories.add')}
          </button>
        }
      />
      {categories.isError ? (
        <ErrorState error={categories.error} onRetry={categories.refetch} />
      ) : categories.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={LayoutGrid} title={t('admin.categories.empty')} action={<button type="button" className="btn-primary" onClick={() => setModal({})}>{t('admin.categories.add')}</button>} />
      ) : (
        <div className="card divide-y divide-ink-100/70">
          {categoryTree(list).map(({ category: c, depth }) => (
            <div key={c.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${depth ? 'bg-cream-50/60 ps-8 sm:ps-12' : ''} ${c.is_active ? '' : 'opacity-70'}`}>
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl bg-cream-200">
                  {c.image_url && <img src={c.image_url} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute bottom-1 end-1 grid h-6 w-6 place-items-center rounded-full bg-white text-gold-600 shadow">
                    <CategoryIcon name={c.icon} className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-ink-800">
                    {depth > 0 && <CornerDownRight className="flip-rtl h-3.5 w-3.5 text-ink-300" />}
                    {pick(c, 'name')} {c.is_featured && <Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" />}
                    {c.gender && <span className="rounded-full bg-gold-50 px-2 py-0.5 text-[10px] font-semibold text-gold-800 ring-1 ring-gold-200">{t(`categories.gender.${c.gender}`)}</span>}
                  </p>
                  <p className="text-xs text-ink-400">
                    {c.name_en} · {c.name_ar || '—'} · <span dir="ltr">/{c.slug}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-cream-200 px-2.5 py-1 text-xs font-semibold text-ink-600">
                  {c.product_count} {t('admin.categories.products')}
                </span>
                <Toggle checked={c.is_active} onChange={(v) => quick(c, { is_active: v })} />
                <a href={categoryPath(c, list)} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.preview')}>
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button type="button" onClick={() => setModal(c)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.edit')}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setConfirm(c)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.delete')}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <CategoryForm open={!!modal} category={modal?.id ? modal : null} categories={list} onClose={() => setModal(null)} onSaved={refresh} />
      <ConfirmDialog
        open={!!confirm}
        title={t('admin.common.confirmDelete', { name: confirm ? pick(confirm, 'name') : '' })}
        text={`${t('admin.categories.deleteWarn')} ${t('admin.common.confirmDeleteText')}`}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
        busy={busy}
      />
    </>
  );
}
