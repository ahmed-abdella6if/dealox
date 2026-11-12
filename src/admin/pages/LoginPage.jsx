import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../auth';
import { LanguageSwitcher } from '../../components/layout/Header';
import { Field } from '../components/ui';

export default function LoginPage() {
  const { t } = useI18n();
  const { session, isAdmin, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && session && isAdmin) return <Navigate to={location.state?.from || '/admin'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(t('admin.login.required'));
      return;
    }
    setBusy(true);
    const res = await signIn(email.trim(), password);
    setBusy(false);
    if (res.error) setError(t(`admin.login.${res.error}`));
    else navigate(location.state?.from || '/admin', { replace: true });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-800 lg:block">
        <img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1600&q=80" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="absolute -start-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-gold-500/25 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <img src="/logo-full-light.png" alt="dealox" className="h-24 w-fit" />
          <div>
            <p className="font-display text-4xl leading-tight">{t('brand.tagline')}</p>
            <p className="mt-3 text-white/60">{t('admin.login.sub')}</p>
          </div>
        </div>
      </div>
      <div className="flex flex-col bg-cream-50">
        <div className="flex justify-end p-5">
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-16">
          <form onSubmit={submit} className="w-full max-w-sm" noValidate>
            <img src="/logo-full.png" alt="dealox" className="mb-8 h-16 lg:hidden" />
            <div className="mb-2 grid h-12 w-12 place-items-center rounded-2xl bg-ink-700 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-3xl text-ink-800">{t('admin.login.title')}</h1>
            <p className="mt-1 text-sm text-ink-400">{t('admin.login.sub')}</p>
            <div className="mt-8 space-y-4">
              <Field label={t('admin.login.email')} htmlFor="email">
                <input id="email" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} className="input py-3" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
              </Field>
              <Field label={t('admin.login.password')} htmlFor="password">
                <input id="password" type="password" autoComplete="current-password" className="input py-3" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
              </Field>
              {error && (
                <p className="rounded-xl bg-deal-50 px-3 py-2.5 text-sm font-medium text-deal-600" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn-primary btn-lg w-full" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('admin.login.submit')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
