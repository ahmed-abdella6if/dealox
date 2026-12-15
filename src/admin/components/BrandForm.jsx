import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { hostOf, isValidUrl, slugify } from '../../lib/utils';
import { applyAffiliateCode, normalizeAffiliateCode } from '../../lib/affiliate';
import { saveBrand } from '../api';
import { Field, ImageField, Modal, TagInput, Toggle } from './ui';
import { useToast } from '../../components/ui/Toast';

const EMPTY = {
  name_en: '',
  name_ar: '',
  slug: '',
  description_en: '',
  description_ar: '',
  logo_url: '',
  cover_image_url: '',
  website_url: '',
  domains: [],
  affiliate_code: '',
  is_active: true,
  is_featured: false,
  sort_order: 0,
};

/** Create / edit a brand. Used on the Brands page and inline from Add Product. */
export default function BrandForm({ open, brand, initial, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY, ...(initial || {}), ...(brand || {}) });
      setErrors({});
    }
  }, [open, brand, initial]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v && v.target ? v.target.value : v }));

  const domainList = () => [...new Set([...(form.domains || []), ...(form.website_url ? [hostOf(form.website_url)] : [])].map((d) => String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\d?\./, '').replace(/\/.*$/, '')).filter(Boolean))];
  const affiliateCode = normalizeAffiliateCode(form.affiliate_code, domainList());

  const submit = async (e) => {
    e?.preventDefault();
    const errs = {};
    if (!form.name_en.trim()) errs.name_en = true;
    if (form.website_url && !isValidUrl(form.website_url)) errs.website_url = t('admin.common.invalidUrl');
    if (form.slug && slugify(form.slug) !== form.slug) errs.slug = 'a-z, 0-9 and dashes only';
    if (affiliateCode === null) errs.affiliate_code = t('admin.brands.affiliateInvalid');
    else if (affiliateCode && !domainList().length) errs.affiliate_code = t('admin.brands.affiliateNeedsDomain');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      const saved = await saveBrand({
        ...(brand?.id ? { id: brand.id } : {}),
        name_en: form.name_en.trim(),
        name_ar: form.name_ar.trim() || null,
        slug: form.slug.trim() || slugify(form.name_en) || null,
        description_en: form.description_en?.trim() || null,
        description_ar: form.description_ar?.trim() || null,
        logo_url: form.logo_url || null,
        cover_image_url: form.cover_image_url || null,
        website_url: form.website_url.trim() || null,
        domains: domainList(),
        affiliate_code: affiliateCode || null,
        is_active: form.is_active,
        is_featured: form.is_featured,
        sort_order: Number(form.sort_order) || 0,
      });
      toast(brand?.id ? t('admin.brands.updated') : t('admin.brands.created'));
      onSaved?.(saved);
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
      title={brand?.id ? t('admin.brands.edit') : t('admin.brands.add')}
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
        <Field label={t('admin.brands.website')} error={errors.website_url}>
          <input className={`input ${errors.website_url ? 'input-error' : ''}`} value={form.website_url || ''} onChange={set('website_url')} placeholder="https://www.brand.com" dir="ltr" />
        </Field>
        <Field label={t('admin.common.slug')} hint={t('admin.common.slugHint')} error={errors.slug}>
          <input className="input" value={form.slug || ''} onChange={set('slug')} placeholder={slugify(form.name_en)} dir="ltr" />
        </Field>
        <Field label={t('admin.brands.domains')} hint={t('admin.brands.domainsHint')} className="sm:col-span-2">
          <TagInput value={form.domains || []} onChange={set('domains')} placeholder="brand.com" />
        </Field>
        <Field label={t('admin.brands.affiliateCode')} hint={t('admin.brands.affiliateHint')} error={errors.affiliate_code} className="sm:col-span-2">
          <input className={`input ${errors.affiliate_code ? 'input-error' : ''}`} value={form.affiliate_code || ''} onChange={set('affiliate_code')} placeholder="tag=dealoxeg-21" dir="ltr" maxLength={500} autoComplete="off" spellCheck={false} />
          {affiliateCode && domainList().length > 0 && (
            <p className="mt-1.5 break-all text-xs text-ink-500">
              {t('admin.brands.affiliateExample')} <span dir="ltr" className="font-medium text-ink-700">{applyAffiliateCode(`https://${domainList()[0]}/product`, affiliateCode)}</span>
            </p>
          )}
        </Field>
        <Field label={t('admin.common.descEn')}>
          <textarea className="input min-h-[90px]" value={form.description_en || ''} onChange={set('description_en')} dir="ltr" />
        </Field>
        <Field label={t('admin.common.descAr')}>
          <textarea className="input min-h-[90px]" value={form.description_ar || ''} onChange={set('description_ar')} dir="rtl" />
        </Field>
        <Field label={t('admin.brands.logo')}>
          <ImageField value={form.logo_url} onChange={set('logo_url')} folder="brands" contain />
        </Field>
        <Field label={t('admin.brands.cover')}>
          <ImageField value={form.cover_image_url} onChange={set('cover_image_url')} folder="brands" aspect="aspect-video" />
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
