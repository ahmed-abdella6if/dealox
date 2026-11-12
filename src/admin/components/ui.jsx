import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';
import { uploadImage } from '../api';
import { useToast } from '../../components/ui/Toast';

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl text-ink-800 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, required, children, className, htmlFor }) {
  const { t } = useI18n();
  const autoId = useId();
  // Link the label to a single input/select/textarea child automatically.
  let id = htmlFor;
  const only = Children.count(children) === 1 && isValidElement(children) ? children : null;
  if (!id && only && ['input', 'select', 'textarea'].includes(only.type)) {
    id = only.props.id || autoId;
    if (!only.props.id) children = cloneElement(only, { id });
  }
  htmlFor = id;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label">
          {label}
          {required ? <span className="text-deal-500"> *</span> : null}
        </label>
      )}
      {children}
      {error ? <p className="mt-1.5 text-xs font-medium text-deal-600">{error === true ? t('admin.common.required') : error}</p> : hint ? <p className="mt-1.5 text-xs text-ink-400">{hint}</p> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-3', disabled && 'cursor-not-allowed opacity-50')}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-ink-700' : 'bg-ink-100')}
      >
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'start-[1.375rem]' : 'start-0.5')} />
      </button>
      {label && <span className="text-sm text-ink-700">{label}</span>}
    </label>
  );
}

export function StatusBadge({ status, expiresAt }) {
  const { t } = useI18n();
  const expiredByDate = status === 'active' && expiresAt && new Date(expiresAt) <= new Date();
  const s = expiredByDate ? 'expired' : status;
  const styles = {
    active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    inactive: 'bg-ink-50 text-ink-500 ring-ink-100',
    draft: 'bg-gold-50 text-gold-700 ring-gold-200',
    expired: 'bg-deal-50 text-deal-600 ring-deal-100',
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1', styles[s] || styles.inactive)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {t(`admin.common.${s}`)}
    </span>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input, textarea, select')?.focus(), 50);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-ink-900/50 backdrop-blur-sm" onClick={onClose} aria-label="Close" />
      <div
        ref={ref}
        className={cn(
          'relative flex max-h-[92vh] w-full animate-fade-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-2xl',
          size === 'lg' && 'sm:max-w-4xl',
        )}
      >
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl text-ink-800">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-200" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-100 bg-cream-50 px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel, onConfirm, onCancel, busy }) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onCancel} disabled={busy}>
            {t('admin.common.cancel')}
          </button>
          <button type="button" className="btn-deal" onClick={onConfirm} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {confirmLabel || t('admin.common.delete')}
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-500">{text || t('admin.common.confirmDeleteText')}</p>
    </Modal>
  );
}

/** Tag-style input: type + Enter/comma to add. */
export function TagInput({ value = [], onChange, placeholder, id }) {
  const [draft, setDraft] = useState('');
  const add = (raw) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    parts.forEach((p) => {
      if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 40));
    });
    onChange(next);
    setDraft('');
  };
  return (
    <div className="flex min-h-[46px] flex-wrap items-center gap-1.5 rounded-xl border border-ink-100 bg-white px-2 py-1.5 focus-within:border-gold-400 focus-within:ring-4 focus-within:ring-gold-100">
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-lg bg-cream-200 py-1 pe-1 ps-2.5 text-xs font-semibold text-ink-700">
          {tag}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== tag))} className="grid h-5 w-5 place-items-center rounded hover:bg-white" aria-label={`Remove ${tag}`}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft && add(draft)}
        placeholder={value.length ? '' : placeholder}
        className="min-w-[8rem] flex-1 bg-transparent px-1.5 py-1 text-sm focus:outline-none"
      />
    </div>
  );
}

/** Single image field: upload to Storage or paste a URL. */
export function ImageField({ value, onChange, folder = 'brands', aspect = 'aspect-square', contain = false }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const inputRef = useRef(null);

  const onFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await uploadImage(file, folder);
      onChange(url);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="flex items-start gap-4">
      <div className={cn('relative w-28 shrink-0 overflow-hidden rounded-2xl border border-dashed border-ink-200 bg-cream-100', aspect)}>
        {value ? (
          <img src={value} alt="" className={cn('h-full w-full', contain ? 'object-contain p-2' : 'object-cover')} />
        ) : (
          <div className="grid h-full place-items-center text-ink-200">
            <ImagePlus className="h-7 w-7" />
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="h-5 w-5 animate-spin text-ink-500" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline btn-sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            <ImagePlus className="h-3.5 w-3.5" /> {value ? t('admin.common.replace') : t('admin.common.upload')}
          </button>
          {value && (
            <button type="button" className="btn-ghost btn-sm text-deal-600" onClick={() => onChange('')}>
              <Trash2 className="h-3.5 w-3.5" /> {t('admin.common.remove')}
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <div className="flex gap-2">
          <input value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} placeholder="https://…" className="input py-2 text-xs" dir="ltr" />
          <button
            type="button"
            className="btn-outline btn-sm"
            onClick={() => {
              if (/^https?:\/\//i.test(urlDraft.trim())) {
                onChange(urlDraft.trim());
                setUrlDraft('');
              } else toast(t('admin.common.invalidUrl'), 'error');
            }}
          >
            {t('admin.editor.addUrl')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }) {
  const { t } = useI18n();
  if (total <= pageSize) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-4 py-3 text-sm text-ink-500">
      <span>{t('admin.common.showing', { from, to, total })}</span>
      <div className="flex gap-2">
        <button type="button" className="btn-outline btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)}>
          {t('admin.common.prev')}
        </button>
        <button type="button" className="btn-outline btn-sm" disabled={to >= total} onClick={() => onPage(page + 1)}>
          {t('admin.common.next')}
        </button>
      </div>
    </div>
  );
}
