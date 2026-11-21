import { useI18n } from '../../i18n/I18nProvider';

/**
 * "Color: Red · Size: M". Accepts a cart color object ({ name_en, name_ar, hex })
 * or order-item snapshot fields (colorEn / colorAr). Renders nothing when empty.
 */
export default function VariantText({ color, colorEn, colorAr, size, className }) {
  const { t, pick } = useI18n();
  const c = color || (colorEn ? { name_en: colorEn, name_ar: colorAr } : null);
  if (!c && !size) return null;
  return (
    <p className={className}>
      {c && (
        <span className="inline-flex items-center gap-1">
          {c.hex && <span className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-ink-200" style={{ background: c.hex }} />}
          {t('product.colorLabel')}: {pick(c, 'name')}
        </span>
      )}
      {c && size && <span className="mx-1.5 text-ink-300">·</span>}
      {size && (
        <span>
          {t('product.sizeLabel')}: <span dir="ltr">{size}</span>
        </span>
      )}
    </p>
  );
}
