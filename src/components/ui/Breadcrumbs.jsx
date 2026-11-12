import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { SITE_URL } from './Seo';

/** items: [{ label, to? }] — renders breadcrumbs + BreadcrumbList structured data. */
export default function Breadcrumbs({ items }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.label,
      ...(it.to ? { item: `${SITE_URL}${it.to}` } : {}),
    })),
  };
  return (
    <nav aria-label="Breadcrumb" className="mb-4 overflow-x-auto scrollbar-none">
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>
      <ol className="flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-400">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="flip-rtl h-3 w-3 text-ink-200" />}
            {it.to ? (
              <Link to={it.to} className="hover:text-ink-700">
                {it.label}
              </Link>
            ) : (
              <span className="max-w-[16rem] truncate font-medium text-ink-600">{it.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
