// Egypt-specific helpers for checkout.

/** Mobile numbers: 010 / 011 / 012 / 015 + 8 digits. Accepts +20, 0020, 20 prefixes, spaces and dashes. */
export function normalizeEgyptMobile(value = '') {
  const d = String(value).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)) // Arabic-Indic digits
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0)) // Eastern Arabic digits
    .replace(/\D/g, '');
  if (/^01[0125]\d{8}$/.test(d)) return d;
  if (/^201[0125]\d{8}$/.test(d)) return d.slice(1);
  if (/^00201[0125]\d{8}$/.test(d)) return d.slice(3);
  return null;
}

export const isValidEgyptMobile = (value) => normalizeEgyptMobile(value) !== null;

/** The 27 governorates (stored in English, shown in the visitor's language). */
export const GOVERNORATES = [
  ['Cairo', 'القاهرة'],
  ['Giza', 'الجيزة'],
  ['Alexandria', 'الإسكندرية'],
  ['Qalyubia', 'القليوبية'],
  ['Dakahlia', 'الدقهلية'],
  ['Sharqia', 'الشرقية'],
  ['Gharbia', 'الغربية'],
  ['Monufia', 'المنوفية'],
  ['Beheira', 'البحيرة'],
  ['Kafr El Sheikh', 'كفر الشيخ'],
  ['Damietta', 'دمياط'],
  ['Port Said', 'بورسعيد'],
  ['Ismailia', 'الإسماعيلية'],
  ['Suez', 'السويس'],
  ['Faiyum', 'الفيوم'],
  ['Beni Suef', 'بني سويف'],
  ['Minya', 'المنيا'],
  ['Asyut', 'أسيوط'],
  ['Sohag', 'سوهاج'],
  ['Qena', 'قنا'],
  ['Luxor', 'الأقصر'],
  ['Aswan', 'أسوان'],
  ['Red Sea', 'البحر الأحمر'],
  ['New Valley', 'الوادي الجديد'],
  ['Matrouh', 'مطروح'],
  ['North Sinai', 'شمال سيناء'],
  ['South Sinai', 'جنوب سيناء'],
].map(([en, ar]) => ({ en, ar }));
