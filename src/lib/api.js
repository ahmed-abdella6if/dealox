// Public data access. Every query hits the real Supabase database; RLS decides
// what visitors can read. Listings use the live_products view (see migration 08).
import { affiliateShopUrl } from './affiliate';
import { supabase } from './supabase';

export const BRAND_MINI = 'id, slug, name_en, name_ar, logo_url';
export const CATEGORY_MINI = 'id, slug, name_en, name_ar, icon, gender, parent_id, parent:parent_id(id, slug, name_en, name_ar)';

export const PRODUCT_CARD = `id, slug, name_en, name_ar, currency, original_price, discounted_price,
  discount_percentage, effective_price, cover_image_url, deal_starts_at, deal_expires_at, status,
  is_available, is_featured, created_at, popularity_score, affiliate_url, product_destination_url,
  product_source_url, is_own_product, stock_quantity, brand:brands(${BRAND_MINI}), category:categories(${CATEGORY_MINI})`;

export const SORTS = {
  newest: [['created_at', false]],
  discount: [['discount_percentage', false], ['created_at', false]],
  priceLow: [['effective_price', true]],
  priceHigh: [['effective_price', false]],
  popular: [['popularity_score', false], ['created_at', false]],
  endingSoon: [['deal_expires_at', true, true], ['created_at', false]],
};

function throwIf(error) {
  if (error) throw error;
}

/** Strip characters that have meaning in PostgREST filter syntax. */
export function cleanSearch(q = '') {
  return String(q)
    .replace(/[%,()*\\:"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export async function fetchDeals({
  brandId,
  categoryId,
  categoryIds,
  sort = 'newest',
  minDiscount,
  minPrice,
  maxPrice,
  q,
  sinceDays,
  featured,
  excludeId,
  page = 0,
  pageSize = 24,
} = {}) {
  let query = supabase.from('live_products').select(PRODUCT_CARD, { count: 'exact' });

  if (brandId) query = query.eq('brand_id', brandId);
  if (categoryIds?.length) query = query.in('category_id', categoryIds);
  else if (categoryId) query = query.eq('category_id', categoryId);
  if (featured) query = query.eq('is_featured', true);
  if (excludeId) query = query.neq('id', excludeId);
  if (minDiscount) query = query.gte('discount_percentage', Number(minDiscount));
  if (minPrice) query = query.gte('effective_price', Number(minPrice));
  if (maxPrice) query = query.lte('effective_price', Number(maxPrice));
  if (sinceDays) query = query.gte('created_at', new Date(Date.now() - sinceDays * 864e5).toISOString());

  const term = cleanSearch(q);
  if (term) {
    const like = `%${term}%`;
    const [{ data: brands }, { data: cats }] = await Promise.all([
      supabase.from('brands').select('id').or(`name_en.ilike.${like},name_ar.ilike.${like},slug.ilike.${like}`),
      supabase.from('categories').select('id').or(`name_en.ilike.${like},name_ar.ilike.${like}`),
    ]);
    const ors = [
      `name_en.ilike.${like}`,
      `name_ar.ilike.${like}`,
      `description_en.ilike.${like}`,
      `description_ar.ilike.${like}`,
      `sku.ilike.${like}`,
    ];
    if (brands?.length) ors.push(`brand_id.in.(${brands.map((b) => b.id).join(',')})`);
    if (cats?.length) ors.push(`category_id.in.(${cats.map((c) => c.id).join(',')})`);
    query = query.or(ors.join(','));
  }

  for (const [col, asc, nullsLast] of SORTS[sort] || SORTS.newest) {
    query = query.order(col, nullsLast ? { ascending: asc, nullsFirst: false } : { ascending: asc });
  }
  query = query.order('id', { ascending: true }).range(page * pageSize, page * pageSize + pageSize - 1);

  const { data, error, count } = await query;
  throwIf(error);
  return { items: data ?? [], count: count ?? 0, page, pageSize };
}

/** Brands with an affiliate code. Never throws: without it, links simply stay plain. */
async function fetchAffiliateBrands() {
  const { data } = await supabase.from('brands').select('domains, affiliate_code').not('affiliate_code', 'is', null);
  return data ?? [];
}

export async function fetchProductBySlug(slug) {
  // Codes load together with the product, so the shop button never shows an untagged link first.
  const [{ data, error }, affiliateBrands] = await Promise.all([supabase
    .from('products')
    .select(
      `*, brand:brands(id, slug, name_en, name_ar, logo_url, website_url, description_en, description_ar),
       category:categories(${CATEGORY_MINI}),
       images:product_images(id, url, alt_en, alt_ar, sort_order),
       sizes:product_sizes(id, label, is_available, sort_order),
       colors:product_colors(id, name_en, name_ar, hex, image_url, sort_order)`,
    )
    .eq('slug', slug)
    .maybeSingle(), fetchAffiliateBrands()]);
  throwIf(error);
  if (!data) return null;
  const bySort = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0);
  data.images = (data.images || []).sort(bySort);
  data.sizes = (data.sizes || []).sort(bySort);
  data.colors = (data.colors || []).sort(bySort);
  data.shop_url = affiliateShopUrl(data, affiliateBrands);
  return data;
}

export async function fetchBrands({ featured } = {}) {
  let q = supabase
    .from('brands')
    .select('id, slug, name_en, name_ar, logo_url, cover_image_url, website_url, description_en, description_ar, is_featured, sort_order')
    .eq('is_active', true)
    .order('sort_order')
    .order('name_en');
  if (featured) q = q.eq('is_featured', true);
  const { data, error } = await q;
  throwIf(error);
  return data ?? [];
}

export async function fetchBrandBySlug(slug) {
  const { data, error } = await supabase.from('brands').select('*').eq('slug', slug).maybeSingle();
  throwIf(error);
  return data;
}

export async function fetchCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, slug, name_en, name_ar, description_en, description_ar, icon, image_url, is_featured, sort_order, parent_id, gender')
    .eq('is_active', true)
    .order('sort_order')
    .order('name_en');
  throwIf(error);
  return data ?? [];
}

export async function fetchCategoryBySlug(slug) {
  const { data, error } = await supabase.from('categories').select('*').eq('slug', slug).maybeSingle();
  throwIf(error);
  return data;
}

export async function fetchCatalogCounts() {
  const { data, error } = await supabase.rpc('get_catalog_counts');
  throwIf(error);
  return data ?? { total: 0, brands: {}, categories: {} };
}

export async function fetchPromotions(placement) {
  const { data, error } = await supabase
    .from('promotions')
    .select('*')
    .eq('placement', placement)
    .order('sort_order')
    .order('created_at', { ascending: false });
  throwIf(error);
  // RLS hides inactive promotions from visitors; admins can read all rows,
  // so apply the same rule here for a consistent storefront.
  const now = Date.now();
  return (data ?? []).filter(
    (p) =>
      p.is_active &&
      (!p.starts_at || new Date(p.starts_at).getTime() <= now) &&
      (!p.ends_at || new Date(p.ends_at).getTime() > now),
  );
}

export async function subscribeNewsletter(email, locale) {
  const { data, error } = await supabase.rpc('subscribe_newsletter', { p_email: email, p_locale: locale });
  if (error) {
    if (String(error.message).includes('invalid_email')) return 'invalid';
    throw error;
  }
  return data;
}
