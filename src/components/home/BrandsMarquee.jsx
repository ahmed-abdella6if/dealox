import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nProvider';
import { useBrands } from '../../hooks/useCatalog';
import BrandLogo from '../product/BrandLogo';

const MIN_ITEMS_PER_GROUP = 12; // keeps one group wider than the screen even with few brands
const SECONDS_PER_ITEM = 3.2; // constant speed regardless of how many brands exist

/**
 * Continuously scrolling strip of every active brand (fetched from Supabase —
 * new brands added in the admin appear automatically). Two identical groups
 * are translated by -50% so the loop is seamless.
 */
export default function BrandsMarquee() {
  const { pick, t } = useI18n();
  const { data: brands = [], isLoading } = useBrands();

  if (isLoading) {
    return (
      <div className="flex h-16 items-center gap-12 overflow-hidden px-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="skeleton h-6 w-24 shrink-0" />
        ))}
      </div>
    );
  }
  if (!brands.length) return null;

  // Repeat the list so a single group fills the viewport.
  const repeats = Math.max(1, Math.ceil(MIN_ITEMS_PER_GROUP / brands.length));
  const group = Array.from({ length: repeats }, () => brands).flat();
  const duration = `${Math.round(group.length * SECONDS_PER_ITEM)}s`;

  const renderGroup = (clone) => (
    <ul className="flex shrink-0 items-center" aria-hidden={clone || undefined} {...(clone ? { 'data-clone': '' } : {})}>
      {group.map((b, i) => {
        // Only the first occurrence of each brand is focusable / announced.
        const duplicate = clone || i >= brands.length;
        return (
          <li key={`${b.id}-${i}`} className="shrink-0" {...(duplicate && !clone ? { 'data-clone': '' } : {})}>
            <Link
              to={`/brands/${b.slug}`}
              tabIndex={duplicate ? -1 : undefined}
              aria-hidden={duplicate || undefined}
              className="group mx-3 flex h-16 min-w-[8.5rem] items-center justify-center rounded-2xl px-6 transition duration-300 hover:bg-white hover:shadow-card sm:mx-4"
              title={pick(b, 'name')}
            >
              <span className="flex h-8 items-center opacity-60 grayscale transition duration-300 group-hover:opacity-100 group-hover:grayscale-0">
                <BrandLogo brand={b} className="h-8 w-auto max-w-[8rem]" textClassName="whitespace-nowrap text-xl" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label={t('nav.brands')} className="marquee overflow-hidden" dir="ltr">
      <div className="marquee-track" style={{ '--marquee-duration': duration }}>
        {renderGroup(false)}
        {renderGroup(true)}
      </div>
    </nav>
  );
}
