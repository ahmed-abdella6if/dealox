import { Gift, PartyPopper } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { offerLabel, unitsToNextSet } from '../../lib/offers';
import { cn } from '../../lib/utils';

/** Small "Buy 1 Get 1 Free" pill. */
export function OfferBadge({ offer, className, size = 'sm' }) {
  const { t, pick } = useI18n();
  if (!offer) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-deal-500 font-bold text-white shadow-sm',
        size === 'lg' ? 'px-3 py-1.5 text-sm' : 'px-2 py-1 text-[10px] uppercase tracking-wide',
        className,
      )}
    >
      <Gift className={size === 'lg' ? 'h-4 w-4' : 'h-3 w-3'} />
      {offerLabel(offer, t, pick)}
    </span>
  );
}

/** Under the cart / checkout summary: what was applied, and how many more units unlock the next set. */
export function CartOfferHints({ quote, currency }) {
  const { t, pick, formatPrice } = useI18n();
  if (!quote?.offers?.length) return null;
  return (
    <ul className="space-y-2">
      {quote.offers.map((o) => {
        const missing = unitsToNextSet(o, Number(o.units) || 0);
        const discount = Number(o.discount) || 0;
        return (
          <li key={o.id} className="rounded-xl bg-deal-50 px-3 py-2 text-xs text-deal-700 ring-1 ring-deal-100">
            <p className="flex items-center gap-1.5 font-semibold">
              {discount > 0 ? <PartyPopper className="h-3.5 w-3.5" /> : <Gift className="h-3.5 w-3.5" />}
              {offerLabel(o, t, pick)}
              {discount > 0 && <span className="ms-auto">−{formatPrice(discount, currency)}</span>}
            </p>
            {missing > 0 && <p className="mt-0.5">{t(discount > 0 ? 'offers.addMoreAgain' : 'offers.addMore', { n: missing })}</p>}
          </li>
        );
      })}
    </ul>
  );
}
