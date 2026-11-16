import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { slugify } from '../../lib/utils';
import { saveCategory } from '../api';
import { GENDERS, topLevelCategories } from '../../lib/categories';
import { Field, ImageField, Modal, Toggle } from './ui';
import { useToast } from '../../components/ui/Toast';
import { CATEGORY_ICONS } from '../../components/ui/CategoryIcon';
import { cn } from '../../lib/utils';

const EMPTY = {
  name_en: '',
  name_ar: '',
  slug: '',
  description_en: '',
  description_ar: '',
  icon: 'tag',
  image_url: '',
  parent_id: '',
  gender: '',
  is_active: true,
  is_featured: true,
  sort_order: 0,
};

export default function CategoryForm({ open, category, categories = [], onClose, onSaved }) {
  const { t, pick } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY, ...(category || {}), parent_id: category?.parent_id || '', gender: category?.gender || '' });
      setErrors({});
    }
  }, [open, category]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v && v.target ? v.target.value : v }));

  const submit = async (e) => {
    e?.preventDefault();
    const errs = {};
    if (!form.name_en.trim()) errs.name_en = true;
    if (form.slug && slugify(form.slug) !== form.slug) errs.slug = 'a-z, 0-9 and dashes only';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const saved = await saveCategory({
        ...(category?.id ? { id: category.id } : {}),
        name_en: form.name_en.trim(),
        name_ar: form.name_ar?.trim() || null,
        slug: form.slug?.trim() || slugify(form.name_en) || null,
        description_en: form.description_en?.trim() || null,
        description_ar: form.description_ar?.trim() || null,
        icon: form.icon || null,
        image_url: form.image_url || null,
        parent_id: form.parent_id || null,
        gender: (form.parent_id && form.gender) || null,
        is_active: form.is_active,
        is_featured: form.is_featured,
        sort_order: Number(form.sort_order) || 0,
      });
      toast(category?.id ? t('admin.categories.updated') : t('admin.categories.created'));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast(/parent_gender/.test(err.message || '') ? t('admin.categories.genderTaken') : err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category?.id ? t('admin.categories.edit') : t('admin.categories.add')}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t('admin.common.cancel')}
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? t('admin.common.saving') : t('admin.common.save')}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t('admin.common.nameEn')} required error={errors.name_en}>
          <input className={`input ${errors.name_en ? 'input-error' : ''}`} value={form.name_en} onChange={set('name_en')} dir="ltr" maxLength={120} />
        </Field>
        <Field label={t('admin.common.nameAr')}>
          <input className="input" value={form.name_ar || ''} onChange={set('name_ar')} dir="rtl" maxLength={120} />
        </Field>
        <Field label={t('admin.common.slug')} hint={t('admin.common.slugHint')} error={errors.slug}>
          <input className="input" value={form.slug || ''} onChange={set('slug')} placeholder={slugify(form.name_en)} dir="ltr" />
        </Field>
        <Field label={t('admin.categories.parent')}>
          <select className="input" value={form.parent_id} onChange={set('parent_id')}>
            <option value="">{t('admin.common.none')}</option>
            {topLevelCategories(categories)
              .filter((c) => c.id !== category?.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {pick(c, 'name')}
                </option>
              ))}
          </select>
        </Field>
        {form.parent_id && (
          <Field label={t('admin.categories.gender')} hint={t('admin.categories.genderHint')}>
            <select className="input" value={form.gender || ''} onChange={set('gender')}>
              <option value="">{t('admin.common.none')}</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>{t(`categories.gender.${g}`)}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t('admin.common.descEn')}>
          <textarea className="input min-h-[80px]" value={form.description_en || ''} onChange={set('description_en')} dir="ltr" />
        </Field>
        <Field label={t('admin.common.descAr')}>
          <textarea className="input min-h-[80px]" value={form.description_ar || ''} onChange={set('description_ar')} dir="rtl" />
        </Field>
        <Field label={t('admin.categories.icon')} className="sm:col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(CATEGORY_ICONS).map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => set('icon')(key)}
                className={cn('grid h-10 w-10 place-items-center rounded-xl border transition', form.icon === key ? 'border-ink-700 bg-ink-700 text-white' : 'border-ink-100 text-ink-500 hover:border-ink-300')}
                aria-label={key}
                title={key}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </Field>
        <Field label={t('admin.categories.image')} className="sm:col-span-2">
          <ImageField value={form.image_url} onChange={set('image_url')} folder="categories" aspect="aspect-[4/5]" />
        </Field>
        <div className="flex flex-wrap items-center gap-6 sm:col-span-2">
          <Toggle checked={form.is_active} onChange={set('is_active')} label={t('admin.common.active')} />
          <Toggle checked={form.is_featured} onChange={set('is_featured')} label={t('admin.common.featured')} />
          <Field label={t('admin.common.sortOrder')} className="w-28">
            <input type="number" className="input" value={form.sort_order} onChange={set('sort_order')} />
          </Field>
        </div>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
