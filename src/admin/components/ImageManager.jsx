import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CloudDownload, ImagePlus, Link2, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { SUPABASE_URL } from '../../lib/supabase';
import { cn, isValidUrl } from '../../lib/utils';
import { mirrorImages, uploadImage } from '../api';
import { useToast } from '../../components/ui/Toast';

const isStored = (img) => !!img.storage_path || (SUPABASE_URL && img.url.startsWith(SUPABASE_URL));

/**
 * images: [{ url, storage_path? }]. First image = cover.
 * Supports uploads (multi), URL add, remove, reorder, make-cover and copying
 * external (imported) images into Supabase Storage.
 */
export default function ImageManager({ images, onChange, error }) {
  const { t } = useI18n();
  const toast = useToast();
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(0);
  const [mirroring, setMirroring] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const external = images.filter((i) => !isStored(i));

  const onFiles = async (files) => {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    setUploading(list.length);
    const added = [];
    for (const file of list) {
      try {
        added.push(await uploadImage(file, 'products'));
      } catch (e) {
        toast(`${file.name}: ${e.message}`, 'error');
      }
      setUploading((n) => n - 1);
    }
    if (added.length) onChange((prev) => [...prev, ...added]);
    if (fileRef.current) fileRef.current.value = '';
  };

  const addUrl = () => {
    const u = urlDraft.trim();
    if (!isValidUrl(u)) return toast(t('admin.common.invalidUrl'), 'error');
    if (images.some((i) => i.url === u)) return setUrlDraft('');
    onChange((prev) => [...prev, { url: u }]);
    setUrlDraft('');
  };

  const move = (i, dir) =>
    onChange((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const makeCover = (i) =>
    onChange((prev) => {
      const next = [...prev];
      const [img] = next.splice(i, 1);
      return [img, ...next];
    });

  const remove = (i) => onChange((prev) => prev.filter((_, k) => k !== i));

  const mirror = async () => {
    setMirroring(true);
    try {
      const res = await mirrorImages(external.map((i) => i.url));
      if (!res?.results) throw new Error(res?.message || 'Copy failed');
      const map = new Map(res.results.filter((r) => r.ok).map((r) => [r.source, r]));
      onChange((prev) => prev.map((img) => (map.has(img.url) ? { url: map.get(img.url).url, storage_path: map.get(img.url).path } : img)));
      const okCount = map.size;
      if (okCount) toast(t('admin.editor.mirrored', { n: okCount }));
      if (okCount < external.length) toast(t('admin.editor.mirrorFailed'), 'info', 6000);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setMirroring(false);
    }
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onFiles(e.dataTransfer.files);
        }}
        className={cn('rounded-2xl border-2 border-dashed p-3 transition', dragOver ? 'border-gold-400 bg-gold-50' : error ? 'border-deal-300' : 'border-ink-100')}
      >
        {images.length === 0 && !uploading ? (
          <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-2 py-10 text-ink-400 hover:text-ink-700">
            <ImagePlus className="h-8 w-8" />
            <span className="text-sm font-medium">{t('admin.editor.uploadImages')}</span>
            <span className="text-xs">{t('admin.editor.noImages')}</span>
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {images.map((img, i) => (
              <div key={img.url + i} className={cn('group relative aspect-[4/5] overflow-hidden rounded-xl bg-cream-200 ring-2', i === 0 ? 'ring-gold-400' : 'ring-transparent')}>
                <img src={img.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-x-1.5 top-1.5 flex justify-between gap-1">
                  {i === 0 ? (
                    <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-white">{t('admin.editor.cover')}</span>
                  ) : (
                    <span />
                  )}
                  {!isStored(img) && <span className="rounded-full bg-ink-800/80 px-2 py-0.5 text-[10px] font-semibold text-white">{t('admin.editor.external')}</span>}
                </div>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-ink-900/80 to-transparent p-1.5 pt-6 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-ink-700 disabled:opacity-40" aria-label="Move earlier">
                    <ArrowLeft className="flip-rtl h-3.5 w-3.5" />
                  </button>
                  {i !== 0 && (
                    <button type="button" onClick={() => makeCover(i)} className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-gold-600" aria-label={t('admin.editor.makeCover')} title={t('admin.editor.makeCover')}>
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-ink-700 disabled:opacity-40" aria-label="Move later">
                    <ArrowRight className="flip-rtl h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => remove(i)} className="grid h-7 w-7 place-items-center rounded-full bg-deal-500 text-white" aria-label={t('admin.common.remove')}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {Array.from({ length: uploading }).map((_, i) => (
              <div key={`u${i}`} className="grid aspect-[4/5] place-items-center rounded-xl bg-cream-200">
                <Loader2 className="h-5 w-5 animate-spin text-ink-400" />
              </div>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()} className="grid aspect-[4/5] place-items-center rounded-xl border border-dashed border-ink-200 text-ink-400 transition hover:border-ink-500 hover:text-ink-700">
              <span className="flex flex-col items-center gap-1 text-xs font-medium">
                <Upload className="h-5 w-5" />
                {t('admin.common.upload')}
              </span>
            </button>
          </div>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addUrl();
              }
            }}
            placeholder={t('admin.editor.addImageUrl')}
            className="input ps-9"
            dir="ltr"
          />
        </div>
        <button type="button" className="btn-outline" onClick={addUrl}>
          {t('admin.editor.addUrl')}
        </button>
        {external.length > 0 && (
          <button type="button" className="btn-gold" onClick={mirror} disabled={mirroring}>
            {mirroring ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudDownload className="h-4 w-4" />}
            {mirroring ? t('admin.editor.mirroring') : t('admin.editor.mirror')}
          </button>
        )}
      </div>
      <p className={cn('mt-2 text-xs', error ? 'font-medium text-deal-600' : 'text-ink-400')}>{error || t('admin.editor.imagesHint')}</p>
    </div>
  );
}
