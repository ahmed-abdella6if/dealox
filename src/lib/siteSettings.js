// Site settings edited in Admin → Site settings (table public.site_settings).
// An empty value means "use the built-in default text" from the translations.
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

/** { [key]: { value_en, value_ar } } */
export async function fetchSiteSettings() {
  const { data, error } = await supabase.from('site_settings').select('key, value_en, value_ar');
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.key, r]));
}

export const useSiteSettings = () => useQuery({ queryKey: ['site-settings'], queryFn: fetchSiteSettings, staleTime: 60_000 });

/** The saved text for the current language, or null to use the default. */
export function settingText(settings, key, locale) {
  const row = settings?.[key];
  const v = locale === 'ar' ? row?.value_ar : row?.value_en;
  return v && v.trim() ? v.trim() : null;
}

/** Admin: save one setting (empty → back to the default text). */
export async function saveSiteSetting(key, { value_en, value_ar }) {
  const clean = (v) => (v && v.trim() ? v.trim() : null);
  const { error } = await supabase.from('site_settings').upsert({ key, value_en: clean(value_en), value_ar: clean(value_ar) });
  if (error) throw error;
}
