-- =============================================================================
-- dealox · 07 · DEMO PRODUCTS (OPTIONAL)
-- Sample deals so the storefront is populated while you set things up.
-- They are flagged with sync_metadata->>'demo' = 'true' and link to the brand
-- homepages (not real product pages). Remove them before launch with:
--
--   delete from public.products where sync_metadata->>'demo' = 'true';
--
-- Skip this file entirely if you prefer to start with an empty catalog.
-- =============================================================================

do $$
declare
  r   record;
  pid uuid;
  img text;
  i   integer;
begin
  if exists (select 1 from public.products where sync_metadata->>'demo' = 'true') then
    raise notice 'Demo products already present — skipping.';
    return;
  end if;

  for r in
    select * from (values
      -- slug, brand, category, name_en, name_ar, desc_en, desc_ar, original, discounted, featured, own, expires_in_hours, age_days, images, sizes, colors
      ('demo-linen-blend-shirt', 'zara', 'fashion-clothing', 'Relaxed Linen-Blend Shirt', 'قميص بخليط الكتان بقصة مريحة',
       'Breathable linen-blend shirt with a relaxed fit, camp collar and front button fastening.', 'قميص من خليط الكتان يسمح بمرور الهواء بقصة مريحة وياقة مفتوحة وأزرار أمامية.',
       1499, 899, true, false, 72, 1, array['1596755094514-f87e34085b2c','1523381210434-271e8be1f52b'], array['S','M','L','XL'], '[{"en":"White","ar":"أبيض","hex":"#f5f5f0"},{"en":"Sage","ar":"أخضر مريمي","hex":"#7d8b74"}]'),
      ('demo-biker-jacket', 'bershka', 'fashion-clothing', 'Faux Leather Biker Jacket', 'جاكيت بايكر من الجلد الصناعي',
       'Classic biker silhouette in soft faux leather with asymmetric zip and notch lapels.', 'تصميم البايكر الكلاسيكي من جلد صناعي ناعم بسحاب جانبي وياقة كلاسيكية.',
       2299, 1149, true, false, null, 2, array['1551028719-00167b16eac5'], array['XS','S','M','L'], '[{"en":"Black","ar":"أسود","hex":"#111111"}]'),
      ('demo-crew-neck-tee', 'h-m', 'fashion-clothing', 'Regular Fit Cotton T-shirt', 'تيشيرت قطني بقصة عادية',
       'Everyday crew-neck T-shirt in soft cotton jersey.', 'تيشيرت يومي بياقة دائرية من قماش الجيرسيه القطني الناعم.',
       399, 249, false, false, null, 3, array['1521572163474-6864f9cf17ab'], array['S','M','L','XL','XXL'], '[{"en":"White","ar":"أبيض","hex":"#ffffff"},{"en":"Black","ar":"أسود","hex":"#111111"}]'),
      ('demo-graphic-print-tee', 'h-m', 'fashion-clothing', 'Oversized Graphic Print Tee', 'تيشيرت واسع بطبعة جرافيك',
       'Boxy oversized tee with a bold front print.', 'تيشيرت واسع بقصة مربعة وطبعة أمامية لافتة.',
       549, 329, false, false, null, 6, array['1503342217505-b0a15ec3261c'], array['S','M','L'], '[]'),
      ('demo-straight-fit-jeans', 'pull-bear', 'fashion-clothing', 'Straight Fit Jeans', 'بنطلون جينز بقصة مستقيمة',
       'Five-pocket straight-leg jeans in rigid denim with a mid-rise waist.', 'جينز بخمسة جيوب وساق مستقيمة من الدنيم المتين بخصر متوسط.',
       1299, 779, false, false, 30, 4, array['1542272604-787c3835535d'], array['28','30','32','34','36'], '[{"en":"Mid blue","ar":"أزرق متوسط","hex":"#5b7fa6"}]'),
      ('demo-floral-midi-dress', 'stradivarius', 'fashion-clothing', 'Flowing Midi Dress', 'فستان ميدي منسدل',
       'Lightweight midi dress with a flattering waist and flowing skirt.', 'فستان ميدي خفيف بخصر محدد وتنورة منسدلة.',
       1599, 959, true, false, null, 0, array['1594633312681-425c7b97ccd1'], array['XS','S','M','L'], '[]'),
      ('demo-check-blazer', 'massimo-dutti', 'fashion-clothing', 'Tailored Check Wool Blazer', 'بليزر صوف مربعات بقصة مفصلة',
       'Tailored blazer in a wool blend with a subtle check, notch lapels and two-button fastening.', 'بليزر مفصل من خليط الصوف بنقشة مربعات ناعمة وياقة كلاسيكية وزرين.',
       6990, 4890, true, false, null, 5, array['1592878904946-b3cd8ae243d0'], array['46','48','50','52'], '[{"en":"Navy","ar":"كحلي","hex":"#1b2a55"}]'),
      ('demo-leather-tote', 'massimo-dutti', 'shoes-bags', 'Leather Tote Bag', 'حقيبة توت جلدية',
       'Structured tote in smooth leather with an interior zip pocket.', 'حقيبة توت جلدية متماسكة بجيب داخلي بسحاب.',
       5490, 3290, false, false, null, 8, array['1584917865442-de89df76afd3','1548036328-c9fa89d128fa'], array[]::text[], '[{"en":"Tan","ar":"بني فاتح","hex":"#b8976a"}]'),
      ('demo-training-shoe', 'nike', 'shoes-bags', 'Volt Training Shoe', 'حذاء تدريب بلون فولت',
       'Responsive cushioning and a grippy outsole for gym sessions and HIIT.', 'وسادة مرنة ونعل متين لجلسات الجيم والتمارين عالية الشدة.',
       4299, 2579, true, false, 48, 1, array['1606107557195-0e29a4b5b4aa'], array['40','41','42','43','44','45'], '[{"en":"Volt","ar":"أخضر فوسفوري","hex":"#c7f000"}]'),
      ('demo-red-running-shoe', 'nike', 'sports', 'Everyday Running Shoe', 'حذاء جري يومي',
       'Lightweight runner with breathable mesh upper for daily miles.', 'حذاء جري خفيف بجزء علوي شبكي يسمح بمرور الهواء.',
       3799, 2849, false, false, null, 10, array['1542291026-7eec264c27ff'], array['39','40','41','42','43','44'], '[{"en":"Red","ar":"أحمر","hex":"#d62d2d"}]'),
      ('demo-retro-runner', 'adidas', 'shoes-bags', 'Retro Runner Sneakers', 'حذاء رياضي ريترو',
       'Retro-inspired runner with suede overlays and a cushioned midsole.', 'حذاء مستوحى من الطراز الكلاسيكي بطبقات من الشامواه ونعل مريح.',
       3999, 1999, true, false, null, 2, array['1560769629-975ec94e6a86'], array['38','39','40','41','42','43'], '[]'),
      ('demo-essentials-tee', 'adidas', 'sports', 'Essentials Training Tee', 'تيشيرت تدريب أساسي',
       'Soft, moisture-managing tee for training and everyday wear.', 'تيشيرت ناعم يمتص الرطوبة للتمارين والاستخدام اليومي.',
       899, 629, false, false, null, 12, array['1618354691373-d851c5c3a990'], array['S','M','L','XL'], '[{"en":"Black","ar":"أسود","hex":"#111111"}]'),
      ('demo-wireless-headphones', null, 'electronics', 'Wireless Over-Ear Headphones', 'سماعات لاسلكية فوق الأذن',
       'Over-ear Bluetooth headphones with 30-hour battery life and plush ear cushions.', 'سماعات بلوتوث فوق الأذن ببطارية تدوم ٣٠ ساعة ووسائد مريحة.',
       2999, 1799, true, true, null, 3, array['1505740420928-5e560c06d30e'], array[]::text[], '[{"en":"Sand","ar":"رملي","hex":"#d9c6a5"}]'),
      ('demo-analog-watch', null, 'fashion-clothing', 'Minimal Analog Watch', 'ساعة أنالوج بتصميم بسيط',
       'Clean dial, stainless case and leather strap.', 'ميناء بسيط وهيكل من الستانلس ستيل وسوار جلدي.',
       2499, 1499, false, true, null, 9, array['1523275335684-37898b6baf30'], array[]::text[], '[]'),
      ('demo-velvet-sofa', null, 'home-furniture', 'Velvet Three-Seater Sofa', 'كنبة مخمل بثلاثة مقاعد',
       'Mid-century inspired sofa upholstered in soft velvet with solid wood legs.', 'كنبة مستوحاة من تصاميم منتصف القرن مكسوة بالمخمل الناعم بأرجل من الخشب الصلب.',
       24999, 17499, false, true, null, 4, array['1555041469-a586c61ea9bc','1586023492125-27b2c045efd7'], array[]::text[], '[]'),
      ('demo-skincare-set', null, 'makeup-beauty', 'Botanical Skincare Set', 'مجموعة العناية بالبشرة النباتية',
       'Cleanser, serum and moisturiser made with botanical extracts.', 'غسول وسيروم ومرطب بمستخلصات نباتية.',
       1899, 1139, true, true, 20, 0, array['1612817288484-6f916006741a'], array[]::text[], '[]'),
      ('demo-polarized-sunglasses', null, 'fashion-clothing', 'Polarized Classic Sunglasses', 'نظارة شمسية كلاسيكية مستقطبة',
       'Timeless frame with polarized lenses and UV400 protection.', 'إطار كلاسيكي بعدسات مستقطبة وحماية UV400.',
       1299, 649, false, true, null, 7, array['1572635196237-14b3f281503f'], array[]::text[], '[]'),
      ('demo-toy-car-set', null, 'kids-toys', 'Collectible Toy Car Set', 'مجموعة سيارات ألعاب للجمع',
       'A colourful set of die-cast style toy cars for young collectors.', 'مجموعة ملونة من سيارات الألعاب لهواة الجمع الصغار.',
       799, 519, false, true, null, 11, array['1558060370-d644479cb6f7'], array[]::text[], '[]'),
      ('demo-expired-tote', null, 'shoes-bags', 'Canvas Shopper Tote (expired example)', 'حقيبة تسوق قماشية (مثال لعرض منتهي)',
       'An example of how an expired deal is handled.', 'مثال لطريقة التعامل مع العرض المنتهي.',
       499, 299, false, true, -24, 14, array['1544816155-12df9643f363'], array[]::text[], '[]')
    ) as t(slug, brand, category, name_en, name_ar, desc_en, desc_ar, original, discounted, featured, own, expires_h, age_days, images, sizes, colors)
  loop
    insert into public.products (
      slug, brand_id, category_id, name_en, name_ar, description_en, description_ar,
      currency, original_price, discounted_price, is_featured, is_own_product,
      deal_expires_at, product_source_url, product_destination_url,
      source_type, sync_metadata, created_at)
    values (
      r.slug,
      (select id from public.brands where slug = r.brand),
      (select id from public.categories where slug = r.category),
      r.name_en, r.name_ar, r.desc_en, r.desc_ar,
      'EGP', r.original, r.discounted, r.featured, r.own,
      case when r.expires_h is null then null else now() + make_interval(hours => r.expires_h) end,
      null,
      (select website_url from public.brands where slug = r.brand),
      'manual', '{"demo": true}'::jsonb,
      now() - make_interval(days => r.age_days))
    returning id into pid;

    i := 0;
    foreach img in array r.images loop
      insert into public.product_images (product_id, url, sort_order)
      values (pid, 'https://images.unsplash.com/photo-' || img || '?w=1200&q=80', i);
      i := i + 1;
    end loop;

    i := 0;
    foreach img in array r.sizes loop
      insert into public.product_sizes (product_id, label, sort_order) values (pid, img, i);
      i := i + 1;
    end loop;

    insert into public.product_colors (product_id, name_en, name_ar, hex, sort_order)
    select pid, c->>'en', c->>'ar', c->>'hex', (ord - 1)::int
      from jsonb_array_elements(r.colors::jsonb) with ordinality as x(c, ord);
  end loop;

  perform public.expire_deals();
end $$;
