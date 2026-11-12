import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Megaphone, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { deletePromotion, listPromotionsAdmin, savePromotion } from '../api';
import { ConfirmDialog, Field, ImageField, Modal, PageHeader, Toggle } from '../components/ui';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import { fromLocalInput, toLocalInput } from '../../lib/utils';

const EMPTY = {
  placement: 'hero',
  title_en: '',
  title_ar: '',
  subtitle_en: '',
  subtitle_ar: '',
  eyebrow_en: '',
  eyebrow_ar: '',
  cta_label_en: '',
  cta_label_ar: '',
  link_url: '/deals',
  image_url: '',
  is_active: true,
  starts_at: '',
  ends_at: '',
  sort_order: 0,
};

function PromotionForm({ open, promo, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY, ...(promo || {}), starts_at: toLocalInput(promo?.starts_at), ends_at: toLocalInput(promo?.ends_at) });
      setErrors({});
    }
  }, [open, promo]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v && v.target ? v.target.value : v }));
  const nul = (v) => (v && String(v).trim() ? String(v).trim() : null);

  const submit = async () => {
    const e = {};
    if (!form.title_en.trim()) e.title_en = true;
    if (form.link_url && !/^(https?:\/\/|\/)/i.test(form.link_url.trim())) e.link_url = t('admin.promotions.linkHint');
    if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) e.ends_at = '>';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await savePromotion({
        ...(promo?.id ? { id: promo.id } : {}),
        placement: form.placement,
        title_en: form.title_en.trim(),
        title_ar: nul(form.title_ar),
        subtitle_en: nul(form.subtitle_en),
        subtitle_ar: nul(form.subtitle_ar),
        eyebrow_en: nul(form.eyebrow_en),
        eyebrow_ar: nul(form.eyebrow_ar),
        cta_label_en: nul(form.cta_label_en),
        cta_label_ar: nul(form.cta_label_ar),
        link_url: nul(form.link_url),
        image_url: nul(form.image_url),
        is_active: form.is_active,
        starts_at: fromLocalInput(form.starts_at),
        ends_at: fromLocalInput(form.ends_at),
        sort_order: Number(form.sort_order) || 0,
      });
      toast(promo?.id ? t('admin.promotions.updated') : t('admin.promotions.created'));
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
      title={promo?.id ? t('admin.promotions.edit') : t('admin.promotions.add')}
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('admin.promotions.placement')}>
          <select className="input" value={form.placement} onChange={set('placement')}>
            <option value="hero">{t('admin.promotions.hero')}</option>
            <option value="seasonal">{t('admin.promotions.seasonal')}</option>
          </select>
        </Field>
        <Field label={t('admin.promotions.link')} hint={t('admin.promotions.linkHint')} error={errors.link_url}>
          <input className="input" value={form.link_url || ''} onChange={set('link_url')} dir="ltr" />
        </Field>
        <Field label={t('admin.promotions.titleEn')} required error={errors.title_en}>
          <input className={`input ${errors.title_en ? 'input-error' : ''}`} value={form.title_en} onChange={set('title_en')} dir="ltr" maxLength={160} />
        </Field>
        <Field label={t('admin.promotions.titleAr')}>
          <input className="input" value={form.title_ar || ''} onChange={set('title_ar')} dir="rtl" maxLength={160} />
        </Field>
        <Field label={t('admin.promotions.subtitleEn')}>
          <textarea className="input min-h-[70px]" value={form.subtitle_en || ''} onChange={set('subtitle_en')} dir="ltr" maxLength={400} />
        </Field>
        <Field label={t('admin.promotions.subtitleAr')}>
          <textarea className="input min-h-[70px]" value={form.subtitle_ar || ''} onChange={set('subtitle_ar')} dir="rtl" maxLength={400} />
        </Field>
        <Field label={t('admin.promotions.eyebrowEn')}>
          <input className="input" value={form.eyebrow_en || ''} onChange={set('eyebrow_en')} dir="ltr" maxLength={80} />
        </Field>
        <Field label={t('admin.promotions.eyebrowAr')}>
          <input className="input" value={form.eyebrow_ar || ''} onChange={set('eyebrow_ar')} dir="rtl" maxLength={80} />
        </Field>
        <Field label={t('admin.promotions.ctaEn')}>
          <input className="input" value={form.cta_label_en || ''} onChange={set('cta_label_en')} dir="ltr" maxLength={60} />
        </Field>
        <Field label={t('admin.promotions.ctaAr')}>
          <input className="input" value={form.cta_label_ar || ''} onChange={set('cta_label_ar')} dir="rtl" maxLength={60} />
        </Field>
        <Field label={t('admin.promotions.image')} className="sm:col-span-2">
          <ImageField value={form.image_url} onChange={set('image_url')} folder="promotions" aspect="aspect-video" />
        </Field>
        <Field label={t('admin.promotions.startsAt')}>
          <input type="datetime-local" className="input" value={form.starts_at} onChange={set('starts_at')} />
        </Field>
        <Field label={t('admin.promotions.endsAt')} error={errors.ends_at ? `${t('admin.promotions.endsAt')} > ${t('admin.promotions.startsAt')}` : null}>
          <input type="datetime-local" className="input" value={form.ends_at} onChange={set('ends_at')} />
        </Field>
        <div className="flex items-center gap-6 sm:col-span-2">
          <Toggle checked={form.is_active} onChange={set('is_active')} label={t('admin.common.active')} />
          <Field label={t('admin.common.sortOrder')} className="w-28">
            <input type="number" className="input" value={form.sort_order} onChange={set('sort_order')} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export default function PromotionsPage() {
  const { t, pick, formatDate } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const promos = useQuery({ queryKey: ['admin-promotions'], queryFn: listPromotionsAdmin });
  const [modal, setModal] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => ['admin-promotions', 'promotions'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const doDelete = async () => {
    setBusy(true);
    try {
      await deletePromotion(confirm.id);
      toast(t('admin.common.deleted'));
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const list = promos.data ?? [];

  return (
    <>
      <PageHeader
        title={t('admin.promotions.title')}
        subtitle={t('admin.promotions.sub')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setModal({})}>
            <PlusCircle className="h-4 w-4" /> {t('admin.promotions.add')}
          </button>
        }
      />
      {promos.isError ? (
        <ErrorState error={promos.error} onRetry={promos.refetch} />
      ) : promos.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-56 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={Megaphone} title={t('admin.promotions.empty')} />
      ) : (
        ['hero', 'seasonal'].map((placement) => (
          <section key={placement} className="mb-8">
            <h2 className="label mb-3">{t(`admin.promotions.${placement}`)}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list
                .filter((p) => p.placement === placement)
                .map((p) => (
                  <div key={p.id} className={`card overflow-hidden ${p.is_active ? '' : 'opacity-60'}`}>
                    <div className="relative aspect-[16/8] bg-ink-700">
                      {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover opacity-80" />}
                      <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink-900/80 to-transparent p-4 text-white">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gold-200">{pick(p, 'eyebrow')}</p>
                        <p className="line-clamp-2 font-display text-lg leading-tight">{pick(p, 'title')}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0 text-xs text-ink-400">
                        <p className="truncate" dir="ltr">{p.link_url}</p>
                        {(p.starts_at || p.ends_at) && (
                          <p>
                            {p.starts_at ? formatDate(p.starts_at) : '…'} → {p.ends_at ? formatDate(p.ends_at) : '…'}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Toggle
                          checked={p.is_active}
                          onChange={async (v) => {
                            try {
                              await savePromotion({ id: p.id, is_active: v });
                              refresh();
                            } catch (e) {
                              toast(e.message, 'error');
                            }
                          }}
                        />
                        <button type="button" onClick={() => setModal(p)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-cream-200" aria-label={t('admin.common.edit')}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setConfirm(p)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.delete')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        ))
      )}
      <PromotionForm open={!!modal} promo={modal?.id ? modal : null} onClose={() => setModal(null)} onSaved={refresh} />
      <ConfirmDialog open={!!confirm} title={t('admin.common.confirmDelete', { name: confirm ? pick(confirm, 'title') : '' })} onConfirm={doDelete} onCancel={() => setConfirm(null)} busy={busy} />
    </>
  );
}
