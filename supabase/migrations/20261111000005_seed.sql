-- =============================================================================
-- dealox · 05 · INITIAL DATA
-- Initial categories, starter brands and homepage promotions.
-- Everything here is ordinary data: edit or delete it from the Admin Dashboard.
-- Re-running is safe (on conflict do nothing).
-- =============================================================================

insert into public.categories (slug, name_en, name_ar, description_en, description_ar, icon, image_url, sort_order) values
  ('fashion-clothing', 'Fashion & Clothing', 'الأزياء والملابس',
   'The best markdowns on clothing from the brands you love.', 'أفضل التخفيضات على الملابس من علاماتك المفضلة.',
   'shirt', 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=1200&q=80', 1),
  ('shoes-bags', 'Shoes & Bags', 'الأحذية والحقائب',
   'Sneakers, heels, handbags and more — on sale.', 'أحذية رياضية وكلاسيكية وحقائب وأكثر بأسعار مخفضة.',
   'shopping-bag', 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=1200&q=80', 2),
  ('makeup-beauty', 'Makeup & Beauty', 'المكياج والجمال',
   'Beauty, skincare and fragrance deals.', 'عروض على المكياج والعناية بالبشرة والعطور.',
   'sparkles', 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=1200&q=80', 3),
  ('electronics', 'Electronics', 'الإلكترونيات',
   'Gadgets, audio and smart devices for less.', 'أجهزة وسماعات وأجهزة ذكية بأسعار أقل.',
   'smartphone', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=1200&q=80', 4),
  ('home-furniture', 'Home & Furniture', 'المنزل والأثاث',
   'Furniture, decor and home essentials.', 'أثاث وديكور ومستلزمات المنزل.',
   'sofa', 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1200&q=80', 5),
  ('kids-toys', 'Kids & Toys', 'الأطفال والألعاب',
   'Clothing, toys and gifts for little ones.', 'ملابس وألعاب وهدايا للصغار.',
   'baby', 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=1200&q=80', 6),
  ('sports', 'Sports', 'الرياضة',
   'Activewear, running shoes and gear.', 'ملابس وأحذية ومعدات رياضية.',
   'dumbbell', 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=1200&q=80', 7)
on conflict (slug) do nothing;

insert into public.brands (slug, name_en, name_ar, description_en, description_ar, website_url, domains, is_featured, sort_order) values
  ('zara', 'Zara', 'زارا', 'Spanish fashion house known for fast, trend-led collections.', 'دار أزياء إسبانية معروفة بمجموعاتها العصرية السريعة.', 'https://www.zara.com', '{zara.com}', true, 1),
  ('h-m', 'H&M', 'اتش آند ام', 'Swedish fashion for everyone — at the best price.', 'أزياء سويدية للجميع بأفضل سعر.', 'https://www2.hm.com', '{hm.com,www2.hm.com}', true, 2),
  ('pull-bear', 'Pull&Bear', 'بول آند بير', 'Casual, youthful streetwear and denim.', 'أزياء شبابية كاجوال وملابس جينز.', 'https://www.pullandbear.com', '{pullandbear.com}', true, 3),
  ('bershka', 'Bershka', 'بيرشكا', 'Trend-forward fashion, footwear and accessories.', 'أزياء وأحذية وإكسسوارات بأحدث الصيحات.', 'https://www.bershka.com', '{bershka.com}', true, 4),
  ('stradivarius', 'Stradivarius', 'ستراديفاريوس', 'Feminine fashion with a modern edge.', 'أزياء نسائية بلمسة عصرية.', 'https://www.stradivarius.com', '{stradivarius.com}', true, 5),
  ('massimo-dutti', 'Massimo Dutti', 'ماسيمو دوتي', 'Timeless, elevated essentials.', 'قطع أساسية راقية لا تبطل موضتها.', 'https://www.massimodutti.com', '{massimodutti.com}', true, 6),
  ('nike', 'Nike', 'نايكي', 'Sportswear, sneakers and performance gear.', 'ملابس وأحذية ومعدات رياضية.', 'https://www.nike.com', '{nike.com}', true, 7),
  ('adidas', 'Adidas', 'أديداس', 'Iconic three-stripe sportswear and sneakers.', 'ملابس وأحذية رياضية بالخطوط الثلاثة الشهيرة.', 'https://www.adidas.com', '{adidas.com}', true, 8)
on conflict (slug) do nothing;

insert into public.promotions (placement, eyebrow_en, eyebrow_ar, title_en, title_ar, subtitle_en, subtitle_ar,
                               cta_label_en, cta_label_ar, link_url, image_url, sort_order)
select * from (values
  ('hero', 'White Friday Edit', 'تشكيلة الجمعة البيضاء',
   'The season''s biggest markdowns, all in one place', 'أكبر تخفيضات الموسم في مكان واحد',
   'Hand-picked deals from the brands you love, verified and updated daily.', 'عروض مختارة بعناية من علاماتك المفضلة، يتم تحديثها يومياً.',
   'Shop the edit', 'تسوق الآن', '/best-discounts', 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1800&q=80', 1),
  ('hero', 'New this week', 'جديد هذا الأسبوع',
   'Fresh drops from Zara, H&M, Nike & more', 'أحدث العروض من زارا واتش آند ام ونايكي والمزيد',
   'Be first to the newest price cuts before sizes sell out.', 'كن أول من يحصل على أحدث التخفيضات قبل نفاد المقاسات.',
   'See new deals', 'شاهد العروض الجديدة', '/new', 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1800&q=80', 2),
  ('hero', 'Sneaker week', 'أسبوع الأحذية الرياضية',
   'Step up for less', 'خطوتك القادمة بسعر أقل',
   'Running, lifestyle and court classics with serious savings.', 'أحذية الجري والكاجوال الكلاسيكية بتوفير حقيقي.',
   'Shop sneakers', 'تسوق الأحذية', '/categories/shoes-bags', 'https://images.unsplash.com/photo-1556906781-9a412961c28c?w=1800&q=80', 3),
  ('seasonal', 'Winter 2026', 'شتاء ٢٠٢٦',
   'Layer up: coats & knits', 'دفء الشتاء: معاطف وتريكو',
   'Outerwear deals for the cold months.', 'عروض الملابس الخارجية للأشهر الباردة.',
   'Explore', 'استكشف', '/categories/fashion-clothing', 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=1400&q=80', 1),
  ('seasonal', 'Gift guide', 'دليل الهدايا',
   'Gifts they''ll actually love', 'هدايا ستنال إعجابهم',
   'Beauty, tech and accessories under budget.', 'جمال وتقنية وإكسسوارات بميزانية مناسبة.',
   'Find a gift', 'اعثر على هدية', '/categories/makeup-beauty', 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?w=1400&q=80', 2)
) as v(placement, eyebrow_en, eyebrow_ar, title_en, title_ar, subtitle_en, subtitle_ar, cta_label_en, cta_label_ar, link_url, image_url, sort_order)
where not exists (select 1 from public.promotions);
