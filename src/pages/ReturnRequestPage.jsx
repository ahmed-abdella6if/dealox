import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Camera, CheckCircle2, ImageOff, Loader2, Minus, PackageSearch, Plus, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import Seo from '../components/ui/Seo';
import PageHero from '../components/ui/PageHero';
import ReturnStatusBadge from '../components/returns/ReturnStatusBadge';
import { isValidEgyptMobile, normalizeEgyptMobile } from '../lib/egypt';
import { DEFECT_REASONS, MAX_RETURN_PHOTOS, RETURN_REASONS, lookupReturn, submitReturn, uploadReturnPhotos } from '../lib/returns';
import VariantText from '../components/product/VariantText';
import { cn } from '../lib/utils';

const REF_PATTERN = /^DLX-\d{6}-[A-Z0-9]{6}$/;

function Label({ htmlFor, children, required, optional }) {
  const { t } = useI18n();
  return (
    <label htmlFor={htmlFor} className="label">
      {children}
      {required && <span className="text-deal-500"> *</span>}
      {optional && <span className="ms-1 font-normal normal-case tracking-normal text-ink-300">({t('checkout.optional')})</span>}
    </label>
  );
}

/** Lets a guest customer request a return / exchange and follow its status. */
export default function ReturnRequestPage() {
  const { t, pick, formatPrice, formatDate, locale } = useI18n();
  const [params] = useSearchParams();
  const [creds, setCreds] = useState({ reference: (params.get('ref') || '').toUpperCase(), phone: '' });
  const [lookupErr, setLookupErr] = useState('');
  const [looking, setLooking] = useState(false);
  const [data, setData] = useState(null); // lookup result
  const [done, setDone] = useState(null); // submitted request

  const find = async (e) => {
    e?.preventDefault();
    const reference = creds.reference.trim().toUpperCase();
    const phone = normalizeEgyptMobile(creds.phone);
    if (!REF_PATTERN.test(reference)) return setLookupErr(t('returns.errRef'));
    if (!isValidEgyptMobile(phone)) return setLookupErr(t('checkout.phoneInvalid'));
    setLookupErr('');
    setLooking(true);
    const res = await lookupReturn(reference, phone);
    setLooking(false);
    if (!res.ok) {
      setData(null);
      return setLookupErr(t(res.code === 'not_found' ? 'returns.errNotFound' : res.code === 'too_many_attempts' ? 'returns.errTooMany' : 'returns.errNetwork'));
    }
    setCreds({ reference, phone });
    setData(res.data);
  };

  const reset = () => {
    setData(null);
    setDone(null);
    setCreds({ reference: '', phone: '' });
  };

  return (
    <>
      <Seo title={t('returns.title')} description={t('returns.sub')} noindex />
      <PageHero title={t('returns.title')} subtitle={t('returns.sub')} crumbs={[{ label: t('common.home'), to: '/' }, { label: t('returns.title') }]} />

      <section className="container max-w-3xl py-8 sm:py-12">
        {done ? (
          <DoneView done={done} onBack={async () => { setDone(null); await find(); }} />
        ) : !data ? (
          <form onSubmit={find} className="card space-y-5 p-5 sm:p-7" noValidate>
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-cream-200 text-gold-600">
                <PackageSearch className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold text-ink-800">{t('returns.lookupTitle')}</h2>
                <p className="text-sm text-ink-500">{t('returns.lookupText')}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="rt-ref" required>{t('returns.orderNumber')}</Label>
                <input
                  id="rt-ref"
                  className="input font-mono uppercase"
                  dir="ltr"
                  placeholder="DLX-261115-AB12CD"
                  autoComplete="off"
                  value={creds.reference}
                  onChange={(e) => setCreds((c) => ({ ...c, reference: e.target.value.toUpperCase() }))}
                />
              </div>
              <div>
                <Label htmlFor="rt-phone" required>{t('checkout.phone')}</Label>
                <input
                  id="rt-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className="input"
                  dir="ltr"
                  placeholder="01X XXXX XXXX"
                  value={creds.phone}
                  onChange={(e) => setCreds((c) => ({ ...c, phone: e.target.value }))}
                />
              </div>
            </div>
            <p className="text-xs text-ink-400">{t('returns.lookupHint')}</p>
            {lookupErr && (
              <p className="flex items-start gap-2 rounded-xl bg-deal-50 px-3 py-2.5 text-sm text-deal-700" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {lookupErr}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link to="/returns-policy" className="text-sm font-medium text-ink-600 underline underline-offset-2 hover:text-ink-800">
                {t('returns.policyLink')}
              </Link>
              <button type="submit" className="btn-primary" disabled={looking}>
                {looking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {t('returns.find')}
              </button>
            </div>
          </form>
        ) : (
          <OrderView data={data} creds={creds} onDone={setDone} onReset={reset} t={t} pick={pick} formatPrice={formatPrice} formatDate={formatDate} locale={locale} />
        )}
      </section>
    </>
  );
}

function OrderView({ data, creds, onDone, onReset, t, pick, formatPrice, formatDate, locale }) {
  const { order, eligibility: el, items, requests } = data;
  const comOver = el.change_of_mind_until && new Date(el.change_of_mind_until) < new Date();
  const returnable = items.filter((i) => i.returnable > 0);

  const [sel, setSel] = useState({}); // order_item_id -> qty
  const [type, setType] = useState('refund');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [photos, setPhotos] = useState([]); // { file, url }
  const [errors, setErrors] = useState({});
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const keyRef = useRef(crypto.randomUUID());
  const busy = useRef(false);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (it) => setSel((s) => {
    const n = { ...s };
    if (n[it.order_item_id]) delete n[it.order_item_id];
    else n[it.order_item_id] = 1;
    return n;
  });
  const setQty = (it, q) => setSel((s) => ({ ...s, [it.order_item_id]: Math.max(1, Math.min(it.returnable, q)) }));

  const addPhotos = (fileList) => {
    const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    setPhotos((cur) => [...cur, ...files.slice(0, MAX_RETURN_PHOTOS - cur.length).map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };
  const removePhoto = (i) => setPhotos((cur) => {
    URL.revokeObjectURL(cur[i].url);
    return cur.filter((_, k) => k !== i);
  });

  const submit = async (e) => {
    e.preventDefault();
    if (busy.current) return;
    const errs = {};
    if (!Object.keys(sel).length) errs.items = t('returns.errNoItems');
    if (!reason) errs.reason = t('returns.errReason');
    if (reason === 'other' && !details.trim()) errs.details = t('returns.errDetails');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    busy.current = true;
    setSubmitting(true);
    setFormErr('');
    const res = await submitReturn({
      idempotencyKey: keyRef.current,
      reference: creds.reference,
      phone: creds.phone,
      type,
      reason,
      details: details.trim(),
      items: Object.entries(sel).map(([order_item_id, quantity]) => ({ order_item_id, quantity })),
      locale,
    });
    if (!res.ok) {
      busy.current = false;
      setSubmitting(false);
      const map = {
        too_many_requests: 'returns.errTooManyRequests',
        too_many_attempts: 'returns.errTooMany',
        not_eligible: 'returns.errNotEligible',
        quantity_exceeds: 'returns.errQuantity',
        details_required: 'returns.errDetails',
      };
      return setFormErr(t(map[res.code] || 'returns.errGeneric'));
    }
    onDone({ request: res.request, photos: photos.map((p) => p.file), creds });
  };

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs text-ink-400">{t('returns.orderLabel')}</p>
          <p className="font-mono text-lg font-bold text-ink-800" dir="ltr">{order.reference}</p>
          <p className="text-xs text-ink-500">
            {t('returns.placedOn', { date: formatDate(order.created_at, { dateStyle: 'medium' }) })}
            {order.delivered_at && ` · ${t('returns.deliveredOn', { date: formatDate(order.delivered_at, { dateStyle: 'medium' }) })}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-cream-200 px-2.5 py-1 text-[11px] font-semibold text-ink-700">{t(`admin.orders.status.${order.status}`)}</span>
          <button type="button" className="btn-ghost btn-sm" onClick={onReset}>{t('returns.newLookup')}</button>
        </div>
      </div>

      {requests.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-3 font-semibold text-ink-800">{t('returns.yourRequests')}</h2>
          <ul className="divide-y divide-ink-100">
            {requests.map((r) => (
              <li key={r.reference} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-mono text-sm font-bold text-ink-800" dir="ltr">{r.reference}</p>
                  <p className="text-xs text-ink-500">
                    {t(`returns.types.${r.request_type}`)} · {t(`returns.reasons.${r.reason}`)} · {t('returns.itemsCount', { n: r.items })} · {formatDate(r.created_at, { dateStyle: 'medium' })}
                  </p>
                  {r.status === 'refunded' && (
                    <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                      {t('returns.refundedInfo', { amount: formatPrice(r.refund_amount, order.currency), method: t(`returns.methods.${r.refund_method}`) })}
                    </p>
                  )}
                </div>
                <ReturnStatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {!el.can_request ? (
        <Notice>{t(`returns.notEligible.${el.code}`)}</Notice>
      ) : returnable.length === 0 ? (
        <Notice>{t('returns.nothingLeft')}</Notice>
      ) : (
        <form onSubmit={submit} className="card space-y-6 p-5 sm:p-7" noValidate>
          <div>
            <h2 className="font-semibold text-ink-800">{t('returns.newRequest')}</h2>
            <p className="mt-1 text-xs text-ink-500">
              {el.change_of_mind_until
                ? t('returns.windowInfo', { com: formatDate(el.change_of_mind_until, { dateStyle: 'medium' }), def: formatDate(el.defect_until, { dateStyle: 'medium' }) })
                : t('returns.windowNotStarted')}
            </p>
          </div>

          <fieldset>
            <legend className="label">{t('returns.chooseItems')}<span className="text-deal-500"> *</span></legend>
            <ul className="space-y-2">
              {items.map((it) => {
                const on = !!sel[it.order_item_id];
                const disabled = it.returnable <= 0;
                return (
                  <li key={it.order_item_id} className={cn('flex items-center gap-3 rounded-2xl border p-3 transition', on ? 'border-ink-700 bg-cream-50' : 'border-ink-100', disabled && 'opacity-50')}>
                    <input type="checkbox" className="h-4 w-4 accent-ink-700" checked={on} disabled={disabled} onChange={() => toggle(it)} aria-label={pick(it, 'name')} />
                    <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-cream-200">
                      {it.image_url ? <img src={it.image_url} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-auto mt-4 h-5 w-5 text-ink-200" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-ink-800">{pick(it, 'name')}</p>
                      <VariantText colorEn={it.color_name_en} colorAr={it.color_name_ar} size={it.size_label} className="text-[11px] text-ink-500" />
                      <p className="text-xs text-ink-400">
                        {formatPrice(it.unit_price, order.currency)} · {disabled ? t('returns.alreadyRequested') : t('returns.canReturn', { n: it.returnable })}
                      </p>
                    </div>
                    {on && it.returnable > 1 && (
                      <div className="flex items-center rounded-full border border-ink-100 bg-white" dir="ltr">
                        <button type="button" className="grid h-8 w-8 place-items-center text-ink-600 disabled:opacity-30" onClick={() => setQty(it, sel[it.order_item_id] - 1)} disabled={sel[it.order_item_id] <= 1} aria-label="-">
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold">{sel[it.order_item_id]}</span>
                        <button type="button" className="grid h-8 w-8 place-items-center text-ink-600 disabled:opacity-30" onClick={() => setQty(it, sel[it.order_item_id] + 1)} disabled={sel[it.order_item_id] >= it.returnable} aria-label="+">
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {errors.items && <p className="mt-1.5 text-xs font-medium text-deal-600">{errors.items}</p>}
          </fieldset>

          <fieldset>
            <legend className="label">{t('returns.type')}<span className="text-deal-500"> *</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {['refund', 'exchange'].map((k) => (
                <label key={k} className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition', type === k ? 'border-ink-700 bg-cream-50' : 'border-ink-100 hover:border-ink-200')}>
                  <input type="radio" name="rt-type" className="mt-1 accent-ink-700" checked={type === k} onChange={() => setType(k)} />
                  <span>
                    <span className="block text-sm font-semibold text-ink-800">{t(`returns.types.${k}`)}</span>
                    <span className="block text-xs text-ink-500">{t(`returns.typeText.${k}`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="rt-reason" required>{t('returns.reason')}</Label>
            <select id="rt-reason" className={cn('input', errors.reason && 'input-error')} value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">{t('checkout.chooseCity')}</option>
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r} disabled={comOver && !DEFECT_REASONS.includes(r)}>
                  {t(`returns.reasons.${r}`)}
                </option>
              ))}
            </select>
            {errors.reason ? <p className="mt-1.5 text-xs font-medium text-deal-600">{errors.reason}</p> : comOver && <p className="mt-1.5 text-xs text-gold-800">{t('returns.comOver')}</p>}
          </div>

          <div>
            <Label htmlFor="rt-details" required={reason === 'other'} optional={reason !== 'other'}>{t('returns.details')}</Label>
            <textarea id="rt-details" rows={3} maxLength={1000} className={cn('input', errors.details && 'input-error')} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t('returns.detailsHint')} />
            {errors.details && <p className="mt-1.5 text-xs font-medium text-deal-600">{errors.details}</p>}
          </div>

          <div>
            <p className="label">
              {t('returns.photos')}
              <span className="ms-1 font-normal normal-case tracking-normal text-ink-300">({DEFECT_REASONS.includes(reason) ? t('returns.recommended') : t('checkout.optional')})</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <div key={p.url} className="relative h-20 w-20 overflow-hidden rounded-xl bg-cream-200">
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => removePhoto(i)} className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink-900/70 text-white" aria-label={t('returns.removePhoto')}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_RETURN_PHOTOS && (
                <label className="grid h-20 w-20 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-ink-200 text-ink-400 transition hover:border-ink-400 hover:text-ink-600">
                  <span className="flex flex-col items-center gap-1 text-[10px] font-semibold">
                    <Camera className="h-5 w-5" /> {t('returns.addPhotos')}
                  </span>
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            <p className="mt-1.5 text-xs text-ink-400">{t('returns.photosHint', { n: MAX_RETURN_PHOTOS })}</p>
          </div>

          {formErr && (
            <p className="flex items-start gap-2 rounded-xl bg-deal-50 px-3 py-2.5 text-sm text-deal-700" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {formErr}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link to="/returns-policy" className="text-sm font-medium text-ink-600 underline underline-offset-2 hover:text-ink-800">
              {t('returns.policyLink')}
            </Link>
            <button type="submit" className="btn-primary btn-lg" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} {t('returns.submit')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Notice({ children }) {
  const { t } = useI18n();
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-cream-100 p-5 text-sm text-ink-700">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
      <p>
        {children}{' '}
        <Link to="/contact" className="font-semibold underline underline-offset-2">{t('footer.contact')}</Link>
      </p>
    </div>
  );
}

function DoneView({ done, onBack }) {
  const { t } = useI18n();
  const [pending, setPending] = useState(done.photos);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(done.photos.length > 0);
  const started = useRef(false);

  const upload = async (files) => {
    setUploading(true);
    setProgress(0);
    const failed = await uploadReturnPhotos(done.request.id, files, setProgress);
    setPending(failed);
    setUploading(false);
  };

  useEffect(() => {
    if (!started.current && done.photos.length) {
      started.current = true;
      upload(done.photos);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const total = uploading ? (pending.length || done.photos.length) : 0;

  return (
    <div className="card p-6 text-center sm:p-10">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
        <CheckCircle2 className="h-7 w-7" />
      </span>
      <h2 className="mt-4 font-display text-2xl text-ink-800">{t('returns.doneTitle')}</h2>
      <p className="mt-2 text-sm text-ink-500">{t('returns.doneText')}</p>
      <div className="mx-auto mt-5 inline-block rounded-2xl bg-cream-100 px-6 py-3">
        <p className="text-xs text-ink-400">{t('returns.requestNumber')}</p>
        <p className="font-mono text-xl font-bold tracking-wider text-ink-800" dir="ltr">{done.request.reference}</p>
      </div>

      {uploading && (
        <p className="mt-5 flex items-center justify-center gap-2 text-sm text-ink-600">
          <Loader2 className="h-4 w-4 animate-spin" /> {t('returns.uploading', { done: progress, total })}
        </p>
      )}
      {!uploading && pending.length > 0 && (
        <div className="mx-auto mt-5 max-w-md rounded-xl bg-deal-50 px-4 py-3 text-sm text-deal-700">
          <p>{t('returns.uploadFailed', { n: pending.length })}</p>
          <button type="button" className="btn-outline btn-sm mt-2" onClick={() => upload(pending)}>
            <RefreshCw className="h-3.5 w-3.5" /> {t('returns.retryUpload')}
          </button>
        </div>
      )}
      {!uploading && done.photos.length > 0 && pending.length === 0 && (
        <p className="mt-5 text-sm font-medium text-emerald-700">{t('returns.uploadedAll', { n: done.photos.length })}</p>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-outline" onClick={onBack} disabled={uploading}>
          {t('returns.viewRequests')}
        </button>
        <Link to="/deals" className="btn-primary">
          {t('cart.continue')} <ArrowRight className="flip-rtl h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
