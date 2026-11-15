// General-purpose site policies for dealox (English + Arabic).
// Plain, general wording — have them reviewed by a legal professional before relying on them.

export const LEGAL_UPDATED = '2026-11-15';

export const LEGAL_PAGES = {
  privacy: {
    path: '/privacy',
    en: {
      title: 'Privacy Policy',
      intro: 'This policy explains what information dealox collects when you use the website, why we collect it, and the choices you have.',
      sections: [
        {
          h: 'Who we are',
          p: ['dealox is a deals discovery website. We show offers and discounts from different brands and stores and link you to the retailer’s own website to buy. We also sell a selection of our own products (marked “Sold by dealox”), delivered in Egypt with cash on delivery. We do not process card payments.'],
        },
        {
          h: 'Information we collect',
          p: [
            'You can browse dealox without creating an account. We collect only limited information:',
            '• Usage information: pages and products you view and the “Shop now” links you click, recorded with a random anonymous identifier stored in your browser. It is used to count views and clicks and to show popular deals. It does not identify you personally.',
            '• Abuse prevention: to stop fake views and clicks, we combine your network (IP) address with a secret value and the current date and keep only the resulting one-way code — never the address itself. The code changes every day and is deleted after 48 hours.',
            '• Preferences: your chosen language is saved in your browser.',
            '• Newsletter: if you subscribe, we store your email address and preferred language so we can send you deals.',
            '• Orders: when you buy a product sold by dealox, we store your name, mobile number, delivery address, optional email and the order details, to deliver the order and contact you about it.',
            '• Returns: if you request a return or exchange, we store your request, reason and any photos you upload. Photos are private and visible only to our team.',
            '• Analytics: if enabled, we use Google Analytics to understand how the site is used. Google may set its own cookies; please see Google’s privacy policy for details.',
          ],
        },
        {
          h: 'How we use information',
          p: ['We use this information to operate and improve the website, show relevant and popular deals, send newsletters you asked for, measure performance, and keep the service secure. We do not sell your personal information.'],
        },
        {
          h: 'Retailer websites',
          p: ['When you click a link to a retailer, you leave dealox. The retailer’s own privacy policy and terms apply to anything you do on their website, including purchases. Some links are affiliate links, which may let the retailer or an affiliate network know that you arrived from dealox.'],
        },
        {
          h: 'Storage and security',
          p: ['Information is stored with trusted service providers (such as our hosting and database providers) using reasonable security measures. No method of transmission or storage is completely secure, but we work to protect the information we hold.'],
        },
        {
          h: 'Your choices',
          p: [
            'You can clear your browser storage at any time to remove the anonymous identifier and saved preferences, and you can block cookies in your browser settings.',
            'You can unsubscribe from the newsletter at any time, or contact us to ask us to delete your email address.',
          ],
        },
        {
          h: 'Children',
          p: ['dealox is not directed at children, and we do not knowingly collect personal information from children.'],
        },
        {
          h: 'Changes to this policy',
          p: ['We may update this policy from time to time. The date at the top of this page shows when it was last updated.'],
        },
        {
          h: 'Contact',
          p: ['If you have questions about this policy, please contact us through the channels listed on our Contact page.'],
        },
      ],
    },
    ar: {
      title: 'سياسة الخصوصية',
      intro: 'توضح هذه السياسة المعلومات التي يجمعها ديلوكس عند استخدامك للموقع، وسبب جمعها، والخيارات المتاحة لك.',
      sections: [
        {
          h: 'من نحن',
          p: ['ديلوكس موقع لاكتشاف العروض. نعرض عروضاً وخصومات من علامات تجارية ومتاجر مختلفة، ونوجهك إلى موقع المتجر نفسه لإتمام الشراء. كما نبيع مجموعة من منتجاتنا الخاصة (المميزة بعبارة «يُباع بواسطة ديلوكس») مع التوصيل داخل مصر والدفع عند الاستلام. نحن لا نعالج مدفوعات البطاقات.'],
        },
        {
          h: 'المعلومات التي نجمعها',
          p: [
            'يمكنك تصفح ديلوكس دون إنشاء حساب. نجمع معلومات محدودة فقط:',
            '• معلومات الاستخدام: الصفحات والمنتجات التي تشاهدها وروابط «تسوق الآن» التي تضغط عليها، وتُسجَّل بمعرّف عشوائي مجهول يُحفظ في متصفحك. نستخدمها لحساب المشاهدات والنقرات وعرض العروض الأكثر رواجاً، ولا تحدد هويتك الشخصية.',
            '• منع إساءة الاستخدام: لمنع المشاهدات والنقرات المزيفة، نجمع عنوان شبكتك (IP) مع قيمة سرية وتاريخ اليوم ونحتفظ فقط بالرمز أحادي الاتجاه الناتج — وليس العنوان نفسه. يتغير هذا الرمز يومياً ويُحذف بعد 48 ساعة.',
            '• التفضيلات: تُحفظ اللغة التي تختارها في متصفحك.',
            '• النشرة البريدية: عند اشتراكك نحفظ بريدك الإلكتروني ولغتك المفضلة لإرسال العروض إليك.',
            '• الطلبات: عند شراء منتج يبيعه ديلوكس نحفظ اسمك ورقم موبايلك وعنوان التوصيل وبريدك الإلكتروني (اختياري) وتفاصيل الطلب، لتوصيل الطلب والتواصل معك بشأنه.',
            '• الاسترجاع: عند طلب استرجاع أو استبدال نحفظ طلبك وسببه وأي صور ترفعها. الصور خاصة ولا يراها إلا فريقنا.',
            '• التحليلات: عند تفعيلها نستخدم Google Analytics لفهم طريقة استخدام الموقع، وقد تضع Google ملفات تعريف الارتباط الخاصة بها؛ يُرجى مراجعة سياسة خصوصية Google لمزيد من التفاصيل.',
          ],
        },
        {
          h: 'كيف نستخدم المعلومات',
          p: ['نستخدم هذه المعلومات لتشغيل الموقع وتحسينه، وعرض العروض المناسبة والأكثر رواجاً، وإرسال النشرات التي طلبتها، وقياس الأداء، والحفاظ على أمان الخدمة. نحن لا نبيع معلوماتك الشخصية.'],
        },
        {
          h: 'مواقع المتاجر',
          p: ['عند الضغط على رابط متجر فإنك تغادر ديلوكس، وتسري سياسة الخصوصية والشروط الخاصة بالمتجر على كل ما تقوم به في موقعه بما في ذلك عمليات الشراء. بعض الروابط روابط تسويق بالعمولة، وقد تُعلِم المتجر أو شبكة التسويق بأنك وصلت عبر ديلوكس.'],
        },
        {
          h: 'التخزين والأمان',
          p: ['تُحفظ المعلومات لدى مزودي خدمات موثوقين (مثل مزودي الاستضافة وقواعد البيانات) باستخدام إجراءات أمان معقولة. لا توجد وسيلة نقل أو تخزين آمنة تماماً، لكننا نعمل على حماية المعلومات التي لدينا.'],
        },
        {
          h: 'خياراتك',
          p: [
            'يمكنك مسح بيانات المتصفح في أي وقت لإزالة المعرّف المجهول والتفضيلات المحفوظة، كما يمكنك حظر ملفات تعريف الارتباط من إعدادات المتصفح.',
            'يمكنك إلغاء الاشتراك في النشرة البريدية في أي وقت، أو التواصل معنا لطلب حذف بريدك الإلكتروني.',
          ],
        },
        {
          h: 'الأطفال',
          p: ['ديلوكس غير موجّه للأطفال، ولا نجمع عن قصد معلومات شخصية من الأطفال.'],
        },
        {
          h: 'التغييرات على هذه السياسة',
          p: ['قد نحدّث هذه السياسة من وقت لآخر، ويوضح التاريخ في أعلى الصفحة آخر تحديث لها.'],
        },
        {
          h: 'التواصل',
          p: ['إذا كانت لديك أسئلة حول هذه السياسة، يُرجى التواصل معنا عبر القنوات المذكورة في صفحة «تواصل معنا».'],
        },
      ],
    },
  },

  terms: {
    path: '/terms',
    en: {
      title: 'Terms of Use',
      intro: 'By using dealox you agree to these terms. If you do not agree, please do not use the website.',
      sections: [
        {
          h: 'About the service',
          p: ['dealox helps you discover deals and discounts from different brands and stores. Purchases of partner deals are made on the retailer’s own website, under the retailer’s terms, and dealox is not a party to those purchases, deliveries, returns or refunds. Products marked “Sold by dealox” are sold and delivered by dealox and are covered by our Return, Refund & Exchange Policy.'],
        },
        {
          h: 'Prices and availability',
          p: ['We work to keep deals accurate and up to date, but prices, discounts, sizes, stock and expiry dates are set by the retailers and can change at any time without notice. Always check the final price and details on the retailer’s website before buying.'],
        },
        {
          h: 'Third-party websites',
          p: ['dealox links to websites we do not own or control. We are not responsible for their content, products, services or policies.'],
        },
        {
          h: 'Brands and content',
          p: ['Brand names, logos, product names and product images belong to their respective owners and are shown only to identify the products and offers. The dealox name, logo and website design belong to dealox.'],
        },
        {
          h: 'Acceptable use',
          p: ['Please do not misuse the website: for example, do not attempt to disrupt it, gain unauthorised access, or copy its content in bulk by automated means.'],
        },
        {
          h: 'Disclaimer',
          p: ['The website is provided “as is”. To the extent permitted by law, dealox is not liable for any loss arising from your use of the website or from purchases made on retailer websites.'],
        },
        {
          h: 'Changes',
          p: ['We may update these terms or change the website at any time. Continued use of the website means you accept the updated terms.'],
        },
        {
          h: 'Contact',
          p: ['Questions about these terms? Please reach us through our Contact page.'],
        },
      ],
    },
    ar: {
      title: 'شروط الاستخدام',
      intro: 'باستخدامك لديلوكس فإنك توافق على هذه الشروط. إذا لم توافق عليها، يُرجى عدم استخدام الموقع.',
      sections: [
        {
          h: 'عن الخدمة',
          p: ['يساعدك ديلوكس على اكتشاف العروض والخصومات من علامات تجارية ومتاجر مختلفة. تتم عمليات شراء عروض المتاجر الشريكة على موقع المتجر نفسه ووفق شروطه، وديلوكس ليس طرفاً في عمليات الشراء أو التوصيل أو الإرجاع أو الاسترداد الخاصة بها. أما المنتجات المميزة بعبارة «يُباع بواسطة ديلوكس» فيبيعها ديلوكس ويوصلها بنفسه، وتخضع لسياسة الاسترجاع والاسترداد والاستبدال الخاصة بنا.'],
        },
        {
          h: 'الأسعار والتوفر',
          p: ['نحرص على أن تكون العروض دقيقة ومحدّثة، لكن الأسعار والخصومات والمقاسات والمخزون وتواريخ الانتهاء يحددها المتجر وقد تتغير في أي وقت دون إشعار. تأكد دائماً من السعر النهائي والتفاصيل على موقع المتجر قبل الشراء.'],
        },
        {
          h: 'المواقع الخارجية',
          p: ['يحتوي ديلوكس على روابط لمواقع لا نملكها ولا نتحكم بها، ولسنا مسؤولين عن محتواها أو منتجاتها أو خدماتها أو سياساتها.'],
        },
        {
          h: 'العلامات التجارية والمحتوى',
          p: ['أسماء العلامات التجارية والشعارات وأسماء المنتجات وصورها مملوكة لأصحابها، وتُعرض فقط للتعريف بالمنتجات والعروض. اسم ديلوكس وشعاره وتصميم الموقع مملوكة لديلوكس.'],
        },
        {
          h: 'الاستخدام المقبول',
          p: ['يُرجى عدم إساءة استخدام الموقع، مثل محاولة تعطيله أو الوصول غير المصرح به أو نسخ محتواه بكميات كبيرة بوسائل آلية.'],
        },
        {
          h: 'إخلاء المسؤولية',
          p: ['يُقدَّم الموقع «كما هو». وفي حدود ما يسمح به القانون، لا يتحمل ديلوكس المسؤولية عن أي خسارة ناتجة عن استخدامك للموقع أو عن عمليات الشراء التي تتم على مواقع المتاجر.'],
        },
        {
          h: 'التغييرات',
          p: ['قد نحدّث هذه الشروط أو نغيّر الموقع في أي وقت، واستمرارك في استخدام الموقع يعني موافقتك على الشروط المحدّثة.'],
        },
        {
          h: 'التواصل',
          p: ['لديك أسئلة حول هذه الشروط؟ تواصل معنا عبر صفحة «تواصل معنا».'],
        },
      ],
    },
  },

  affiliate: {
    path: '/affiliate-disclosure',
    en: {
      title: 'Affiliate Disclosure',
      intro: 'dealox is free to use. To keep it that way, some of the links on our website are affiliate links.',
      sections: [
        {
          h: 'What this means',
          p: ['When you click an affiliate link and make a purchase on the retailer’s website, we may earn a small commission from the retailer or an affiliate network.'],
        },
        {
          h: 'No extra cost to you',
          p: ['Commissions are paid by the retailer. You pay the same price whether or not you use our link.'],
        },
        {
          h: 'Our independence',
          p: ['Commissions do not change the prices we show. We aim to feature deals based on their value to shoppers, and not every deal on dealox is an affiliate link.'],
        },
        {
          h: 'Questions',
          p: ['If you have any questions about how we work with retailers, please contact us.'],
        },
      ],
    },
    ar: {
      title: 'الإفصاح عن التسويق بالعمولة',
      intro: 'استخدام ديلوكس مجاني، ولكي يبقى كذلك فإن بعض الروابط على موقعنا روابط تسويق بالعمولة.',
      sections: [
        {
          h: 'ماذا يعني ذلك',
          p: ['عند الضغط على رابط تسويق بالعمولة وإتمام عملية شراء على موقع المتجر، قد نحصل على عمولة صغيرة من المتجر أو من شبكة التسويق.'],
        },
        {
          h: 'دون أي تكلفة إضافية عليك',
          p: ['يدفع المتجر العمولة، وتدفع أنت السعر نفسه سواء استخدمت رابطنا أم لا.'],
        },
        {
          h: 'استقلاليتنا',
          p: ['لا تؤثر العمولات على الأسعار التي نعرضها. نحرص على اختيار العروض بناءً على قيمتها للمتسوقين، وليست كل العروض على ديلوكس روابط تسويق بالعمولة.'],
        },
        {
          h: 'أسئلة',
          p: ['إذا كانت لديك أي أسئلة حول طريقة عملنا مع المتاجر، يُرجى التواصل معنا.'],
        },
      ],
    },
  },

  returns: {
    path: '/returns-policy',
    en: {
      title: 'Return, Refund & Exchange Policy',
      intro: 'At DEALOX, customer satisfaction is our priority. We are committed to providing a transparent and reliable shopping experience. This policy applies to products sold and delivered by DEALOX (marked “Sold by dealox”). Products bought on a partner store’s website through our links follow that store’s own return policy.',
      sections: [
        {
          h: '1. Returns',
          p: ['Customers have the right to return purchased products within 14 days of receiving their order, without providing a reason, subject to the exceptions provided by Egyptian Consumer Protection Law No. 181 of 2018.'],
        },
        {
          h: '2. Defective or Incorrect Products',
          p: ['If a product is defective, damaged, or does not match its advertised specifications, customers have the right to request a return, replacement, or refund within the legally applicable period, including 30 days from receipt for defective or non-conforming products.'],
        },
        {
          h: '3. Exchanges',
          p: ['Customers may request an exchange subject to product availability and applicable legal provisions.'],
        },
        {
          h: '4. Refunds',
          p: ['Approved refunds will be processed through the original payment method, unless another method is agreed upon with the customer, within the applicable legal timeframe.'],
        },
        {
          h: '5. Return Shipping',
          p: [
            'Return shipping costs will be determined according to applicable Egyptian consumer protection laws.',
            'In cases involving defective, damaged, or incorrectly supplied products, DEALOX will bear the applicable return shipping costs.',
          ],
        },
        {
          h: '6. How to Request a Return',
          p: [
            'Submit your request online on the “Request a return” page using your order number and the mobile number you ordered with, or contact DEALOX customer service and provide:',
            '• Order number.',
            '• Product name.',
            '• Reason for return or exchange.',
            '• Supporting photos when relevant.',
          ],
        },
        {
          h: '7. Legal Compliance',
          p: ['This policy is governed by the Egyptian Consumer Protection Law No. 181 of 2018 and its Executive Regulations. Nothing in this policy limits the customer’s statutory rights.'],
        },
      ],
    },
    ar: {
      title: 'سياسة الاسترجاع والاسترداد والاستبدال',
      intro: 'في DEALOX رضا عملائنا من أولوياتنا، ونحرص على توفير تجربة تسوق موثوقة وواضحة. تنطبق هذه السياسة على المنتجات التي تبيعها DEALOX وتوصلها بنفسها (المميزة بعبارة «يُباع بواسطة ديلوكس»). أما المنتجات التي تُشترى من موقع متجر شريك عبر روابطنا فتخضع لسياسة الاسترجاع الخاصة بذلك المتجر.',
      sections: [
        {
          h: '1. الاسترجاع',
          p: ['يحق للعميل استرجاع المنتجات خلال 14 يومًا من تاريخ استلام الطلب دون إبداء أسباب، مع مراعاة الاستثناءات القانونية.'],
        },
        {
          h: '2. المنتجات المعيبة أو غير المطابقة',
          p: ['في حالة استلام منتج به عيب أو تلف أو غير مطابق للمواصفات المعلنة، يحق للعميل طلب الاستبدال أو الاسترجاع أو استرداد المبلغ وفقًا للقانون، بما في ذلك مدة 30 يومًا للمنتجات المعيبة أو غير المطابقة.'],
        },
        {
          h: '3. الاستبدال',
          p: ['يمكن للعميل طلب استبدال المنتج وفقًا لتوافر المنتج البديل والأحكام القانونية المنظمة.'],
        },
        {
          h: '4. استرداد الأموال',
          p: ['يتم رد المبالغ المستحقة بنفس وسيلة الدفع المستخدمة عند الشراء، ما لم يتم الاتفاق على وسيلة أخرى، ووفقًا للمدد القانونية.'],
        },
        {
          h: '5. مصاريف الشحن',
          p: ['يتم تحديد مصاريف الشحن الخاصة بالاسترجاع وفقًا لقانون حماية المستهلك المصري. وتتحمل DEALOX مصاريف إعادة شحن المنتجات المعيبة أو التالفة أو المرسلة بالخطأ.'],
        },
        {
          h: '6. كيفية طلب الاسترجاع',
          p: ['لطلب الاسترجاع أو الاستبدال، يمكنك تقديم الطلب أونلاين من صفحة «طلب استرجاع» باستخدام رقم الطلب ورقم الموبايل المستخدم في الطلب، أو التواصل مع خدمة عملاء DEALOX وتقديم رقم الطلب واسم المنتج وسبب الطلب، مع إرفاق الصور عند الحاجة.'],
        },
        {
          h: '7. الالتزام القانوني',
          p: ['تخضع هذه السياسة لقانون حماية المستهلك المصري رقم 181 لسنة 2018 ولائحته التنفيذية، ولا يجوز تفسير أي بند فيها بما ينتقص من حقوق العميل القانونية.'],
        },
      ],
    },
  },

  contact: {
    path: '/contact',
    en: {
      title: 'Contact us',
      intro: 'We’d love to hear from you — whether it’s a question, feedback, a deal we missed, or a partnership idea.',
      sections: [
        {
          h: 'Get in touch',
          p: ['The fastest way to reach us is a direct message on our social media pages below. We usually reply within a few business days.'],
        },
        {
          h: 'About orders',
          p: ['For products sold by dealox, message us with your order number, or request a return online on the “Request a return” page. For purchases made on a partner store’s website, please contact that store about delivery, returns or refunds.'],
        },
        {
          h: 'Brands and partners',
          p: ['Are you a brand or store that would like your deals featured on dealox? Send us a message and tell us a little about your offers.'],
        },
      ],
    },
    ar: {
      title: 'تواصل معنا',
      intro: 'يسعدنا تواصلك معنا، سواء كان لديك سؤال أو ملاحظة أو عرض فاتنا أو فكرة للتعاون.',
      sections: [
        {
          h: 'تواصل معنا',
          p: ['أسرع طريقة للتواصل معنا هي رسالة مباشرة عبر صفحاتنا على مواقع التواصل الاجتماعي أدناه، وعادةً نرد خلال أيام عمل قليلة.'],
        },
        {
          h: 'بخصوص الطلبات',
          p: ['للمنتجات التي يبيعها ديلوكس، راسلنا مع ذكر رقم الطلب، أو قدّم طلب استرجاع أونلاين من صفحة «طلب استرجاع». أما المشتريات التي تمت على موقع متجر شريك، فيُرجى التواصل مع ذلك المتجر بخصوص التوصيل أو الإرجاع أو الاسترداد.'],
        },
        {
          h: 'العلامات التجارية والشركاء',
          p: ['هل أنت علامة تجارية أو متجر وترغب في عرض عروضك على ديلوكس؟ أرسل لنا رسالة وأخبرنا قليلاً عن عروضك.'],
        },
      ],
    },
  },
};
