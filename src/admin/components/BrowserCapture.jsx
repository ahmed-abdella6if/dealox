import { useEffect, useRef, useState } from 'react';
import { Bookmark, ClipboardPaste, ExternalLink, Loader2, MousePointerClick } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/utils';

export const CAPTURE_HASH = 'dx-capture=';
const MAX_CAPTURE_HTML = 400000; // keeps the hand-off URL well under browser limits

/**
 * Bookmarklet that runs ONLY when the admin clicks it on a page they opened
 * themselves. It reads the page's public structured data (JSON-LD, meta tags,
 * canonical link, title) plus large visible images, then opens the dealox
 * editor with that data in the URL hash (never sent to any server but ours).
 * It does not log in, solve challenges, or alter the store page.
 */
export function buildBookmarklet(origin) {
  const code = `(function(){try{
var q=function(s){return Array.prototype.slice.call(document.querySelectorAll(s));};
var parts=[];
q('script[type="application/ld+json"]').forEach(function(s){parts.push('<script type="application/ld+json">'+s.textContent+'</scr'+'ipt>');});
q('meta[property],meta[name],meta[itemprop]').forEach(function(m){parts.push(m.outerHTML);});
var c=document.querySelector('link[rel="canonical"]');if(c)parts.push(c.outerHTML);
parts.push('<title>'+String(document.title).replace(/</g,'')+'</title>');
var seen={};var imgs=q('img').filter(function(i){return i.naturalWidth>=400&&i.naturalHeight>=400;}).map(function(i){return i.currentSrc||i.src;}).filter(function(u){if(!u||u.indexOf('data:')===0||seen[u])return false;seen[u]=1;return true;}).slice(0,20);
var html=parts.join('\\n');if(html.length>${MAX_CAPTURE_HTML})html=html.slice(0,${MAX_CAPTURE_HTML});
var payload=JSON.stringify({v:1,url:location.href,html:html,images:imgs});
window.open('${origin}/admin/products/new#${CAPTURE_HASH}'+encodeURIComponent(payload),'_blank');
}catch(e){alert('dealox: could not read this page ('+e.message+')');}})();`;
  return `javascript:${encodeURIComponent(code.replace(/\n/g, ''))}`;
}

/** Reads and clears a capture hand-off from the current URL, if present. */
export function readCaptureFromHash() {
  const { hash } = window.location;
  const i = hash.indexOf(CAPTURE_HASH);
  if (i === -1) return null;
  try {
    const data = JSON.parse(decodeURIComponent(hash.slice(i + CAPTURE_HASH.length)));
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!data || typeof data.url !== 'string' || typeof data.html !== 'string') return null;
    return { url: data.url, html: data.html, images: Array.isArray(data.images) ? data.images : [] };
  } catch {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return null;
  }
}

/**
 * Two ways to read a product when the store blocks server requests:
 *  1. the "dealox Import" bookmark button, clicked on the product page in the admin's own browser;
 *  2. pasting the page source.
 */
export default function BrowserCapture({ productUrl, onParse, busy, defaultOpen = 'browser' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const [source, setSource] = useState('');
  const linkRef = useRef(null);

  // Set the javascript: URL directly on the DOM node (React warns about it in JSX).
  useEffect(() => {
    if (linkRef.current) linkRef.current.setAttribute('href', buildBookmarklet(window.location.origin));
  }, [open]);

  const tab = (key, Icon, label) => (
    <button
      type="button"
      onClick={() => setOpen(key)}
      className={cn('inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition', open === key ? 'bg-ink-700 text-white' : 'bg-white text-ink-600 ring-1 ring-ink-100 hover:ring-ink-300')}
    >
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  );

  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap gap-2">
        {tab('browser', MousePointerClick, t('admin.capture.browserTab'))}
        {tab('paste', ClipboardPaste, t('admin.capture.pasteTab'))}
      </div>

      {open === 'browser' ? (
        <ol className="mt-4 space-y-4 text-sm text-ink-600">
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-100 text-xs font-bold text-gold-700">1</span>
            <div className="min-w-0 flex-1">
              <p>{t('admin.capture.step1')}</p>
              <a
                ref={linkRef}
                href="#bookmarklet"
                onClick={(e) => e.preventDefault()}
                draggable
                className="mt-2 inline-flex cursor-grab items-center gap-2 rounded-full bg-ink-700 px-4 py-2 text-xs font-semibold text-white shadow-sm active:cursor-grabbing"
                title={t('admin.capture.dragHint')}
              >
                <Bookmark className="h-3.5 w-3.5" /> dealox Import
              </a>
              <p className="mt-1.5 text-xs text-ink-400">{t('admin.capture.step1Hint')}</p>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-100 text-xs font-bold text-gold-700">2</span>
            <div className="min-w-0 flex-1">
              <p>{t('admin.capture.step2')}</p>
              {productUrl && (
                <a href={productUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex max-w-full items-center gap-1.5 truncate text-xs font-semibold text-gold-700 hover:underline" dir="ltr">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{productUrl}</span>
                </a>
              )}
            </div>
          </li>
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-100 text-xs font-bold text-gold-700">3</span>
            <p className="flex-1">{t('admin.capture.step3')}</p>
          </li>
          <li className="rounded-xl bg-cream-100 px-3 py-2.5 text-xs text-ink-500">{t('admin.capture.privacy')}</li>
        </ol>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-ink-600">{t('admin.capture.pasteHelp')}</p>
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="<!DOCTYPE html> …"
            className="input min-h-[140px] font-mono text-xs"
            dir="ltr"
            spellCheck={false}
            aria-label={t('admin.capture.pasteTab')}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={busy || source.trim().length < 20 || !productUrl} onClick={() => onParse(productUrl, source, [])}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('admin.capture.read')}
            </button>
            {!productUrl && <span className="text-xs text-deal-600">{t('admin.capture.needUrl')}</span>}
            {source.length > 0 && <span className="text-xs text-ink-400">{Math.round(source.length / 1024)} KB</span>}
          </div>
        </div>
      )}
    </div>
  );
}
