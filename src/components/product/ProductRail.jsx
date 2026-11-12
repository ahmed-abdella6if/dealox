import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import ProductCard from './ProductCard';
import { ProductCardSkeleton } from '../ui/States';

/** Horizontal, swipeable product row with arrow controls on desktop. */
export default function ProductRail({ items = [], loading }) {
  const ref = useRef(null);
  const { isRTL } = useI18n();
  const scroll = (dir) => {
    const el = ref.current;
    if (!el) return;
    const amount = el.clientWidth * 0.85 * dir * (isRTL ? -1 : 1);
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };
  const cards = loading ? Array.from({ length: 5 }) : items;
  return (
    <div className="relative">
      <div ref={ref} className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 sm:gap-5">
        {cards.map((p, i) => (
          <div key={p?.id ?? i} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23%] xl:w-[19%]">
            {loading ? <ProductCardSkeleton /> : <ProductCard product={p} />}
          </div>
        ))}
      </div>
      {!loading && items.length > 4 && (
        <>
          <button
            type="button"
            onClick={() => scroll(-1)}
            className="absolute -start-4 top-[38%] hidden h-11 w-11 place-items-center rounded-full bg-white text-ink-700 shadow-lift ring-1 ring-ink-100 transition hover:bg-ink-700 hover:text-white lg:grid"
            aria-label="Previous"
          >
            <ChevronLeft className="flip-rtl h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            className="absolute -end-4 top-[38%] hidden h-11 w-11 place-items-center rounded-full bg-white text-ink-700 shadow-lift ring-1 ring-ink-100 transition hover:bg-ink-700 hover:text-white lg:grid"
            aria-label="Next"
          >
            <ChevronRight className="flip-rtl h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}
