-- 16. Dealox house brand + shorter return windows.
--
-- * Adds a "Dealox" brand and puts every own product (sold by dealox, Cash on
--   Delivery) that has no brand under it, so they appear on /brands/dealox.
-- * Return windows: 3 days from delivery for any reason (change of mind),
--   7 days for defective / damaged / wrong / not-as-described items.

insert into public.brands (slug, name_en, name_ar, description_en, description_ar,
                           logo_url, website_url, domains, is_active, is_featured, sort_order)
values ('dealox', 'Dealox', 'ديلوكس',
        'Products sold and delivered by Dealox, with Cash on Delivery.',
        'منتجات تبيعها وتوصّلها ديلوكس، والدفع عند الاستلام.',
        'https://www.dealoxeg.com/logo-mark.png', 'https://www.dealoxeg.com',
        array['dealoxeg.com'], true, true, -1)
on conflict (slug) do nothing;

update public.products p
   set brand_id = b.id
  from public.brands b
 where b.slug = 'dealox' and p.is_own_product and p.brand_id is null;

create or replace function public.order_return_eligibility(p_order public.orders)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_com timestamptz;
  v_def timestamptz;
  v_code text;
begin
  if p_order.delivered_at is not null then
    v_com := p_order.delivered_at + interval '3 days';
    v_def := p_order.delivered_at + interval '7 days';
  end if;
  v_code := case
    when p_order.status = 'cancelled' then 'cancelled'
    when p_order.status in ('pending', 'confirmed', 'processing') then 'not_shipped'
    when v_def is not null and now() > v_def then 'window_closed'
    else 'ok'
  end;
  return jsonb_build_object('can_request', v_code = 'ok', 'code', v_code,
                            'change_of_mind_until', v_com, 'defect_until', v_def);
end;
$$;
revoke all on function public.order_return_eligibility(public.orders) from public, anon, authenticated;
