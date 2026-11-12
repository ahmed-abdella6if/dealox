import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

function PromoLink({ href, className, children }) {
  if (!href) return <span className={className}>{children}</span>;
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link to={href} className={className}>
      {children}
    </Link>
  );
}

export default function HeroCarousel({ slides = [], loading }) {
  const { pick, t } = useI18n();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  const go = useCallback((i) => setIndex((i + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), 6500);
    return () => clearInterval(id);
  }, [count, paused]);

  if (loading) return <div className="skeleton h-[420px] rounded-[28px] sm:h-[480px] lg:h-full lg:min-h-[520px]" />;

  if (!count) {
    return (
      <div className="relative flex h-[420px] flex-col justify-end overflow-hidden rounded-[28px] bg-ink-700 p-8 text-white sm:h-[480px] lg:h-full lg:min-h-[520px] lg:p-12">
        <div className="absolute -end-24 -top-24 h-80 w-80 rounded-full bg-gold-500/30 blur-3xl" />
        <p className="eyebrow text-gold-300">dealox</p>
        <h1 className="mt-3 max-w-xl font-display text-4xl leading-[1.05] sm:text-5xl">{t('brand.tagline')}</h1>
        <Link to="/deals" className="btn-gold btn-lg mt-8 w-fit">
          {t('home.heroCta')} <ArrowRight className="flip-rtl h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <section
      className="group relative h-[440px] overflow-hidden rounded-[28px] bg-ink-800 sm:h-[480px] lg:h-full lg:min-h-[520px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
    >
      {slides.map((s, i) => (
        <div
          key={s.id}
          className={cn('absolute inset-0 transition-opacity duration-700', i === index ? 'z-10 opacity-100' : 'z-0 opacity-0')}
          aria-hidden={i !== index}
        >
          {s.image_url && (
            <img
              src={s.image_url}
              alt=""
              loading={i === 0 ? 'eager' : 'lazy'}
              className={cn('h-full w-full object-cover transition-transform duration-[7000ms] ease-out', i === index ? 'scale-105' : 'scale-100')}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900/90 via-ink-900/40 to-ink-900/10 ltr:lg:bg-gradient-to-r rtl:lg:bg-gradient-to-l" />
          <div className="absolute inset-0 flex flex-col justify-end p-6 pb-16 text-white sm:p-10 sm:pb-20 lg:justify-center lg:p-14">
            {pick(s, 'eyebrow') && (
              <span className="mb-4 w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-200 ring-1 ring-white/20 backdrop-blur">
                {pick(s, 'eyebrow')}
              </span>
            )}
            {i === 0 ? (
              <h1 className="max-w-xl font-display text-[2.1rem] leading-[1.05] sm:text-5xl lg:text-[3.6rem]">{pick(s, 'title')}</h1>
            ) : (
              <h2 className="max-w-xl font-display text-[2.1rem] leading-[1.05] sm:text-5xl lg:text-[3.6rem]">{pick(s, 'title')}</h2>
            )}
            {pick(s, 'subtitle') && <p className="mt-4 max-w-md text-sm leading-relaxed text-white/75 sm:text-base">{pick(s, 'subtitle')}</p>}
            <PromoLink href={s.link_url || '/deals'} className="btn-gold btn-lg mt-7 w-fit">
              {pick(s, 'cta_label') || t('home.heroCta')}
              <ArrowRight className="flip-rtl h-4 w-4" />
            </PromoLink>
          </div>
        </div>
      ))}
      {count > 1 && (
        <div className="absolute bottom-5 start-6 z-20 flex items-center gap-3 sm:start-10 lg:start-14">
          <div className="flex gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(i)}
                className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-8 bg-gold-400' : 'w-3 bg-white/40 hover:bg-white/70')}
                aria-label={`${i + 1} / ${count}`}
                aria-current={i === index}
              />
            ))}
          </div>
        </div>
      )}
      {count > 1 && (
        <div className="absolute bottom-4 end-5 z-20 hidden gap-2 sm:flex">
          <button type="button" onClick={() => go(index - 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white hover:text-ink-800" aria-label="Previous">
            <ChevronLeft className="flip-rtl h-5 w-5" />
          </button>
          <button type="button" onClick={() => go(index + 1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white hover:text-ink-800" aria-label="Next">
            <ChevronRight className="flip-rtl h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}

export { PromoLink };
