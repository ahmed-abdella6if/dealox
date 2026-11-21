// Admin data access. All writes are authorised by RLS (admin_users) in the
// database — the UI is never the security boundary.
import { MEDIA_BUCKET, supabase } from '../lib/supabase';
import { cleanSearch } from '../lib/api';

function throwIf(error) {
  if (error) throw error;
}

// ------------------------------------------------------------------ dashboard
export async function getDashboardStats(days = 30) {
  const { data, error } = await supabase.rpc('admin_dashboard_stats', { p_days: days });
  throwIf(error);
  return data;
}

// ------------------------------------------------------------------ products
const ADMIN_PRODUCT_ROW = `id, slug, name_en, name_ar, currency, original_price, discounted_price, discount_percentage,
  cover_image_url, status, is_featured, is_available, deal_starts_at, deal_expires_at, created_at, updated_at,
  view_count, click_count, source_type, brand_id, category_id, is_own_product, stock_quantity,
  brand:brands(id, name_en, name_ar, slug), category:categories(id, name_en, name_ar, slug)`;

export async function listProducts({ q, status, brandId, categoryId, categoryIds, type, sort = 'created_at', asc = false, page = 0, pageSize = 20, deal } = {}) {
  let query = supabase.from('products').select(ADMIN_PRODUCT_ROW, { count: 'exact' });
  const term = cleanSearch(q);
  if (term) query = query.or(`name_en.ilike.%${term}%,name_ar.ilike.%${term}%,sku.ilike.%${term}%,slug.ilike.%${term}%`);
  if (status) query = query.eq('status', status);
  if (type === 'own') query = query.eq('is_own_product', true);
  else if (type === 'affiliate') query = query.eq('is_own_product', false);
  if (brandId === 'none') query = query.is('brand_id', null);
  else if (brandId) query = query.eq('brand_id', brandId);
  if (categoryId === 'none') query = query.is('category_id', null);
  else if (categoryIds?.length) query = query.in('category_id', categoryIds);
  else if (categoryId) query = query.eq('category_id', categoryId);

  const now = new Date().toISOString();
  if (deal === 'live') {
    query = query.eq('status', 'active').or(`deal_expires_at.is.null,deal_expires_at.gt.${now}`).or(`deal_starts_at.is.null,deal_starts_at.lte.${now}`);
  } else if (deal === 'scheduled') {
    query = query.eq('status', 'active').gt('deal_starts_at', now);
  } else if (deal === 'expired') {
    query = query.or(`status.eq.expired,and(status.eq.active,deal_expires_at.lte.${now})`);
  } else if (deal === 'inactive') {
    query = query.in('status', ['inactive', 'draft']);
  }

  query = query.order(sort, { ascending: asc, nullsFirst: false }).order('id').range(page * pageSize, page * pageSize + pageSize - 1);
  const { data, error, count } = await query;
  throwIf(error);
  return { items: data ?? [], count: count ?? 0 };
}

export async function getProduct(id) {
  const { data, error } = await supabase
    .from('products')
    .select('*, images:product_images(*), sizes:product_sizes(*), colors:product_colors(*)')
    .eq('id', id)
    .maybeSingle();
  throwIf(error);
  if (data) {
    const s = (a, b) => a.sort_order - b.sort_order;
    data.images.sort(s);
    data.sizes.sort(s);
    data.colors.sort(s);
  }
  return data;
}

export async function saveProduct(payload) {
  const { data, error } = await supabase.rpc('admin_save_product', { payload });
  throwIf(error);
  return data;
}

export async function updateProductFields(id, fields) {
  const { error } = await supabase.from('products').update(fields).eq('id', id);
  throwIf(error);
}

export async function deleteProduct(product) {
  const { data: imgs } = await supabase.from('product_images').select('storage_path').eq('product_id', product.id);
  const { error } = await supabase.from('products').delete().eq('id', product.id);
  throwIf(error);
  const paths = (imgs ?? []).map((i) => i.storage_path).filter(Boolean);
  if (paths.length) await supabase.storage.from(MEDIA_BUCKET).remove(paths);
}

/** Deletes several products at once (and their uploaded photos). */
export async function deleteProducts(ids) {
  if (!ids.length) return;
  const { data: imgs } = await supabase.from('product_images').select('storage_path').in('product_id', ids);
  const { error } = await supabase.from('products').delete().in('id', ids);
  throwIf(error);
  const paths = (imgs ?? []).map((i) => i.storage_path).filter(Boolean);
  if (paths.length) await supabase.storage.from(MEDIA_BUCKET).remove(paths);
}

export async function runExpiry() {
  const { data, error } = await supabase.rpc('expire_deals');
  throwIf(error);
  return data;
}

// ------------------------------------------------------------------ brands
export async function listBrandsAdmin() {
  const { data, error } = await supabase.from('brands').select('*, products(count)').order('sort_order').order('name_en');
  throwIf(error);
  return (data ?? []).map((b) => ({ ...b, product_count: b.products?.[0]?.count ?? 0 }));
}

export async function saveBrand(brand) {
  const { id, products, product_count, created_at, updated_at, ...fields } = brand;
  const q = id ? supabase.from('brands').update(fields).eq('id', id) : supabase.from('brands').insert(fields);
  const { data, error } = await q.select().single();
  throwIf(error);
  return data;
}

export async function deleteBrand(id) {
  const { error } = await supabase.from('brands').delete().eq('id', id);
  throwIf(error);
}

export async function deleteBrands(ids) {
  if (!ids.length) return;
  const { error } = await supabase.from('brands').delete().in('id', ids);
  throwIf(error);
}

// ------------------------------------------------------------------ categories
export async function listCategoriesAdmin() {
  const { data, error } = await supabase.from('categories').select('*, products(count)').order('sort_order').order('name_en');
  throwIf(error);
  return (data ?? []).map((c) => ({ ...c, product_count: c.products?.[0]?.count ?? 0 }));
}

export async function saveCategory(category) {
  const { id, products, product_count, created_at, updated_at, ...fields } = category;
  const q = id ? supabase.from('categories').update(fields).eq('id', id) : supabase.from('categories').insert(fields);
  const { data, error } = await q.select().single();
  throwIf(error);
  return data;
}

export async function deleteCategory(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id);
  throwIf(error);
}

// ------------------------------------------------------------------ promotions
export async function listPromotionsAdmin() {
  const { data, error } = await supabase.from('promotions').select('*').order('placement').order('sort_order');
  throwIf(error);
  return data ?? [];
}

export async function savePromotion(promo) {
  const { id, created_at, updated_at, ...fields } = promo;
  const q = id ? supabase.from('promotions').update(fields).eq('id', id) : supabase.from('promotions').insert(fields);
  const { data, error } = await q.select().single();
  throwIf(error);
  return data;
}

export async function deletePromotion(id) {
  const { error } = await supabase.from('promotions').delete().eq('id', id);
  throwIf(error);
}

// ------------------------------------------------------------------ offers (Buy X Get Y)
export async function listOffersAdmin() {
  const { data, error } = await supabase.from('offers').select('*').order('priority', { ascending: false }).order('created_at', { ascending: false });
  throwIf(error);
  return data ?? [];
}

export async function saveOffer(offer) {
  const { id, created_at, updated_at, ...fields } = offer;
  const q = id ? supabase.from('offers').update(fields).eq('id', id) : supabase.from('offers').insert(fields);
  const { data, error } = await q.select().single();
  throwIf(error);
  return data;
}

export async function deleteOffer(id) {
  const { error } = await supabase.from('offers').delete().eq('id', id);
  throwIf(error);
}

/** { [offerId]: { orders, discount } } — cancelled orders excluded. */
export async function offerStats() {
  const { data, error } = await supabase.rpc('admin_offer_stats');
  throwIf(error);
  return data ?? {};
}

/** Products for the offer product picker (own products first; affiliate ones too when asked). */
export async function listOfferProductsMini(includeAffiliate = false) {
  let q = supabase
    .from('products')
    .select('id, slug, name_en, name_ar, cover_image_url, status, category_id, currency, discounted_price, original_price, is_own_product, brand:brands(name_en, name_ar)')
    .order('is_own_product', { ascending: false })
    .order('name_en')
    .limit(2000);
  if (!includeAffiliate) q = q.eq('is_own_product', true);
  const { data, error } = await q;
  throwIf(error);
  return data ?? [];
}

// ------------------------------------------------------------------ subscribers
export async function listSubscribers() {
  const { data, error } = await supabase.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }).limit(5000);
  throwIf(error);
  return data ?? [];
}

export async function deleteSubscriber(id) {
  const { error } = await supabase.from('newsletter_subscribers').delete().eq('id', id);
  throwIf(error);
}

// ------------------------------------------------------------------ storage
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'];
export const MAX_UPLOAD = 5 * 1024 * 1024;

export async function uploadImage(file, folder = 'products') {
  if (!ALLOWED.includes(file.type)) throw new Error(`Unsupported file type: ${file.type || 'unknown'}`);
  if (file.size > MAX_UPLOAD) throw new Error('Image is larger than 5 MB');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
  const d = new Date();
  const path = `${folder}/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
  throwIf(error);
  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, storage_path: path };
}

export async function removeStoragePaths(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  await supabase.storage.from(MEDIA_BUCKET).remove(list);
}

// ------------------------------------------------------------------ importer (Edge Function)
async function invokeFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    // Non-2xx responses still carry our JSON error body
    try {
      const ctx = await error.context?.json?.();
      if (ctx) return ctx;
    } catch {
      /* ignore */
    }
    return { ok: false, code: 'network_error', retryable: true, message: error.message || 'The service could not be reached.' };
  }
  return data;
}

const invokeImporter = (body) => invokeFunction('import-product', body);

/**
 * Machine-translate product text (Gemini free tier by default) via the
 * translate-product Edge Function. Keys never reach the browser.
 * fields: { name, description, colors: string[] }
 */
export const translateProduct = ({ fields, brand = '', sku = '', force = false }) =>
  invokeFunction('translate-product', { fields, brand, sku, force });

export const importProductFromUrl = (url) => invokeImporter({ action: 'import', url });
export const mirrorImages = (urls) => invokeImporter({ action: 'mirror', urls });
/** Parse product data captured in the admin's own browser (bookmark button or pasted page source). */
export const parseCapturedPage = (url, html, images = []) => invokeImporter({ action: 'parse', url, html, images });

// ------------------------------------------------------------------ orders (Cash on Delivery)
const ORDER_ROW = 'id, reference, full_name, phone, city, total, currency, payment_method, payment_status, status, item_count, created_at';

/** dateFrom / dateTo are YYYY-MM-DD strings (inclusive), interpreted in the admin's timezone. */
function dateRange(dateFrom, dateTo) {
  const from = dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : null;
  const to = dateTo ? new Date(new Date(`${dateTo}T00:00:00`).getTime() + 864e5).toISOString() : null;
  return { from, to };
}

export async function listOrders({ q, status, payment, dateFrom, dateTo, page = 0, pageSize = 20 } = {}) {
  let query = supabase.from('orders').select(ORDER_ROW, { count: 'exact' });
  const term = cleanSearch(q);
  if (term) {
    const digits = term.replace(/\D/g, '');
    const ors = [`reference.ilike.%${term}%`, `full_name.ilike.%${term}%`];
    if (digits.length >= 3) ors.push(`phone.ilike.%${digits.replace(/^(20|0020)/, '')}%`);
    query = query.or(ors.join(','));
  }
  if (status) query = query.eq('status', status);
  if (payment) query = query.eq('payment_status', payment);
  const { from, to } = dateRange(dateFrom, dateTo);
  if (from) query = query.gte('created_at', from);
  if (to) query = query.lt('created_at', to);
  query = query.order('created_at', { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
  const { data, error, count } = await query;
  throwIf(error);
  return { items: data ?? [], count: count ?? 0 };
}

export async function getOrder(id) {
  const { data, error } = await supabase.from('orders').select('*, items:order_items(*), returns:return_requests(id, reference, status, request_type, created_at)').eq('id', id).maybeSingle();
  throwIf(error);
  if (data) data.items.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  return data;
}

export async function updateOrder(id, { status, paymentStatus } = {}) {
  const { data, error } = await supabase.rpc('admin_update_order', {
    p_order_id: id,
    p_status: status ?? null,
    p_payment_status: paymentStatus ?? null,
  });
  throwIf(error);
  return data;
}

export async function ordersSummary({ dateFrom, dateTo } = {}) {
  const { from, to } = dateRange(dateFrom, dateTo);
  const { data, error } = await supabase.rpc('admin_orders_summary', { p_from: from, p_to: to });
  throwIf(error);
  return data;
}

// ------------------------------------------------------------------ returns & refunds
const RETURN_ROW = `id, reference, status, request_type, reason, refund_amount, refund_method, created_at,
  ord:orders!inner(id, reference, full_name, phone, currency), items:return_request_items(quantity)`;
const RETURN_PHOTOS = 'return-photos';

export async function listReturns({ q, status, page = 0, pageSize = 20 } = {}) {
  let query = supabase.from('return_requests').select(RETURN_ROW, { count: 'exact' });
  const term = cleanSearch(q);
  if (term) {
    if (/^rtn/i.test(term)) {
      query = query.ilike('reference', `%${term}%`);
    } else {
      const digits = term.replace(/\D/g, '');
      const ors = [`reference.ilike.%${term}%`, `full_name.ilike.%${term}%`];
      if (digits.length >= 3) ors.push(`phone.ilike.%${digits.replace(/^(20|0020)/, '')}%`);
      query = query.or(ors.join(','), { referencedTable: 'ord' });
    }
  }
  if (status) query = query.eq('status', status);
  query = query.order('created_at', { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
  const { data, error, count } = await query;
  throwIf(error);
  return { items: data ?? [], count: count ?? 0 };
}

export async function getReturn(id) {
  const { data, error } = await supabase
    .from('return_requests')
    .select('*, ord:orders(*), items:return_request_items(id, quantity, order_item:order_items(*))')
    .eq('id', id)
    .maybeSingle();
  throwIf(error);
  return data;
}

/** Private photos for a request, as short-lived signed URLs (admins only). */
export async function getReturnPhotos(id) {
  const { data, error } = await supabase.storage.from(RETURN_PHOTOS).list(id, { limit: 20, sortBy: { column: 'created_at', order: 'asc' } });
  throwIf(error);
  const paths = (data ?? []).filter((f) => f.id).map((f) => `${id}/${f.name}`);
  if (!paths.length) return [];
  const { data: signed, error: e2 } = await supabase.storage.from(RETURN_PHOTOS).createSignedUrls(paths, 3600);
  throwIf(e2);
  return (signed ?? []).filter((s) => s.signedUrl).map((s) => ({ path: s.path, url: s.signedUrl }));
}

export async function updateReturn(id, { status, refundAmount, refundMethod, refundReference, adminNote }) {
  const { data, error } = await supabase.rpc('admin_update_return', {
    p_id: id,
    p_status: status,
    p_refund_amount: refundAmount === '' || refundAmount === null || refundAmount === undefined ? null : Number(refundAmount),
    p_refund_method: refundMethod || null,
    p_refund_reference: refundReference || null,
    p_admin_note: adminNote || null,
  });
  throwIf(error);
  return data;
}

export async function returnsSummary() {
  const { data, error } = await supabase.rpc('admin_returns_summary');
  throwIf(error);
  return data;
}
