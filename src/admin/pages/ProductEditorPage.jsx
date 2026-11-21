import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ExternalLink, PackageCheck, ShoppingBag, CheckCircle2, Download, Eye, Info, Languages, Link2, Loader2, PencilLine, Plus, RotateCw, Save, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { calcDiscount, cn, fromLocalInput, hostOf, isValidUrl, slugify, toLocalInput } from '../../lib/utils';
import { getProduct, importProductFromUrl, listBrandsAdmin, listCategoriesAdmin, parseCapturedPage, removeStoragePaths, saveProduct, translateProduct } from '../api';
import BrowserCapture, { readCaptureFromHash } from '../components/BrowserCapture';
import { Field, ImageField, PageHeader, TagInput, Toggle } from '../components/ui';
import ImageManager from '../components/ImageManager';
import BrandForm from '../components/BrandForm';
import CategoryForm from '../components/CategoryForm';
import { useToast } from '../../components/ui/Toast';
import { categoryTree, genderChildren } from '../../lib/categories';
import { ErrorState } from '../../components/ui/States';

const CURRENCIES = ['EGP', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'MAD', 'TRY'];

const COLOR_HEX = {
  black: '#111111', white: '#ffffff', ecru: '#efe7d6', beige: '#d9c6a5', cream: '#f3ead8', grey: '#8a8f98', gray: '#8a8f98',
  navy: '#1b2a55', blue: '#2f5fa7', 'light blue': '#a9c6e8', green: '#3f7d4e', khaki: '#8c8459', olive: '#6b6b3a', red: '#c62828',
  burgundy: '#6d1f2b', pink: '#e9a3b6', purple: '#6c3f8f', yellow: '#f2c94c', orange: '#e67e22', brown: '#6b4a2f', camel: '#b58a5a',
  tan: '#b8976a', gold: '#c9a227', silver: '#c0c4c8', sand: '#d8c3a0', mint: '#9bd8c3', stone: '#b5aea2', taupe: '#8b7d6b',
};
const guessHex = (name = '') => {
  const n = name.toLowerCase();
  const key = Object.keys(COLOR_HEX).sort((a, b) => b.length - a.length).find((k) => n.includes(k));
  return key ? COLOR_HEX[key] : '';
};

const EMPTY = {
  name_en: '',
  name_ar: '',
  description_en: '',
  description_ar: '',
  brand_id: '',
  category_id: '',
  currency: 'EGP',
  current_price: '',
  compare_price: '',
  sizes: [],
  colors: [],
  images: [],
  product_source_url: '',
  product_destination_url: '',
  affiliate_url: '',
  sku: '',
  slug: '',
  status: 'active',
  is_featured: false,
  is_available: true,
  is_own_product: false,
  stock_quantity: '',
  deal_starts_at: '',
  deal_expires_at: '',
  source_type: 'manual',
};

function fromProduct(p) {
  return {
    ...EMPTY,
    ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] ?? EMPTY[k]])),
    // discounted → current = discounted, original = original; otherwise one price = current
    current_price: p.discounted_price !== null && p.discounted_price !== undefined ? p.discounted_price : (p.original_price ?? ''),
    compare_price: p.discounted_price !== null && p.discounted_price !== undefined ? (p.original_price ?? '') : '',
    images: (p.images || []).map((i) => ({ url: i.url, storage_path: i.storage_path })),
    sizes: (p.sizes || []).map((s) => s.label),
    colors: (p.colors || []).map((c) => ({ name_en: c.name_en, name_ar: c.name_ar || '', hex: c.hex || '', image_url: c.image_url || '' })),
    deal_starts_at: toLocalInput(p.deal_starts_at),
    deal_expires_at: toLocalInput(p.deal_expires_at),
    brand_id: p.brand_id || '',
    stock_quantity: p.stock_quantity ?? '',
    category_id: p.category_id || '',
  };
}

function Section({ title, icon: Icon, children, aside }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-ink-800">
          {Icon && <Icon className="h-4 w-4 text-gold-600" />}
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default function ProductEditorPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t, pick, formatPrice } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [mode, setMode] = useState(isEdit ? 'form' : 'import');
  // 'affiliate' | 'own' — chosen first when adding a product
  const [productType, setProductType] = useState(null);
  const [showForm, setShowForm] = useState(isEdit);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const originalPaths = useRef([]);

  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  // Data handed over by the bookmark button waits here until the admin confirms it.
  const [pendingCapture, setPendingCapture] = useState(null);

  const [brandModal, setBrandModal] = useState(null); // { initial }
  const [categoryModal, setCategoryModal] = useState(false);

  const brands = useQuery({ queryKey: ['admin-brands'], queryFn: listBrandsAdmin });
  const categories = useQuery({ queryKey: ['admin-categories'], queryFn: listCategoriesAdmin });
  // Category = main category, optionally narrowed to its Men / Women / Kids subcategory.
  const allCats = categories.data ?? [];
  const selectedCat = allCats.find((c) => c.id === form.category_id);
  const catMainId = selectedCat?.gender ? selectedCat.parent_id : form.category_id;
  const catGenders = catMainId ? genderChildren(allCats, catMainId) : [];
  const product = useQuery({ queryKey: ['admin-product', id], queryFn: () => getProduct(id), enabled: isEdit });

  useEffect(() => {
    if (product.data) {
      setForm(fromProduct(product.data));
      originalPaths.current = (product.data.images || []).map((i) => i.storage_path).filter(Boolean);
      setDirty(false);
    }
  }, [product.data]);

  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...(typeof patch === 'function' ? patch(f) : patch) }));
    setDirty(true);
  };
  const set = (k) => (e) => update({ [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const setImages = (updater) => update((f) => ({ images: typeof updater === 'function' ? updater(f.images) : updater }));

  const discount = calcDiscount(form.compare_price, form.current_price);
  const isOwn = isEdit ? !!form.is_own_product : productType === 'own';

  const chooseType = (type) => {
    setProductType(type);
    if (type === 'own') {
      // Our own products default to the Dealox house brand.
      const house = (brands.data ?? []).find((b) => b.slug === 'dealox');
      update((f) => ({ is_own_product: true, currency: 'EGP', source_type: 'manual', product_source_url: '', product_destination_url: '', affiliate_url: '', brand_id: f.brand_id || house?.id || '' }));
      setMode('form');
      setShowForm(true);
    } else {
      update({ is_own_product: false, stock_quantity: '' });
      setMode('import');
      setShowForm(false);
    }
  };
  const brandOptions = brands.data ?? [];

  // ---------------------------------------------------------------- translation
  const [priceInfo, setPriceInfo] = useState(null);
  const [tr, setTr] = useState({ status: 'idle' });
  // Last machine-written values: only these (or empty fields) may be replaced automatically.
  const autoRef = useRef({ name_ar: '', description_ar: '', colors_ar: [], name_en: '', description_en: '', colors_en: [] });

  const replaceable = (current, lastAuto, force) => force || !current || current === lastAuto;

  const runTranslate = async ({ fields, brand, sku, auto = false, force = false }) => {
    if (!fields.name && !fields.description && !fields.colors?.length) {
      if (!auto) setTr({ status: 'error', message: t('admin.translate.needText'), retryable: false });
      return;
    }
    setTr({ status: 'loading' });
    const res = await translateProduct({ fields, brand, sku, force });
    if (!res?.ok) {
      setTr({ status: 'error', message: res?.message || t('admin.translate.failed'), code: res?.code, retryable: res?.retryable !== false, lastArgs: { fields, brand, sku } });
      return;
    }
    const tx = res.translation;
    const a = autoRef.current;
    if (res.target_language === 'ar') {
      update((f) => ({
        name_ar: replaceable(f.name_ar, a.name_ar, force) && tx.name ? tx.name : f.name_ar,
        description_ar: replaceable(f.description_ar, a.description_ar, force) && tx.description ? tx.description : f.description_ar,
        colors: f.colors.map((c, i) => (tx.colors[i] && replaceable(c.name_ar, a.colors_ar[i], force) ? { ...c, name_ar: tx.colors[i] } : c)),
      }));
      autoRef.current = { ...a, name_ar: tx.name, description_ar: tx.description, colors_ar: tx.colors };
    } else {
      // Source was Arabic: keep it as the Arabic version, put the English translation in the English fields.
      update((f) => ({
        name_ar: f.name_ar || fields.name,
        description_ar: f.description_ar || fields.description,
        name_en: f.name_en === fields.name || replaceable(f.name_en, a.name_en, force) ? tx.name || f.name_en : f.name_en,
        description_en: f.description_en === fields.description || replaceable(f.description_en, a.description_en, force) ? tx.description || f.description_en : f.description_en,
        colors: f.colors.map((c, i) => (tx.colors[i] ? { ...c, name_ar: c.name_ar || fields.colors[i] || '', name_en: c.name_en === fields.colors[i] ? tx.colors[i] : c.name_en } : c)),
      }));
      autoRef.current = { ...a, name_en: tx.name, description_en: tx.description, colors_en: tx.colors };
    }
    setTr({ status: 'ok', cached: res.cached, provider: res.provider, target: res.target_language, source: res.source_language, warnings: res.warnings || [] });
  };

  /** Manual "Translate" button: uses the current form text. */
  const translateFromForm = (again = false) => {
    const a = autoRef.current;
    const hasManualArabic =
      (form.name_ar && form.name_ar !== a.name_ar) ||
      (form.description_ar && form.description_ar !== a.description_ar) ||
      form.colors.some((c, i) => c.name_ar && c.name_ar !== a.colors_ar[i]);
    let force = false;
    if (again || hasManualArabic) {
      if (hasManualArabic && !window.confirm(t('admin.translate.confirmReplace'))) return;
      force = true;
    }
    runTranslate({
      fields: { name: form.name_en.trim(), description: form.description_en.trim(), colors: form.colors.map((c) => c.name_en.trim()).filter(Boolean) },
      brand: brandOptions.find((b) => b.id === form.brand_id)?.name_en || '',
      sku: form.sku,
      force,
    });
  };

  // ---------------------------------------------------------------- import
  /** Fill the form from a successful import / capture (every field stays editable). */
  const applyResult = (res) => {
    setImportResult(res);
    if (!res?.ok) return;
    const p = res.product;
    update((f) => ({
      name_en: p.name || f.name_en,
      description_en: p.description || f.description_en,
      images: p.images?.length ? p.images.map((u) => ({ url: u })) : f.images,
      currency: p.currency && /^[A-Z]{3}$/.test(p.currency) ? p.currency : f.currency,
      // Only an explicitly marked original price is used; a single price stays the current price.
      current_price: p.current_price ?? f.current_price,
      compare_price: p.current_price ? (p.original_price ?? '') : f.compare_price,
      sizes: p.sizes?.length ? p.sizes : f.sizes,
      colors: p.colors?.length ? p.colors.map((c) => ({ name_en: c.name, name_ar: '', hex: c.hex || guessHex(c.name) })) : f.colors,
      sku: p.sku || f.sku,
      brand_id: res.brand_match?.id || f.brand_id,
      product_source_url: p.source_url,
      product_destination_url: p.canonical_url || p.final_url || p.source_url,
      is_available: p.availability !== 'out_of_stock',
      source_type: 'url_import',
    }));
    setPriceInfo(p.current_price ? { evidence: p.price_evidence, confidence: p.price_confidence, single: !p.original_price } : null);
    setShowForm(true);
    // Translate the freshly imported text (uses the import result, not the async form state).
    runTranslate({
      fields: { name: p.name || '', description: p.description || '', colors: (p.colors || []).map((c) => c.name) },
      brand: res.brand_match?.name_en || res.detected_brand_name || '',
      sku: p.sku || '',
      auto: true,
    });
  };

  const runImport = async (e) => {
    e?.preventDefault();
    const url = importUrl.trim();
    if (!isValidUrl(url)) {
      setImportResult({ ok: false, code: 'invalid_url', message: t('admin.common.invalidUrl') });
      return;
    }
    setImporting(true);
    setImportResult(null);
    const res = await importProductFromUrl(url);
    setImporting(false);
    applyResult(res);
  };

  /** Browser capture / pasted source → same server-side extractors. */
  const runParse = async (url, html, images) => {
    setImporting(true);
    const res = await parseCapturedPage(url, html, images);
    setImporting(false);
    applyResult(res);
  };

  // Capture hand-off from the "dealox Import" bookmark button (URL hash).
  useEffect(() => {
    if (isEdit) return;
    const captured = readCaptureFromHash();
    if (!captured) return;
    // Never process automatically: any website could open this page with crafted data.
    setProductType('affiliate');
    setMode('import');
    setPendingCapture(captured);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptCapture = () => {
    const c = pendingCapture;
    setPendingCapture(null);
    setImportUrl(c.url);
    runParse(c.url, c.html, c.images);
  };

  const continueManually = () => {
    const url = importUrl.trim();
    const partial = importResult?.partial;
    update((f) => ({
      product_source_url: isValidUrl(url) ? url : f.product_source_url,
      product_destination_url: isValidUrl(url) ? url : f.product_destination_url,
      name_en: partial?.name || f.name_en,
      images: partial?.images?.length ? partial.images.map((u) => ({ url: u })) : f.images,
      description_en: partial?.description || f.description_en,
      current_price: partial?.current_price ?? f.current_price,
      compare_price: partial?.current_price ? (partial?.original_price ?? '') : f.compare_price,
      brand_id: importResult?.brand_match?.id || f.brand_id,
      source_type: isValidUrl(url) ? 'url_import' : 'manual',
    }));
    setShowForm(true);
    setMode('form');
  };

  // ---------------------------------------------------------------- save
  const validate = () => {
    const e = {};
    if (!form.name_en.trim()) e.name_en = true;
    const cp = Number(form.current_price);
    if (form.current_price === '' || form.current_price === null || !(cp > 0)) e.current_price = t('admin.editor.priceError');
    if (form.compare_price !== '' && form.compare_price !== null) {
      const op = Number(form.compare_price);
      if (Number.isNaN(op) || op <= 0) e.compare_price = t('admin.editor.priceError');
      else if (cp > 0 && op <= cp) e.compare_price = t('admin.editor.compareError');
    }
    ['product_source_url', 'product_destination_url', 'affiliate_url'].forEach((k) => {
      if (form[k] && !isValidUrl(form[k].trim())) e[k] = t('admin.common.invalidUrl');
    });
    if (form.status === 'active' && form.images.length === 0) e.images = t('admin.editor.needImage');
    if (isOwn) {
      const q = Number(form.stock_quantity);
      if (form.stock_quantity === '' || form.stock_quantity === null || !Number.isInteger(q) || q < 0 || q > 1000000) e.stock_quantity = t('admin.editor.stockError');
    }
    if (form.deal_starts_at && form.deal_expires_at && new Date(form.deal_expires_at) <= new Date(form.deal_starts_at)) e.deal_expires_at = '>';
    if (form.slug && slugify(form.slug) !== form.slug) e.slug = 'a-z, 0-9, -';
    form.colors.forEach((c, i) => {
      if (c.hex && !/^#[0-9a-f]{6}$/i.test(c.hex)) e[`color_${i}`] = '#RRGGBB';
    });
    return e;
  };

  const submit = async (e) => {
    e?.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast(t('admin.editor.validation'), 'error');
      document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSaving(true);
    try {
      const hasCompare = form.compare_price !== '' && form.compare_price !== null && Number(form.compare_price) > Number(form.current_price);
      const payload = {
        id: isEdit ? id : null,
        name_en: form.name_en.trim(),
        name_ar: form.name_ar.trim(),
        description_en: form.description_en.trim(),
        description_ar: form.description_ar.trim(),
        brand_id: form.brand_id || '',
        category_id: form.category_id || '',
        currency: isOwn ? 'EGP' : form.currency,
        // map to the existing columns: discounted → (original, discounted); single price → (price, none)
        original_price: hasCompare ? Number(form.compare_price) : Number(form.current_price),
        discounted_price: hasCompare ? Number(form.current_price) : '',
        sku: form.sku,
        slug: form.slug.trim(),
        product_source_url: form.product_source_url.trim(),
        product_destination_url: form.product_destination_url.trim(),
        affiliate_url: form.affiliate_url.trim(),
        status: form.status,
        is_featured: form.is_featured,
        is_available: form.is_available,
        is_own_product: isOwn,
        stock_quantity: isOwn ? Number(form.stock_quantity) : '',
        deal_starts_at: fromLocalInput(form.deal_starts_at) || '',
        deal_expires_at: fromLocalInput(form.deal_expires_at) || '',
        source_type: form.source_type,
        images: form.images.map((i) => ({ url: i.url, storage_path: i.storage_path || '' })),
        sizes: form.sizes,
        colors: form.colors.filter((c) => c.name_en.trim()),
      };
      const saved = await saveProduct(payload);
      // Clean up storage files removed from this product
      const keep = new Set(form.images.map((i) => i.storage_path).filter(Boolean));
      // …but never a file a color still uses as its photo.
      const colorUrls = form.colors.map((c) => c.image_url).filter(Boolean);
      const removed = originalPaths.current.filter((p) => !keep.has(p) && !colorUrls.some((u) => u.includes(p)));
      if (removed.length) removeStoragePaths(removed).catch(() => {});
      originalPaths.current = [...keep];

      setDirty(false);
      toast(isEdit ? t('admin.editor.updated') : t('admin.editor.created'));
      ['admin-products', 'admin-product', 'deals', 'deal-listing', 'catalog-counts', 'product', 'admin-stats'].forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
      if (!isEdit) navigate(`/admin/products/${saved.id}/edit`, { replace: true });
      else product.refetch();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && product.isLoading) {
    return <div className="skeleton h-[60vh] rounded-3xl" />;
  }
  if (isEdit && product.isError) return <ErrorState error={product.error} onRetry={product.refetch} />;
  if (isEdit && !product.data) return <ErrorState error={{ message: t('admin.editor.notFound') }} />;

  const detectedName = !importResult?.brand_match && importResult?.detected_brand_name;
  const brandHostUrl = importResult?.product?.final_url || importUrl.trim();
  const brandInitial = isValidUrl(brandHostUrl)
    ? { name_en: detectedName || '', website_url: new URL(brandHostUrl).origin, domains: [hostOf(brandHostUrl)] }
    : { name_en: detectedName || '' };
  const hasLink = form.product_destination_url || form.product_source_url || form.affiliate_url;

  return (
    <>
      <div className="mb-4">
        <Link to="/admin/products" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
          <ArrowLeft className="flip-rtl h-4 w-4" /> {t('admin.nav.products')}
        </Link>
      </div>
      <PageHeader
        title={isEdit ? t('admin.editor.editTitle') : t('admin.editor.newTitle')}
        subtitle={isEdit ? pick(product.data, 'name') : null}
        actions={
          isEdit && (
            <a href={`/product/${product.data.slug}`} target="_blank" rel="noopener" className="btn-outline">
              <Eye className="h-4 w-4" /> {t('admin.common.preview')}
            </a>
          )
        }
      />

      {!isEdit && !productType && (
        <div className="mb-6">
          <h2 className="font-semibold text-ink-800">{t('admin.editor.typeTitle')}</h2>
          <p className="mb-4 text-sm text-ink-400">{t('admin.editor.typeSub')}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              ['affiliate', ExternalLink, t('admin.editor.typeAffiliate'), t('admin.editor.typeAffiliateDesc')],
              ['own', ShoppingBag, t('admin.editor.typeOwn'), t('admin.editor.typeOwnDesc')],
            ].map(([type, Icon, title, desc]) => (
              <button
                key={type}
                type="button"
                onClick={() => chooseType(type)}
                className="card group flex items-start gap-4 p-5 text-start transition hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-lift"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-cream-200 text-gold-600 transition group-hover:bg-ink-700 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold text-ink-800">{title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-ink-500">{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {(isEdit || productType) && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold', isOwn ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-ink-50 text-ink-600 ring-1 ring-ink-100')}>
            {isOwn ? <PackageCheck className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
            {isOwn ? t('admin.editor.typeBadgeOwn') : t('admin.editor.typeBadgeAffiliate')}
          </span>
          {!isEdit && (
            <button type="button" className="text-xs font-semibold text-ink-500 underline-offset-2 hover:text-ink-800 hover:underline" onClick={() => setProductType(null)}>
              {t('admin.editor.changeType')}
            </button>
          )}
        </div>
      )}

      {!isEdit && productType === 'affiliate' && (
        <div className="mb-6">
          <div className="mb-4 inline-flex rounded-full bg-white p-1 shadow-card ring-1 ring-ink-100">
            {[
              ['import', Wand2, t('admin.editor.importTab')],
              ['form', PencilLine, t('admin.editor.manualTab')],
            ].map(([m, Icon, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  if (m === 'form') setShowForm(true);
                }}
                className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition', mode === m ? 'bg-ink-700 text-white' : 'text-ink-500 hover:text-ink-800')}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>

          {pendingCapture && (
            <div className="mb-4 rounded-2xl border border-gold-200 bg-gold-50 p-4 sm:p-5" role="alertdialog" aria-labelledby="capture-confirm-title">
              <p id="capture-confirm-title" className="font-semibold text-ink-800">
                {t('admin.capture.confirmTitle', { host: hostOf(pendingCapture.url) || '?' })}
              </p>
              <p className="mt-1 break-all text-xs text-ink-500" dir="ltr">{pendingCapture.url}</p>
              <p className="mt-2 text-sm text-ink-600">{t('admin.capture.confirmText')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-primary btn-sm" onClick={acceptCapture} disabled={!isValidUrl(pendingCapture.url)}>
                  {t('admin.capture.confirmUse')}
                </button>
                <button type="button" className="btn-outline btn-sm" onClick={() => setPendingCapture(null)}>
                  {t('admin.capture.confirmDiscard')}
                </button>
              </div>
            </div>
          )}

          {mode === 'import' && (
            <div className="card overflow-hidden">
              <div className="bg-gradient-to-br from-ink-700 to-ink-800 p-6 text-white sm:p-8">
                <h2 className="flex items-center gap-2 font-display text-2xl">
                  <Sparkles className="h-5 w-5 text-gold-300" /> {t('admin.editor.importTitle')}
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-white/70">{t('admin.editor.importSub')}</p>
                <form onSubmit={runImport} className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
                    <input
                      value={importUrl}
                      onChange={(e) => setImportUrl(e.target.value)}
                      placeholder={t('admin.editor.importPlaceholder')}
                      className="input py-3 ps-10"
                      dir="ltr"
                      inputMode="url"
                      aria-label={t('admin.editor.importTitle')}
                    />
                  </div>
                  <button type="submit" className="btn-gold btn-lg" disabled={importing || !importUrl.trim()}>
                    {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {importing ? t('admin.editor.importing') : t('admin.editor.importBtn')}
                  </button>
                </form>
              </div>
              {(importResult || importing) && (
                <div className="space-y-4 p-5 sm:p-6">
                  {importing && !importResult && (
                    <p className="flex items-center gap-2 text-sm text-ink-500">
                      <Loader2 className="h-4 w-4 animate-spin" /> {t('admin.editor.importing')}
                    </p>
                  )}
                  {importResult?.ok && (
                    <>
                      <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            {importResult.via === 'browser_capture'
                              ? t('admin.capture.ok', { host: hostOf(importResult.product.final_url) })
                              : t('admin.editor.importOk', { host: hostOf(importResult.product.final_url) })}
                          </p>
                          <p className="text-emerald-700/80">{t('admin.editor.sources', { list: importResult.sources.join(', ') })}</p>
                          {importResult.missing?.length > 0 && <p className="text-emerald-700/80">{t('admin.editor.importPartial', { fields: importResult.missing.join(', ') })}</p>}
                        </div>
                      </div>
                      {importResult.warnings?.map((w) => (
                        <div key={w} className="flex items-start gap-3 rounded-2xl bg-gold-50 p-3 text-sm text-gold-800">
                          <Info className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                        </div>
                      ))}
                    </>
                  )}

                  {importResult && !importResult.ok && (
                    <div className="flex items-start gap-3 rounded-2xl bg-deal-50 p-4 text-sm">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-deal-600" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-deal-700">
                          {importResult.code === 'blocked' ? t('admin.capture.blockedTitle', { host: hostOf(importUrl) }) : t('admin.editor.importFailed')}{' '}
                          <span className="font-mono text-xs font-normal opacity-70">({importResult.code})</span>
                        </p>
                        <p className="mt-1 text-ink-600">{importResult.message}</p>
                      </div>
                    </div>
                  )}

                  {/* Brand is preserved even when reading the page failed */}
                  {importResult && importResult.code !== 'invalid_url' && (importResult.brand_match || detectedName) && (
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-cream-100 px-4 py-3 text-sm text-ink-600">
                      {importResult.brand_match ? (
                        <span>✓ {t('admin.editor.brandDetected', { name: pick(importResult.brand_match, 'name') })}</span>
                      ) : (
                        <>
                          <span>{t('admin.editor.brandNotFound', { name: detectedName })}</span>
                          <button type="button" className="btn-outline btn-sm" onClick={() => setBrandModal({ initial: brandInitial })}>
                            <Plus className="h-3.5 w-3.5" /> {t('admin.editor.createDetected', { name: detectedName })}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Helpful fallbacks instead of a dead end */}
                  {importResult && !importResult.ok && importResult.code !== 'invalid_url' && (
                    <div>
                      <p className="mb-3 text-sm font-semibold text-ink-800">{t('admin.capture.optionsTitle')}</p>
                      {importResult.fallbacks?.some((f) => f === 'browser_capture' || f === 'paste_source') && (
                        <BrowserCapture
                          productUrl={importUrl.trim()}
                          onParse={runParse}
                          busy={importing}
                          defaultOpen={importResult.fallbacks.includes('browser_capture') ? 'browser' : 'paste'}
                        />
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-ink-200 p-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-ink-800">{t('admin.capture.manualTitle')}</p>
                          <p className="text-xs text-ink-500">{t('admin.capture.manualText')}</p>
                        </div>
                        <button type="button" className="btn-primary shrink-0" onClick={continueManually}>
                          <PencilLine className="h-4 w-4" /> {t('admin.editor.continueManual')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Section title={t('admin.editor.basics')} aside={form.source_type === 'url_import' && <span className="rounded-full bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-gold-700">{t('admin.editor.imported')}</span>}>
              <div
                className={cn(
                  'mb-5 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm',
                  tr.status === 'error' ? 'bg-deal-50 text-deal-700' : tr.status === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-cream-100 text-ink-600',
                )}
                role="status"
              >
                {tr.status === 'loading' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Languages className="h-4 w-4 shrink-0" />}
                <div className="min-w-0 flex-1">
                  {tr.status === 'idle' && <span>{t('admin.translate.idle')}</span>}
                  {tr.status === 'loading' && <span>{t('admin.translate.loading')}</span>}
                  {tr.status === 'ok' && (
                    <>
                      <span className="font-semibold">{tr.target === 'en' ? t('admin.translate.doneEn') : t('admin.translate.done')}</span>{' '}
                      <span className="text-xs opacity-80">
                        {t('admin.translate.via', { provider: tr.provider === 'deepl' ? 'DeepL' : 'Gemini' })}
                        {tr.cached ? ` · ${t('admin.translate.cached')}` : ''} · {t('admin.translate.review')}
                      </span>
                      {tr.warnings?.map((w) => (
                        <p key={w} className="mt-1 text-xs text-gold-800">{w}</p>
                      ))}
                    </>
                  )}
                  {tr.status === 'error' && (
                    <>
                      <span className="font-semibold">{t('admin.translate.failed')}</span> <span className="text-xs">{tr.message}</span>
                      <p className="text-xs text-ink-500">{t('admin.translate.keptOriginal')}</p>
                    </>
                  )}
                </div>
                {tr.status === 'error' && tr.retryable && tr.lastArgs ? (
                  <button type="button" className="btn-outline btn-sm" onClick={() => runTranslate(tr.lastArgs)}>
                    <RotateCw className="h-3.5 w-3.5" /> {t('admin.translate.retry')}
                  </button>
                ) : (
                  <button type="button" className="btn-outline btn-sm" disabled={tr.status === 'loading'} onClick={() => translateFromForm(tr.status === 'ok')}>
                    <Languages className="h-3.5 w-3.5" /> {tr.status === 'ok' ? t('admin.translate.again') : t('admin.translate.button')}
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('admin.editor.nameEn')} required error={errors.name_en}>
                  <input data-error={!!errors.name_en} className={cn('input', errors.name_en && 'input-error')} value={form.name_en} onChange={set('name_en')} dir="ltr" maxLength={250} />
                </Field>
                <Field label={t('admin.editor.nameAr')}>
                  <input className="input" value={form.name_ar} onChange={set('name_ar')} dir="rtl" maxLength={250} />
                </Field>
                <Field label={t('admin.common.descEn')}>
                  <textarea className="input min-h-[140px]" value={form.description_en} onChange={set('description_en')} dir="ltr" />
                </Field>
                <Field label={t('admin.common.descAr')}>
                  <textarea className="input min-h-[140px]" value={form.description_ar} onChange={set('description_ar')} dir="rtl" />
                </Field>
              </div>
            </Section>

            <Section title={t('admin.editor.media')}>
              <div data-error={!!errors.images}>
                <ImageManager images={form.images} onChange={setImages} error={errors.images} />
              </div>
            </Section>

            <Section title={t('admin.editor.pricing')}>
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t('admin.editor.currency')}>
                  <select className="input" value={isOwn ? 'EGP' : form.currency} onChange={set('currency')} disabled={isOwn} title={isOwn ? t('admin.editor.ownCurrencyHint') : undefined}>
                    {[...new Set([form.currency, ...CURRENCIES])].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('admin.editor.currentPrice')} required error={errors.current_price}>
                  <input data-error={!!errors.current_price} type="number" min="0" step="0.01" inputMode="decimal" className={cn('input', errors.current_price && 'input-error')} value={form.current_price} onChange={set('current_price')} dir="ltr" />
                </Field>
                <Field label={t('admin.editor.comparePrice')} error={errors.compare_price}>
                  <input data-error={!!errors.compare_price} type="number" min="0" step="0.01" inputMode="decimal" placeholder={t('admin.common.optional')} className={cn('input', errors.compare_price && 'input-error')} value={form.compare_price} onChange={set('compare_price')} dir="ltr" />
                </Field>
                <div>
                  <span className="label">{t('admin.editor.discountPreview')}</span>
                  <div className={cn('flex h-[42px] items-center justify-center rounded-xl text-lg font-bold', discount > 0 ? 'bg-deal-500 text-white' : 'bg-cream-200 text-ink-300')} dir="ltr">
                    {discount > 0 ? `-${discount}%` : '—'}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-ink-400">{t('admin.editor.comparePriceHint')}</p>
              {isOwn && (
                <div className="mt-4 grid gap-4 border-t border-ink-100 pt-4 sm:grid-cols-4">
                  <Field label={t('admin.editor.stock')} required error={errors.stock_quantity} className="sm:col-span-1">
                    <input data-error={!!errors.stock_quantity} type="number" min="0" step="1" inputMode="numeric" className={cn('input', errors.stock_quantity && 'input-error')} value={form.stock_quantity} onChange={set('stock_quantity')} dir="ltr" />
                  </Field>
                  <p className="self-end pb-2 text-xs text-ink-400 sm:col-span-3">{t('admin.editor.stockHint')}</p>
                </div>
              )}
              {discount > 0 && (
                <p className="mt-1 text-xs text-ink-400" dir="ltr">
                  (({formatPrice(form.compare_price, form.currency)} − {formatPrice(form.current_price, form.currency)}) ÷ {formatPrice(form.compare_price, form.currency)}) × 100 = {discount}%
                </p>
              )}
              {priceInfo?.evidence && (
                <p className={cn('mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs', priceInfo.single ? 'bg-gold-50 text-gold-800' : 'bg-cream-100 text-ink-600')}>
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t('admin.editor.priceFrom', { evidence: priceInfo.evidence, confidence: t(`admin.editor.confidence_${priceInfo.confidence || 'medium'}`) })}
                    {priceInfo.single && <> {t('admin.editor.priceSingle')}</>}
                  </span>
                </p>
              )}
            </Section>

            <Section title={t('admin.editor.variants')}>
              <div className="space-y-5">
                <Field label={t('admin.editor.sizes')} hint={t('admin.editor.sizesHint')}>
                  <TagInput value={form.sizes} onChange={set('sizes')} placeholder="S, M, L, 42…" />
                </Field>
                <div>
                  <span className="label">{t('admin.editor.colors')}</span>
                  <div className="space-y-2">
                    {form.colors.map((c, i) => (
                      <div key={i} className="rounded-2xl p-3 ring-1 ring-ink-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="color"
                          value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#cccccc'}
                          onChange={(e) => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, hex: e.target.value } : x)) }))}
                          className="h-10 w-10 cursor-pointer rounded-lg border border-ink-100 bg-white p-1"
                          aria-label="Colour"
                        />
                        <input className={cn('input w-28', errors[`color_${i}`] && 'input-error')} value={c.hex} placeholder="#000000" dir="ltr" onChange={(e) => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, hex: e.target.value } : x)) }))} />
                        <input className="input min-w-[8rem] flex-1" value={c.name_en} placeholder={t('admin.editor.colorNameEn')} dir="ltr" onChange={(e) => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, name_en: e.target.value } : x)) }))} />
                        <input className="input min-w-[8rem] flex-1" value={c.name_ar} placeholder={t('admin.editor.colorNameAr')} dir="rtl" onChange={(e) => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, name_ar: e.target.value } : x)) }))} />
                        <button type="button" onClick={() => update((f) => ({ colors: f.colors.filter((_, k) => k !== i) }))} className="grid h-10 w-10 place-items-center rounded-lg text-ink-400 hover:bg-deal-50 hover:text-deal-600" aria-label={t('admin.common.remove')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3">
                        <p className="mb-2 text-xs font-medium text-ink-500">{t('admin.editor.colorPhoto')}</p>
                        <ImageField
                          value={c.image_url || ''}
                          onChange={(url) => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, image_url: url || '' } : x)) }))}
                          folder="products"
                          aspect="aspect-[4/5]"
                        />
                        {form.images?.length > 0 && (
                          <div className="mt-2">
                            <p className="mb-1 text-[11px] text-ink-400">{t('admin.editor.colorPhotoPick')}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {form.images.map((img) => (
                                <button
                                  key={img.url}
                                  type="button"
                                  onClick={() => update((f) => ({ colors: f.colors.map((x, k) => (k === i ? { ...x, image_url: img.url } : x)) }))}
                                  className={cn('h-12 w-10 overflow-hidden rounded-lg ring-2 transition', c.image_url === img.url ? 'ring-ink-700' : 'ring-transparent opacity-70 hover:opacity-100')}
                                  aria-label={t('admin.editor.colorPhotoPick')}
                                >
                                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      </div>
                    ))}
                  </div>
                  <button type="button" className="btn-outline btn-sm mt-3" onClick={() => update((f) => ({ colors: [...f.colors, { name_en: '', name_ar: '', hex: '', image_url: '' }] }))}>
                    <Plus className="h-3.5 w-3.5" /> {t('admin.editor.addColor')}
                  </button>
                </div>
              </div>
            </Section>

            <Section title={isOwn ? t('admin.editor.identifiers') : t('admin.editor.links')}>
              <div className="space-y-4">
                {!isOwn && (<>
                <Field label={t('admin.editor.destinationUrl')} hint={t('admin.editor.destinationHint')} error={errors.product_destination_url}>
                  <input data-error={!!errors.product_destination_url} className={cn('input', errors.product_destination_url && 'input-error')} value={form.product_destination_url} onChange={set('product_destination_url')} placeholder="https://" dir="ltr" inputMode="url" />
                </Field>
                <Field label={t('admin.editor.sourceUrl')} hint={t('admin.editor.sourceHint')} error={errors.product_source_url}>
                  <input data-error={!!errors.product_source_url} className={cn('input', errors.product_source_url && 'input-error')} value={form.product_source_url} onChange={set('product_source_url')} placeholder="https://" dir="ltr" inputMode="url" />
                </Field>
                <Field label={t('admin.editor.affiliateUrl')} hint={t('admin.editor.affiliateHint')} error={errors.affiliate_url}>
                  <input data-error={!!errors.affiliate_url} className={cn('input', errors.affiliate_url && 'input-error')} value={form.affiliate_url} onChange={set('affiliate_url')} placeholder="https://" dir="ltr" inputMode="url" />
                </Field>
                </>)}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('admin.editor.sku')}>
                    <input className="input" value={form.sku} onChange={set('sku')} dir="ltr" maxLength={120} />
                  </Field>
                  <Field label={t('admin.common.slug')} hint={t('admin.common.slugHint')} error={errors.slug}>
                    <input className={cn('input', errors.slug && 'input-error')} value={form.slug} onChange={set('slug')} placeholder={slugify(form.name_en)} dir="ltr" />
                  </Field>
                </div>
                {!isOwn && !hasLink && (
                  <p className="flex items-center gap-2 rounded-xl bg-gold-50 px-3 py-2.5 text-xs text-gold-800">
                    <Info className="h-4 w-4 shrink-0" /> {t('admin.editor.linkWarning')}
                  </p>
                )}
              </div>
            </Section>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <div className="xl:sticky xl:top-24 xl:space-y-6">
              <Section title={t('admin.editor.publish')}>
                <div className="space-y-4">
                  <Field label={t('admin.editor.status')}>
                    <select className="input" value={form.status} onChange={set('status')}>
                      {['active', 'inactive', 'draft', 'expired'].map((s) => (
                        <option key={s} value={s}>
                          {t(`admin.common.${s}`)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="space-y-3">
                    <Toggle checked={form.is_featured} onChange={set('is_featured')} label={t('admin.editor.featured')} />
                    <Toggle checked={form.is_available} onChange={set('is_available')} label={t('admin.editor.available')} />
                  </div>
                  <Field label={t('admin.editor.startsAt')}>
                    <input type="datetime-local" className="input" value={form.deal_starts_at} onChange={set('deal_starts_at')} />
                  </Field>
                  <Field label={t('admin.editor.expiresAt')} hint={t('admin.editor.expiresHint')} error={errors.deal_expires_at ? t('admin.editor.expiresAt') + ' > ' + t('admin.editor.startsAt') : null}>
                    <div className="flex gap-2">
                      <input type="datetime-local" className={cn('input', errors.deal_expires_at && 'input-error')} value={form.deal_expires_at} onChange={set('deal_expires_at')} />
                      {form.deal_expires_at && (
                        <button type="button" className="btn-ghost btn-sm" onClick={() => update({ deal_expires_at: '' })} aria-label={t('admin.common.remove')}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </Field>
                </div>
              </Section>

              <Section title={t('admin.editor.organization')}>
                <div className="space-y-4">
                  <Field label={t('admin.editor.brand')}>
                    <div className="flex gap-2">
                      <select className="input" value={form.brand_id} onChange={set('brand_id')}>
                        <option value="">{t('admin.editor.noBrand')}</option>
                        {brandOptions.map((b) => (
                          <option key={b.id} value={b.id}>
                            {pick(b, 'name')}
                            {!b.is_active ? ` (${t('admin.common.inactive')})` : ''}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="btn-outline shrink-0 px-3" onClick={() => setBrandModal({ initial: null })} title={t('admin.editor.newBrand')} aria-label={t('admin.editor.newBrand')}>
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </Field>
                  <Field label={t('admin.editor.category')}>
                    <div className="flex gap-2">
                      <select className="input" value={catMainId} onChange={(e) => update({ category_id: e.target.value })}>
                        <option value="">{t('admin.editor.noCategory')}</option>
                        {categoryTree(allCats)
                          .filter(({ category: c }) => !c.gender)
                          .map(({ category: c, depth }) => (
                            <option key={c.id} value={c.id}>
                              {depth ? `   ${pick(c, 'name')}` : pick(c, 'name')}
                            </option>
                          ))}
                      </select>
                      <button type="button" className="btn-outline shrink-0 px-3" onClick={() => setCategoryModal(true)} title={t('admin.editor.newCategory')} aria-label={t('admin.editor.newCategory')}>
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </Field>
                  {catGenders.length > 0 && (
                    <Field label={t('admin.editor.gender')} hint={t('admin.editor.genderHint')}>
                      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('admin.editor.gender')}>
                        {[{ id: catMainId, key: '' }, ...catGenders.map((c) => ({ id: c.id, key: c.gender }))].map((o) => (
                          <button
                            key={o.key || 'all'}
                            type="button"
                            role="radio"
                            aria-checked={form.category_id === o.id}
                            onClick={() => update({ category_id: o.id })}
                            className={cn('rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition', form.category_id === o.id ? 'bg-ink-700 text-white ring-ink-700' : 'bg-white text-ink-600 ring-ink-100 hover:ring-ink-300')}
                          >
                            {o.key ? t(`categories.gender.${o.key}`) : t('admin.editor.genderAny')}
                          </button>
                        ))}
                      </div>
                    </Field>
                  )}
                </div>
              </Section>

              <button type="submit" className="btn-primary btn-lg w-full" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? t('admin.common.saving') : t('admin.editor.saveProduct')}
              </button>
              {dirty && <p className="text-center text-xs text-gold-700">{t('admin.editor.unsaved')}</p>}
            </div>
          </div>
        </form>
      )}

      <BrandForm
        open={!!brandModal}
        initial={brandModal?.initial}
        onClose={() => setBrandModal(null)}
        onSaved={(b) => {
          qc.invalidateQueries({ queryKey: ['admin-brands'] });
          qc.invalidateQueries({ queryKey: ['brands'] });
          update({ brand_id: b.id });
          if (importResult) setImportResult((r) => (r ? { ...r, brand_match: b } : r));
        }}
      />
      <CategoryForm
        open={categoryModal}
        categories={categories.data ?? []}
        onClose={() => setCategoryModal(false)}
        onSaved={(c) => {
          qc.invalidateQueries({ queryKey: ['admin-categories'] });
          qc.invalidateQueries({ queryKey: ['categories'] });
          update({ category_id: c.id });
        }}
      />
    </>
  );
}
