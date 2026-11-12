import { cn } from '../../lib/utils';
import Breadcrumbs from './Breadcrumbs';

export default function PageHero({ eyebrow, title, subtitle, crumbs, children, className }) {
  return (
    <section className={cn('border-b border-ink-100/60 bg-gradient-to-b from-cream-200/70 to-cream-50', className)}>
      <div className="container py-8 sm:py-12">
        {crumbs && <Breadcrumbs items={crumbs} />}
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-3xl leading-tight text-ink-800 sm:text-[2.6rem]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-ink-400 sm:text-base">{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}
