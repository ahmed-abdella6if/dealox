import { useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

/** Brand logo image, or an elegant wordmark when no logo is uploaded. */
export default function BrandLogo({ brand, className, textClassName }) {
  const { pick } = useI18n();
  const [broken, setBroken] = useState(false);
  if (!brand) return null;
  const name = pick(brand, 'name');
  if (brand.logo_url && !broken) {
    return (
      <img
        src={brand.logo_url}
        alt={name}
        loading="lazy"
        onError={() => setBroken(true)}
        className={cn('max-h-full max-w-full object-contain', className)}
      />
    );
  }
  return (
    <span className={cn('font-display font-semibold tracking-tight text-ink-800', textClassName)} title={name}>
      {name}
    </span>
  );
}
