-- =============================================================================
-- dealox · 15 · GENDER SUBCATEGORIES (Men / Women / Kids)
--
-- Reuses the existing categories.parent_id hierarchy — no new tables.
--   categories.gender   'men' | 'women' | 'kids' on a child category; null otherwise
--   Accessories, Fashion & Clothing, Shoes & Bags each get three children:
--     accessories-men / accessories-women / accessories-kids, …
--   Public URLs: /categories/<main>/<gender>  (e.g. /categories/accessories/men)
--
-- Existing products keep their category. Products still assigned to a main
-- category appear on its “All” page; assign them to a gender to also show
-- them on the gender page.
-- get_catalog_counts() now rolls child counts up into the parent.
-- Safe to re-run.
-- =============================================================================

alter table public.categories add column if not exists gender text;

alter table public.categories drop constraint if exists categories_gender_check;
alter table public.categories add constraint categories_gender_check
  check (gender is null or gender in ('men', 'women', 'kids'));

-- A gender only makes sense on a subcategory.
alter table public.categories drop constraint if exists categories_gender_parent_check;
alter table public.categories add constraint categories_gender_parent_check
  check (gender is null or parent_id is not null);

-- At most one Men / Women / Kids child per main category.
create unique index if not exists categories_parent_gender_uidx
  on public.categories (parent_id, gender) where gender is not null;

-- Seed the nine subcategories (skips any that already exist).
insert into public.categories (parent_id, slug, gender, name_en, name_ar, icon, is_active, is_featured, sort_order)
select p.id,
       p.slug || '-' || g.gender,
       g.gender,
       g.prefix_en || ' ' || p.name_en,
       n.name_ar,
       p.icon,
       true,
       false,
       g.sort_order
  from public.categories p
  cross join (values ('men', 'Men''s', 1), ('women', 'Women''s', 2), ('kids', 'Kids''', 3)) as g(gender, prefix_en, sort_order)
  join (values
          ('accessories',      'men',   'إكسسوارات رجالي'),
          ('accessories',      'women', 'إكسسوارات نسائي'),
          ('accessories',      'kids',  'إكسسوارات أطفال'),
          ('fashion-clothing', 'men',   'أزياء وملابس رجالي'),
          ('fashion-clothing', 'women', 'أزياء وملابس نسائي'),
          ('fashion-clothing', 'kids',  'أزياء وملابس أطفال'),
          ('shoes-bags',       'men',   'أحذية وحقائب رجالي'),
          ('shoes-bags',       'women', 'أحذية وحقائب نسائي'),
          ('shoes-bags',       'kids',  'أحذية وحقائب أطفال')
       ) as n(parent_slug, gender, name_ar) on n.parent_slug = p.slug and n.gender = g.gender
 where p.parent_id is null
   and not exists (select 1 from public.categories c where c.parent_id = p.id and c.gender = g.gender)
on conflict (slug) do nothing;

-- Catalog counts: a main category's count includes its subcategories.
create or replace function public.get_catalog_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with live as (
    select p.brand_id, p.category_id, p.discount_percentage
      from public.products p
      left join public.brands b on b.id = p.brand_id
     where p.status = 'active'
       and p.is_available
       and (p.deal_starts_at is null or p.deal_starts_at <= now())
       and (p.deal_expires_at is null or p.deal_expires_at > now())
       and (p.brand_id is null or b.is_active)
  ),
  by_category as (
    select l.category_id as cid, l.discount_percentage from live l where l.category_id is not null
    union all
    select c.parent_id, l.discount_percentage
      from live l join public.categories c on c.id = l.category_id
     where c.parent_id is not null
  )
  select jsonb_build_object(
    'total', (select count(*) from live),
    'brands', coalesce((
      select jsonb_object_agg(brand_id, jsonb_build_object('count', c, 'max_discount', m))
        from (select brand_id, count(*) c, max(discount_percentage) m
                from live where brand_id is not null group by brand_id) s), '{}'::jsonb),
    'categories', coalesce((
      select jsonb_object_agg(cid, jsonb_build_object('count', c, 'max_discount', m))
        from (select cid, count(*) c, max(discount_percentage) m
                from by_category group by cid) s), '{}'::jsonb)
  );
$$;
revoke all on function public.get_catalog_counts() from public;
grant execute on function public.get_catalog_counts() to anon, authenticated;

notify pgrst, 'reload schema';
