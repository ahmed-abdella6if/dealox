import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import en from '../../i18n/en';
import ar from '../../i18n/ar';
import { Field, PageHeader } from '../components/ui';
import { ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';
import { fetchSiteSettings, saveSiteSetting } from '../../lib/siteSettings';

const MAX = 120;
const DEFAULTS = { en: en.home.heroLine, ar: ar.home.heroLine };

export default function SiteSettingsPage() {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ['site-settings'], queryFn: fetchSiteSettings });
  const [form, setForm] = useState({ value_en: '', value_ar: '' });
  const [busy, setBusy] = useState(false);

  const saved = settings.data?.hero_line;
  useEffect(() => {
    if (settings.data) setForm({ value_en: saved?.value_en || '', value_ar: saved?.value_ar || '' });
  }, [settings.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = form.value_en !== (saved?.value_en || '') || form.value_ar !== (saved?.value_ar || '');

  const save = async (values) => {
    setBusy(true);
    try {
      await saveSiteSetting('hero_line', values);
      await qc.invalidateQueries({ queryKey: ['site-settings'] });
      toast(t('admin.settings.saved'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (settings.isError) return <ErrorState error={settings.error} onRetry={settings.refetch} />;

  const preview = (lang) => (lang === 'ar' ? form.value_ar.trim() || DEFAULTS.ar : form.value_en.trim() || DEFAULTS.en);

  return (
    <>
      <PageHeader title={t('admin.settings.title')} subtitle={t('admin.settings.sub')} />
      <section className="card max-w-3xl space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold text-ink-800">{t('admin.settings.heroLine')}</h2>
          <p className="mt-1 text-sm text-ink-500">{t('admin.settings.heroLineHint')}</p>
        </div>

        <Field label={t('admin.settings.english')} hint={t('admin.settings.defaultIs', { text: DEFAULTS.en })} htmlFor="hl-en">
          <input
            id="hl-en"
            className="input"
            dir="ltr"
            maxLength={MAX}
            placeholder={DEFAULTS.en}
            value={form.value_en}
            onChange={(e) => setForm((f) => ({ ...f, value_en: e.target.value }))}
            disabled={settings.isLoading}
          />
        </Field>
        <Field label={t('admin.settings.arabic')} hint={t('admin.settings.defaultIs', { text: DEFAULTS.ar })} htmlFor="hl-ar">
          <input
            id="hl-ar"
            className="input"
            dir="rtl"
            maxLength={MAX}
            placeholder={DEFAULTS.ar}
            value={form.value_ar}
            onChange={(e) => setForm((f) => ({ ...f, value_ar: e.target.value }))}
            disabled={settings.isLoading}
          />
        </Field>

        <div className="space-y-2 rounded-2xl bg-cream-100 p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-ink-400">{t('admin.settings.preview')}</p>
          <p className="font-display text-xl font-semibold text-ink-700" dir="ltr">{preview('en')}</p>
          <p className="font-display text-xl font-semibold text-ink-700" dir="rtl">{preview('ar')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={() => save(form)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {t('admin.common.save')}
          </button>
          <button
            type="button"
            className="btn-outline"
            disabled={busy || (!saved?.value_en && !saved?.value_ar)}
            onClick={() => {
              setForm({ value_en: '', value_ar: '' });
              save({ value_en: '', value_ar: '' });
            }}
          >
            <RotateCcw className="h-4 w-4" /> {t('admin.settings.useDefault')}
          </button>
          <a href="/" target="_blank" rel="noopener" className="ms-auto text-sm font-medium text-gold-700 hover:underline">
            {t('admin.settings.viewHome')}
          </a>
        </div>
      </section>
    </>
  );
}
