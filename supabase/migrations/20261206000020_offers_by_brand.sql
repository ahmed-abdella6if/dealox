-- 20. Offers can apply to whole BRANDS (every product of the chosen brands,
-- including products added later), next to all / chosen products / categories.
-- Also cleans up product names and descriptions imported from marketplace page
-- titles ("…: Buy Online at Best Price in Egypt - Souq is now Amazon.eg").
-- Safe to re-run.

alter table public.offers add column if not exists brand_ids uuid[] not null default '{}';

alter table public.offers drop constraint if exists offers_applies_to_check;
alter table public.offers add constraint offers_applies_to_check
  check (applies_to in ('all', 'products', 'categories', 'brands'));

alter table public.offers drop constraint if exists offers_scope_check;
alter table public.offers add constraint offers_scope_check check (
  (applies_to = 'all')
  or (applies_to = 'products' and cardinality(product_ids) between 1 and 500)
  or (applies_to = 'categories' and cardinality(category_ids) between 1 and 100)
  or (applies_to = 'brands' and cardinality(brand_ids) between 1 and 200));

-- Same as migration 17, plus the brand rule.
create or replace function public.live_offer_for(p_product_id uuid, p_category_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
    from public.offers o
   where o.is_active
     and (o.starts_at is null or o.starts_at <= now())
     and (o.ends_at is null or o.ends_at > now())
     and (o.applies_to = 'all'
          or (o.applies_to = 'products' and p_product_id = any (o.product_ids))
          or (o.applies_to = 'categories' and p_category_id is not null and (
                p_category_id = any (o.category_ids)
                or exists (select 1 from public.categories c
                            where c.id = p_category_id and c.parent_id = any (o.category_ids))))
          or (o.applies_to = 'brands' and exists (
                select 1 from public.products p
                 where p.id = p_product_id and p.brand_id = any (o.brand_ids))))
   order by o.priority desc, o.created_at desc
   limit 1;
$$;
revoke all on function public.live_offer_for(uuid, uuid) from public, anon, authenticated;

-- One-off cleanup of marketplace page titles / SEO descriptions already imported.
update public.products
   set name_en = btrim(regexp_replace(name_en,
         '\s*[:|–—-]\s*buy online at (the )?best prices? in [a-z ]+?(\s*[-|–—].*)?$', '', 'i'))
 where name_en ~* 'buy online at (the )?best prices? in ';
update public.products
   set name_en = btrim(regexp_replace(name_en, '\s*[-|–—:]\s*(souq is now )?amazon\.(eg|com|ae|sa)\s*$', '', 'i'))
 where name_en ~* '(souq is now )?amazon\.(eg|com|ae|sa)\s*$';
update public.products
   set description_en = null
 where description_en ~* '^buy .+ online (on|at) (amazon|noon)\.[a-z.]+ at (the )?best price';
-- Arabic versions of the same text
update public.products
   set name_ar = btrim(regexp_replace(name_ar, '\s*[:|–—-]\s*اشترِ? أونلاين بأفضل سعر.*$', ''))
 where name_ar ~ 'اشترِ? أونلاين بأفضل سعر';
update public.products
   set description_ar = null
 where description_ar ~* 'أونلاين على (amazon|noon|أمازون|نون)\S* بأفضل الأسعار'
    or (description_ar ~ '^اشتر' and description_ar ~* '(amazon|noon|أمازون)');

notify pgrst, 'reload schema';
