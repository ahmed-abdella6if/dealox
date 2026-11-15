// Storefront returns API (guest customers verify with order number + mobile).
import { supabase } from './supabase';

export const RETURN_BUCKET = 'return-photos';
export const RETURN_REASONS = ['changed_mind', 'defective', 'damaged', 'wrong_item', 'not_as_described', 'other'];
/** Reasons covered by the 30-day window (product problems). The rest use 14 days. */
export const DEFECT_REASONS = ['defective', 'damaged', 'wrong_item', 'not_as_described'];
export const RETURN_STATUSES = ['pending', 'approved', 'rejected', 'refunded'];
export const REFUND_METHODS = ['cash', 'bank_transfer', 'instapay', 'mobile_wallet', 'other'];
export const MAX_RETURN_PHOTOS = 5;

/** { ok, data } | { ok:false, code } — data: { order, eligibility, items, requests } */
export async function lookupReturn(reference, phone) {
  const { data, error } = await supabase.rpc('return_lookup', { p_reference: reference, p_phone: phone });
  if (error) return { ok: false, code: 'network' };
  if (data?.error) return { ok: false, code: data.error };
  return { ok: true, data };
}

/** { ok, request: { id, reference, upload_until } } | { ok:false, code, detail } */
export async function submitReturn({ idempotencyKey, reference, phone, type, reason, details, items, locale }) {
  const { data, error } = await supabase.rpc('submit_return_request', {
    p_idempotency_key: idempotencyKey,
    p_reference: reference,
    p_phone: phone,
    p_request_type: type,
    p_reason: reason,
    p_details: details || null,
    p_items: items,
    p_locale: locale,
  });
  if (error) {
    const [code, detail] = String(error.message || '').split(':');
    const known = ['too_many_requests', 'invalid_type', 'invalid_reason', 'details_required', 'details_too_long', 'not_eligible',
      'no_items', 'invalid_quantity', 'invalid_item', 'quantity_exceeds'];
    return { ok: false, code: known.includes(code) ? code : 'network', detail };
  }
  if (data?.error) return { ok: false, code: data.error };
  return { ok: true, request: data };
}

/**
 * Re-encodes a photo as JPEG (max 1600 px). This keeps uploads small and drops
 * EXIF metadata such as GPS location. Formats the browser can't decode (e.g.
 * HEIC on some browsers) are sent as they are.
 */
async function shrinkImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (blob) return { body: blob, type: 'image/jpeg', ext: 'jpg' };
  } catch {
    /* fall through */
  }
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
  return { body: file, type: file.type || 'image/jpeg', ext };
}

/** Uploads photos into the request's private folder. Returns the files that failed. */
export async function uploadReturnPhotos(requestId, files, onProgress) {
  const failed = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    try {
      const { body, type, ext } = await shrinkImage(file);
      if (body.size > 5 * 1024 * 1024) throw new Error('too_large');
      const name = `${requestId}/${Date.now()}-${i}.${ext}`;
      const { error } = await supabase.storage.from(RETURN_BUCKET).upload(name, body, { contentType: type, upsert: false });
      if (error) throw error;
    } catch {
      failed.push(file);
    }
    onProgress?.(i + 1);
  }
  return failed;
}
