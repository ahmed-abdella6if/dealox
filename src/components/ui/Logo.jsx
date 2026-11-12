import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

/** dealox logo: DAX mark + DEALOX wordmark (from the brand logo file). */
export default function Logo({ light = false, className, compact = false, to = '/' }) {
  return (
    <Link to={to} className={cn('group inline-flex shrink-0 items-center gap-2.5', className)} aria-label="dealox" dir="ltr">
      <img
        src="/logo-icon.png"
        alt=""
        width="46"
        height="20"
        className={cn('h-7 w-auto transition-transform duration-300 group-hover:-translate-y-0.5', light && 'brightness-0 invert')}
      />
      {!compact && (
        <img
          src={light ? '/logo-word-light.png' : '/logo-word.png'}
          alt="DEALOX"
          width="110"
          height="20"
          className="h-[18px] w-auto"
        />
      )}
    </Link>
  );
}
