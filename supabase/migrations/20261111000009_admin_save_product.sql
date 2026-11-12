-- =============================================================================
-- dealox · 09 · ADMIN SAVE PRODUCT (atomic)
-- Saves a product with its images, sizes and colours in ONE transaction, so a
-- failed save never leaves a half-written product. Admin-only.
--
-- payload example:
-- { "id": null | "<uuid>", "name_en": "...", "original_price": 100, ...,
--   "images": [{"url": "...", "storage_path": "..."}],
--   "sizes":  ["S", "M"],
--   "colors": [{"name_en": "Black", "name_ar": "أسود", "hex": "#000000"}] }
-- =============================================================================

create or replace function public.admin_save_product(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid := nullif(payload->>'id', '')::uuid;
  v_row    public.products;
  v_img    jsonb;
  v_color  jsonb;
  v_size   text;
  i        integer;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if coalesce(btrim(payload->>'name_en'), '') = '' then
    raise exception 'name_en is required' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.products (
      slug, brand_id, category_id, name_en, name_ar, description_en, description_ar,
      currency, original_price, discounted_price, sku, external_id,
      product_source_url, product_destination_url, affiliate_url,
      status, is_featured, is_available, is_own_product, deal_starts_at, deal_expires_at,
      source_type, created_by)
    values (
      nullif(payload->>'slug', ''),
      nullif(payload->>'brand_id', '')::uuid,
      nullif(payload->>'category_id', '')::uuid,
      btrim(payload->>'name_en'),
      nullif(btrim(payload->>'name_ar'), ''),
      nullif(payload->>'description_en', ''),
      nullif(payload->>'description_ar', ''),
      coalesce(nullif(upper(payload->>'currency'), ''), 'EGP'),
      (payload->>'original_price')::numeric,
      nullif(payload->>'discounted_price', '')::numeric,
      nullif(btrim(payload->>'sku'), ''),
      nullif(btrim(payload->>'external_id'), ''),
      nullif(btrim(payload->>'product_source_url'), ''),
      nullif(btrim(payload->>'product_destination_url'), ''),
      nullif(btrim(payload->>'affiliate_url'), ''),
      coalesce(nullif(payload->>'status', ''), 'active'),
      coalesce((payload->>'is_featured')::boolean, false),
      coalesce((payload->>'is_available')::boolean, true),
      coalesce((payload->>'is_own_product')::boolean, false),
      nullif(payload->>'deal_starts_at', '')::timestamptz,
      nullif(payload->>'deal_expires_at', '')::timestamptz,
      coalesce(nullif(payload->>'source_type', ''), 'manual'),
      (select auth.uid()))
    returning * into v_row;
  else
    update public.products set
      slug                    = coalesce(nullif(payload->>'slug', ''), slug),
      brand_id                = nullif(payload->>'brand_id', '')::uuid,
      category_id             = nullif(payload->>'category_id', '')::uuid,
      name_en                 = btrim(payload->>'name_en'),
      name_ar                 = nullif(btrim(payload->>'name_ar'), ''),
      description_en          = nullif(payload->>'description_en', ''),
      description_ar          = nullif(payload->>'description_ar', ''),
      currency                = coalesce(nullif(upper(payload->>'currency'), ''), currency),
      original_price          = (payload->>'original_price')::numeric,
      discounted_price        = nullif(payload->>'discounted_price', '')::numeric,
      sku                     = nullif(btrim(payload->>'sku'), ''),
      product_source_url      = nullif(btrim(payload->>'product_source_url'), ''),
      product_destination_url = nullif(btrim(payload->>'product_destination_url'), ''),
      affiliate_url           = nullif(btrim(payload->>'affiliate_url'), ''),
      status                  = coalesce(nullif(payload->>'status', ''), status),
      is_featured             = coalesce((payload->>'is_featured')::boolean, is_featured),
      is_available            = coalesce((payload->>'is_available')::boolean, is_available),
      is_own_product          = coalesce((payload->>'is_own_product')::boolean, is_own_product),
      deal_starts_at          = nullif(payload->>'deal_starts_at', '')::timestamptz,
      deal_expires_at         = nullif(payload->>'deal_expires_at', '')::timestamptz
    where id = v_id
    returning * into v_row;

    if not found then
      raise exception 'product_not_found' using errcode = 'P0002';
    end if;
  end if;

  -- An active deal whose expiry is already in the past is stored as expired.
  if v_row.status = 'active' and v_row.deal_expires_at is not null and v_row.deal_expires_at <= now() then
    update public.products set status = 'expired' where id = v_row.id returning * into v_row;
  end if;

  if payload ? 'images' then
    delete from public.product_images where product_id = v_row.id;
    i := 0;
    for v_img in select * from jsonb_array_elements(coalesce(payload->'images', '[]'::jsonb)) loop
      insert into public.product_images (product_id, url, storage_path, alt_en, alt_ar, sort_order)
      values (v_row.id, v_img->>'url', nullif(v_img->>'storage_path', ''),
              nullif(v_img->>'alt_en', ''), nullif(v_img->>'alt_ar', ''), i);
      i := i + 1;
    end loop;
  end if;

  if payload ? 'sizes' then
    delete from public.product_sizes where product_id = v_row.id;
    i := 0;
    for v_size in
      select s.label from (
        select btrim(t.x) as label, min(t.ord) as first_pos
          from jsonb_array_elements_text(coalesce(payload->'sizes', '[]'::jsonb)) with ordinality as t(x, ord)
         where btrim(t.x) <> ''
         group by btrim(t.x)) s
      order by s.first_pos
    loop
      insert into public.product_sizes (product_id, label, sort_order) values (v_row.id, v_size, i);
      i := i + 1;
    end loop;
  end if;

  if payload ? 'colors' then
    delete from public.product_colors where product_id = v_row.id;
    i := 0;
    for v_color in select * from jsonb_array_elements(coalesce(payload->'colors', '[]'::jsonb)) loop
      continue when coalesce(btrim(v_color->>'name_en'), '') = '';
      insert into public.product_colors (product_id, name_en, name_ar, hex, image_url, sort_order)
      values (v_row.id, btrim(v_color->>'name_en'), nullif(btrim(v_color->>'name_ar'), ''),
              nullif(lower(v_color->>'hex'), ''), nullif(v_color->>'image_url', ''), i);
      i := i + 1;
    end loop;
  end if;

  return jsonb_build_object('id', v_row.id, 'slug', v_row.slug, 'status', v_row.status);
end;
$$;

revoke all on function public.admin_save_product(jsonb) from public, anon;
grant execute on function public.admin_save_product(jsonb) to authenticated;

notify pgrst, 'reload schema';
