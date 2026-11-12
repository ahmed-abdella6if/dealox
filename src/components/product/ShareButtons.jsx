import { Facebook, Instagram, Link2, Share2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../ui/Toast';
import { trackEvent } from '../../lib/analytics';

const WhatsAppIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.48.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 7 2.9 9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.9 9.88m8.41-18.3A11.81 11.81 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41" />
  </svg>
);

const TikTokIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.3 0 .58.04.86.12V9.4a6.34 6.34 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.86 4.43A6.3 6.3 0 0 0 15.71 15.6V8.74a8.26 8.26 0 0 0 4.83 1.54V6.84a4.85 4.85 0 0 1-.95-.15Z" />
  </svg>
);

/**
 * Facebook and WhatsApp have share URLs. Instagram and TikTok have no web share
 * endpoint, so we use the native share sheet when available, otherwise copy the
 * link and tell the user to paste it in the app.
 */
export default function ShareButtons({ url, text }) {
  const { t } = useI18n();
  const toast = useToast();
  const enc = encodeURIComponent;

  const copy = async (app) => {
    try {
      await navigator.clipboard.writeText(url);
      toast(app ? t('product.shareCopyHint', { app }) : t('common.copied'), 'success');
    } catch {
      toast(url, 'info', 6000);
    }
  };

  const native = async (app) => {
    trackEvent('share', { method: app || 'native', content_type: 'product' });
    if (navigator.share) {
      try {
        await navigator.share({ title: text, text, url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    copy(app);
  };

  const open = (href, method) => {
    trackEvent('share', { method, content_type: 'product' });
    window.open(href, '_blank', 'noopener,noreferrer,width=640,height=560');
  };

  const btn = 'grid h-10 w-10 place-items-center rounded-full border border-ink-100 bg-white text-ink-600 transition hover:-translate-y-0.5 hover:border-ink-700 hover:text-ink-800';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, 'facebook')} aria-label="Facebook" title="Facebook">
        <Facebook className="h-4 w-4" />
      </button>
      <button type="button" className={btn} onClick={() => open(`https://wa.me/?text=${enc(`${text} ${url}`)}`, 'whatsapp')} aria-label="WhatsApp" title="WhatsApp">
        <WhatsAppIcon className="h-4 w-4" />
      </button>
      <button type="button" className={btn} onClick={() => native('Instagram')} aria-label="Instagram" title="Instagram">
        <Instagram className="h-4 w-4" />
      </button>
      <button type="button" className={btn} onClick={() => native('TikTok')} aria-label="TikTok" title="TikTok">
        <TikTokIcon className="h-4 w-4" />
      </button>
      <button type="button" className={btn} onClick={() => copy()} aria-label={t('common.copy')} title={t('common.copy')}>
        <Link2 className="h-4 w-4" />
      </button>
      {typeof navigator !== 'undefined' && navigator.share && (
        <button type="button" className={btn} onClick={() => native()} aria-label={t('common.share')} title={t('common.share')}>
          <Share2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
