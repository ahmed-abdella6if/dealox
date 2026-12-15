-- 22. One affiliate code per brand / store, added to shop links automatically.
-- affiliate_code is either
--   * link parameters to add:      tag=dealoxeg-21      or  aff_id=12&sub=dealox
--   * a deep link with {url}:      https://track.example.com/c/123?to={url}
-- The site matches a product's link to a brand by web address (brands.domains),
-- so an amazon.eg link gets Amazon's code whatever the product's own brand is.
-- Safe to re-run.

alter table public.brands add column if not exists affiliate_code text;
alter table public.brands drop constraint if exists brands_affiliate_code_check;
alter table public.brands add constraint brands_affiliate_code_check check (
  affiliate_code is null or (char_length(affiliate_code) <= 500 and (
    affiliate_code ~ '^[A-Za-z0-9_.-]+=[^&=[:space:]]+(&[A-Za-z0-9_.-]+=[^&=[:space:]]+)*$'
    or (affiliate_code ~ '^https://[^[:space:]]+$' and position('{url}' in affiliate_code) > 0))));

-- Amazon Associates ID of dealox (only fills an empty code, never overwrites).
update public.brands
   set affiliate_code = 'tag=dealoxeg-21',
       domains = case when 'amazon.eg' = any (coalesce(domains, '{}')) then domains
                      else array_append(coalesce(domains, '{}'), 'amazon.eg') end
 where affiliate_code is null
   and ('amazon.eg' = any (coalesce(domains, '{}')) or website_url ~* '^https?://(www\.)?amazon\.eg');

-- Web addresses the stores' Egyptian product links really use.
update public.brands set domains = array_append(coalesce(domains, '{}'), 'adidas.com.eg')
 where slug = 'adidas' and not 'adidas.com.eg' = any (coalesce(domains, '{}'));
update public.brands set domains = array_append(coalesce(domains, '{}'), 'dejavu.shoes')
 where slug = 'dejavu' and not 'dejavu.shoes' = any (coalesce(domains, '{}'));

-- An Amazon ID saved as if it were a link (https://dealoxeg-21) leads nowhere.
update public.products set affiliate_url = null where affiliate_url ~* '^https?://dealoxeg-21/?$';

notify pgrst, 'reload schema';
