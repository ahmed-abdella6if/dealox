-- 18. Offers can also be SHOWN on affiliate products.
-- Affiliate products are bought on the brand's own website, so dealox cannot
-- discount them: for those, the offer is a label telling shoppers about a deal
-- the brand itself runs. Cart / order discounts (offer_discounts, place_order)
-- are unchanged and still only ever apply to products sold by dealox.
alter table public.offers add column if not exists include_affiliate boolean not null default false;
notify pgrst, 'reload schema';
