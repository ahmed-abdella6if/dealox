import { useState } from 'react';
import { Mail } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { subscribeNewsletter } from '../../lib/api';
import { trackEvent } from '../../lib/analytics';
import { cn } from '../../lib/utils';
import { Spinner } from '../ui/States';

export default function Newsletter({ dark = false }) {
  const { t, locale } = useI18n();
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ status: 'idle', message: '' });

  const submit = async (e) => {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setState({ status: 'error', message: t('newsletter.invalid') });
      return;
    }
    setState({ status: 'loading', message: '' });
    try {
      const res = await subscribeNewsletter(value, locale);
      if (res === 'invalid') setState({ status: 'error', message: t('newsletter.invalid') });
      else {
        setState({ status: 'success', message: res === 'exists' ? t('newsletter.exists') : t('newsletter.success') });
        setEmail('');
        trackEvent('sign_up', { method: 'newsletter' });
      }
    } catch {
      setState({ status: 'error', message: t('newsletter.error') });
    }
  };

  return (
    <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12">
      <div className="flex items-start gap-4">
        <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', dark ? 'bg-gold-500/15 text-gold-300' : 'bg-cream-200 text-gold-600')}>
          <Mail className="h-5 w-5" />
        </span>
        <div>
          <h3 className={cn('font-display text-2xl', dark ? 'text-white' : 'text-ink-800')}>{t('newsletter.title')}</h3>
          <p className={cn('mt-1.5 text-sm', dark ? 'text-white/60' : 'text-ink-400')}>{t('newsletter.text')}</p>
        </div>
      </div>
      <form onSubmit={submit} noValidate>
        <div className={cn('flex gap-2 rounded-full p-1.5', dark ? 'bg-white/10 ring-1 ring-white/15' : 'bg-white ring-1 ring-ink-100')}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('newsletter.placeholder')}
            aria-label={t('newsletter.placeholder')}
            autoComplete="email"
            className={cn('min-w-0 flex-1 bg-transparent px-4 text-sm focus:outline-none', dark ? 'text-white placeholder:text-white/40' : 'text-ink-800 placeholder:text-ink-300')}
          />
          <button type="submit" className="btn-gold shrink-0" disabled={state.status === 'loading'}>
            {state.status === 'loading' ? <Spinner /> : t('newsletter.cta')}
          </button>
        </div>
        {state.message && (
          <p className={cn('mt-2 px-4 text-xs', state.status === 'error' ? 'text-deal-100' : dark ? 'text-gold-200' : 'text-ink-600', !dark && state.status === 'error' && 'text-deal-600')} role="status">
            {state.message}
          </p>
        )}
      </form>
    </div>
  );
}
