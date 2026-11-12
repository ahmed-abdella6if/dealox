import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en';
import ar from './ar';

const DICTS = { en, ar };
const STORAGE_KEY = 'dealox-locale';
const I18nContext = createContext(null);

function initialLocale() {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('lang');
    if (fromQuery === 'ar' || fromQuery === 'en') return fromQuery;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
    if (navigator.language?.toLowerCase().startsWith('ar')) return 'ar';
  } catch {
    /* ignore */
  }
  return 'en';
}

function lookup(dict, key) {
  return key.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), dict);
}

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(initialLocale);
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    document.documentElement.classList.toggle('font-arabic', locale === 'ar');
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      /* ignore */
    }
  }, [locale, dir]);

  const setLocale = useCallback((l) => setLocaleState(l === 'ar' ? 'ar' : 'en'), []);
  const toggleLocale = useCallback(() => setLocaleState((l) => (l === 'ar' ? 'en' : 'ar')), []);

  const t = useCallback(
    (key, vars) => {
      let s = lookup(DICTS[locale], key);
      if (s === undefined) s = lookup(en, key);
      if (typeof s !== 'string') return key;
      if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
      return s;
    },
    [locale],
  );

  /** Localised field: pick(brand, 'name') → name_ar in Arabic when present, else name_en. */
  const pick = useCallback(
    (obj, field) => {
      if (!obj) return '';
      if (locale === 'ar' && obj[`${field}_ar`]) return obj[`${field}_ar`];
      return obj[`${field}_en`] ?? obj[`${field}_ar`] ?? '';
    },
    [locale],
  );

  const intlLocale = locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';

  const formatPrice = useCallback(
    (amount, currency = 'EGP') => {
      if (amount === null || amount === undefined || amount === '') return '';
      const n = Number(amount);
      try {
        return new Intl.NumberFormat(intlLocale, {
          style: 'currency',
          currency: currency || 'EGP',
          maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
          minimumFractionDigits: 0,
        }).format(n);
      } catch {
        return `${n.toLocaleString(intlLocale)} ${currency || ''}`.trim();
      }
    },
    [intlLocale],
  );

  const formatNumber = useCallback((n) => Number(n || 0).toLocaleString(intlLocale), [intlLocale]);

  const formatDate = useCallback(
    (iso, opts = { dateStyle: 'medium' }) => {
      if (!iso) return '';
      try {
        return new Intl.DateTimeFormat(intlLocale, opts).format(new Date(iso));
      } catch {
        return new Date(iso).toLocaleDateString();
      }
    },
    [intlLocale],
  );

  const value = useMemo(
    () => ({ locale, dir, isRTL: dir === 'rtl', setLocale, toggleLocale, t, pick, formatPrice, formatNumber, formatDate }),
    [locale, dir, setLocale, toggleLocale, t, pick, formatPrice, formatNumber, formatDate],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
