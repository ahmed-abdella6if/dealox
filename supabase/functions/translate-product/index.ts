// dealox · translate-product Edge Function
//
// POST { fields: { name, description, colors: string[] }, brand?, sku?, force? }
//   → { ok, provider, model, cached, source_language, target_language,
//       translation: { name, description, colors }, warnings }
//
// Admin-only. Translates customer-facing product text between the source
// language and Arabic (or Arabic → English when the source is already Arabic).
// Provider is chosen with the TRANSLATION_PROVIDER secret:
//   gemini (default, free tier) — needs GEMINI_API_KEY. Only models confirmed as
//          "Free of charge" on the Gemini API pricing page are ever called
//          (FREE_GEMINI_MODELS). GEMINI_MODEL may pick one of them as primary.
//   deepl  (backup, free tier)  — needs DEEPL_API_KEY
// Completed translations are cached in public.translation_cache.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const TIMEOUT_MS = 45_000; // DeepL
// Gemini call budget — stays well inside the Edge Function wall-clock limit.
const GEMINI_ATTEMPT_TIMEOUT_MS = 20_000;
const GEMINI_TOTAL_BUDGET_MS = 50_000;
const GEMINI_MIN_ATTEMPT_MS = 6_000; // don't start an attempt that cannot finish
const BUSY_RETRY_DELAY_MS = 1_500;
const MAX_NAME = 300;
const MAX_DESCRIPTION = 6000;
const MAX_COLORS = 20;
/**
 * Free-tier text models only (checked against ai.google.dev pricing on 2026-11-12).
 * Order = preference. Never add paid-only models (e.g. *-pro-preview, gemini-4-*).
 *  - gemini-2.5-flash-lite: free; thinking is off by default.
 *  - gemini-3.5-flash-lite: free; thinking cannot be switched off, so it is set to "minimal".
 * Deprecated gemini-2.5-flash and undocumented "-latest" aliases are deliberately excluded.
 */
const FREE_GEMINI_MODELS: { id: string; thinking: Record<string, unknown> | null }[] = [
  { id: "gemini-2.5-flash-lite", thinking: null },
  { id: "gemini-3.5-flash-lite", thinking: { thinkingLevel: "minimal" } },
];

type Code =
  | "unauthorized" | "invalid_request" | "not_configured" | "invalid_key" | "rate_limited"
  | "quota_exceeded" | "timeout" | "provider_error" | "bad_output" | "busy";

interface Fields { name: string; description: string; colors: string[] }
interface Translation extends Fields { source_language: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (code: Code, message: string, status = 200, extra: Record<string, unknown> = {}) =>
  json({ ok: false, code, message, retryable: !["unauthorized", "invalid_request", "not_configured", "invalid_key"].includes(code), ...extra }, status);

class ProviderError extends Error {
  constructor(public code: Code, message: string) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function timedFetch(url: string, init: RequestInit, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new ProviderError("timeout", "The translation service took too long to answer. Please retry.");
    throw new ProviderError("provider_error", "Could not reach the translation service. Please retry.");
  } finally {
    clearTimeout(timer);
  }
}

/** Share of Arabic letters among all letters. */
function arabicRatio(text: string) {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  return letters.filter((c) => /[؀-ۿݐ-ݿࢠ-ࣿ]/.test(c)).length / letters.length;
}

/** Tokens that must survive translation unchanged: brand, SKU, codes, numbers. */
function protectedTokens(fields: Fields, brand: string, sku: string) {
  const text = `${fields.name}\n${fields.description}`;
  const set = new Set<string>();
  if (brand && text.toLowerCase().includes(brand.toLowerCase())) set.add(brand);
  if (sku && text.includes(sku)) set.add(sku);
  for (const m of text.matchAll(/\b[A-Za-z]*\d[\w./-]*\b/g)) if (m[0].length >= 2) set.add(m[0]);
  return [...set].slice(0, 40);
}

function clean(f: unknown): Fields | null {
  if (!f || typeof f !== "object") return null;
  const o = f as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.trim().slice(0, MAX_NAME) : "";
  const description = typeof o.description === "string" ? o.description.trim().slice(0, MAX_DESCRIPTION) : "";
  const colors = Array.isArray(o.colors)
    ? o.colors.filter((c) => typeof c === "string").map((c) => (c as string).trim().slice(0, 60)).slice(0, MAX_COLORS)
    : [];
  return { name, description, colors };
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------
function systemPrompt(target: "ar" | "en", keep: string[]) {
  const keepLine = keep.length ? `These exact strings must appear unchanged if they are in the source: ${keep.map((k) => `"${k}"`).join(", ")}.` : "";
  if (target === "ar") {
    return `You are a senior e-commerce copywriter and translator for dealox, a fashion and lifestyle deals website for shoppers in Egypt and the Gulf.
Translate the product fields into Arabic.
Rules:
1. Detect the source language and return its ISO 639-1 code in "source_language".
2. Write natural, fluent, professional Modern Standard Arabic, as used by leading Arabic fashion retailers. Translate the meaning, not word for word. Avoid awkward literal phrasing.
3. Use established Arabic retail terminology, for example: shirt = قميص, T-shirt = تيشيرت, polo shirt = قميص بولو, trousers = بنطلون, jeans = جينز, shorts = شورت, dress = فستان, skirt = تنورة, jacket = جاكيت, coat = معطف, blazer = بليزر, hoodie = هودي, sweatshirt = سويت شيرت, jumper/knit = بلوفر تريكو, cardigan = كارديغان, trainers/sneakers = حذاء رياضي, sandals = صندل, boots = بوت, bag = حقيبة, tote bag = حقيبة توت, crossbody bag = حقيبة كروس, linen = كتان, cotton = قطن, wool = صوف, leather = جلد, faux leather = جلد صناعي, denim = دنيم, relaxed fit = قصة مريحة, regular fit = قصة عادية, slim fit = قصة ضيقة, oversized = قصة واسعة.
4. NAMES STAY IN LATIN CHARACTERS. Copy these EXACTLY as written in the source, letter for letter, in Latin script — never translate them and never transliterate them into Arabic letters:
   - brand names (e.g. Allbirds, Nike, Adidas, Zara, H&M, Massimo Dutti);
   - product line, model and collection names, usually capitalised words that name the product rather than describe it (e.g. Tree Runner, Air Max 90, Air Force 1, Stan Smith, Samba OG, Ultraboost, Join Life);
   - product codes, SKUs and style numbers;
   - size codes (S, M, XL, EU 42…), numbers, measurements, percentages and units.
   Wrong: "حذاء تري رانر" or "إير ماكس ٩٠". Right: "حذاء Tree Runner" and "حذاء Air Max 90".
   Write the rest of the sentence in natural Arabic around the Latin name (e.g. "Men's Tree Runner - Jet Black" → "حذاء Tree Runner للرجال - أسود فاحم"). Only ordinary descriptive words (colour, material, product type, fit, audience) are translated. ${keepLine}
5. Do not add, remove or invent any information, claims, materials or specifications. If a source field is empty, return an empty string.
6. Keep the description's paragraph breaks and bullet points. Do not add headings, emojis or marketing text.
7. The title must stay concise; you may reorder words so it reads naturally in Arabic.
8. "colors": return exactly the same number of items, in the same order, using common Arabic colour names (e.g. Black = أسود, White = أبيض, Ecru = أوف وايت, Navy = كحلي, Beige = بيج, Khaki = كاكي, Sage = أخضر مريمي, Burgundy = نبيتي). Translate fanciful colour names by meaning.
Return only JSON that matches the schema.`;
  }
  return `You are a senior e-commerce copywriter and translator for dealox, a fashion and lifestyle deals website.
Translate the product fields into English.
Rules:
1. Detect the source language and return its ISO 639-1 code in "source_language".
2. Write natural, professional English product copy as used by international fashion retailers. Translate the meaning, not word for word.
3. Keep EXACTLY as written, in Latin characters: brand names, product line / model / collection names (e.g. Tree Runner, Air Max 90, Stan Smith, Samba OG), product codes and SKUs, size codes, numbers, measurements, percentages and units. If the Arabic source writes a known brand or model name in Arabic letters, write its official Latin name (e.g. "نايكي إير ماكس" → "Nike Air Max"). ${keepLine}
4. Do not add, remove or invent any information. If a source field is empty, return an empty string.
5. Keep paragraph breaks and bullet points. No headings, emojis or marketing additions.
6. "colors": return exactly the same number of items, in the same order, using standard English colour names.
Return only JSON that matches the schema.`;
}

/** Ordered list of free models to try (GEMINI_MODEL can promote one of them). */
function geminiModelChain() {
  const preferred = Deno.env.get("GEMINI_MODEL")?.trim();
  const list = [...FREE_GEMINI_MODELS];
  const i = list.findIndex((m) => m.id === preferred);
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list; // a GEMINI_MODEL outside the free list is ignored on purpose
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Quota-friendly strategy (at most 3 calls per translation):
 *  - 500 / 503 (overloaded)  → wait 1.5 s, retry the SAME model once, then next model
 *  - 429 (rate/quota) or timeout or 404 (model not offered to this key) → next model at once
 *  - 400 / 401 / 403          → stop (bad key or bad request — retrying won't help)
 * Each attempt has its own timeout and the whole loop has a hard time budget.
 */
async function geminiTranslate(fields: Fields, target: "ar" | "en", keep: string[]): Promise<{ result: Translation; model: string; attempts: string[] }> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new ProviderError("not_configured", "Arabic translation is not set up yet: add the GEMINI_API_KEY secret in Supabase (free key from Google AI Studio).");

  const started = Date.now();
  const attempts: string[] = [];
  let sawRateLimit = false;
  let sawTimeout = false;

  const baseConfig = {
    temperature: 0.2,
    responseMimeType: "application/json",
    responseSchema: {
      type: "OBJECT",
      properties: {
        source_language: { type: "STRING" },
        name: { type: "STRING" },
        description: { type: "STRING" },
        colors: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["source_language", "name", "description", "colors"],
    },
  };
  const userText = JSON.stringify({ name: fields.name, description: fields.description, colors: fields.colors });

  for (const model of geminiModelChain()) {
    let busyRetried = false;
    let thinking = model.thinking;
    // inner loop: at most one busy-retry and one retry without thinking config
    for (let round = 0; round < 3; round++) {
      const remaining = GEMINI_TOTAL_BUDGET_MS - (Date.now() - started);
      if (remaining < GEMINI_MIN_ATTEMPT_MS) {
        attempts.push(`${model.id}: skipped (time budget)`);
        break;
      }
      const body = {
        systemInstruction: { parts: [{ text: systemPrompt(target, keep) }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: thinking ? { ...baseConfig, thinkingConfig: thinking } : baseConfig,
      };

      let res: Response;
      try {
        res = await timedFetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
          { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) },
          Math.min(GEMINI_ATTEMPT_TIMEOUT_MS, remaining),
        );
      } catch (e) {
        const code = e instanceof ProviderError ? e.code : "provider_error";
        attempts.push(`${model.id}: ${code}`);
        if (code === "timeout") sawTimeout = true;
        break; // timeout / network → next model
      }

      const data = await res.json().catch(() => null) as Record<string, unknown> | null;
      const msg = String((data?.error as Record<string, unknown>)?.message ?? `HTTP ${res.status}`);
      attempts.push(`${model.id}: HTTP ${res.status}`);

      if (res.status === 500 || res.status === 503) {
        if (!busyRetried) {
          busyRetried = true;
          await sleep(BUSY_RETRY_DELAY_MS);
          continue; // one retry on the same model
        }
        break; // still busy → next model
      }
      if (res.status === 429) {
        sawRateLimit = true;
        break; // don't burn quota retrying the same model
      }
      if (res.status === 404) break; // model not available to this key → next free model
      if (res.status === 400 && thinking && /thinking/i.test(msg)) {
        thinking = null; // model rejected the thinking setting → retry once without it
        continue;
      }
      if (res.status === 400 && /api key/i.test(msg)) throw new ProviderError("invalid_key", "The GEMINI_API_KEY secret is not valid.");
      if (res.status === 401 || res.status === 403) throw new ProviderError("invalid_key", `Gemini refused the API key (${msg}).`);
      if (!res.ok) throw new ProviderError("provider_error", `Gemini error: ${msg}`);

      const candidate = (data?.candidates as Record<string, unknown>[] | undefined)?.[0];
      const text = ((candidate?.content as Record<string, unknown>)?.parts as { text?: string; thought?: boolean }[] | undefined)
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("");
      if (!text) {
        const reason = String(candidate?.finishReason ?? (data?.promptFeedback as Record<string, unknown>)?.blockReason ?? "empty response");
        throw new ProviderError("bad_output", `Gemini returned no translation (${reason}). Please retry.`);
      }
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ProviderError("bad_output", "Gemini returned malformed output. Please retry.");
      }
      return {
        model: model.id,
        attempts,
        result: {
          source_language: String(parsed.source_language ?? "").slice(0, 8).toLowerCase(),
          name: String(parsed.name ?? ""),
          description: String(parsed.description ?? ""),
          colors: Array.isArray(parsed.colors) ? parsed.colors.map((c) => String(c)) : [],
        },
      };
    }
  }

  console.warn("translate-product: all free Gemini models failed", attempts);
  if (sawRateLimit) throw new ProviderError("rate_limited", "Gemini's free-tier limit was reached. Wait a minute and retry — your text is unchanged.");
  if (sawTimeout) throw new ProviderError("timeout", "Gemini's free service is slow right now. Please retry in a minute — your text is unchanged.");
  throw new ProviderError("busy", "Gemini's free service is busy right now. Please retry in a minute — your text is unchanged.");
}

// ---------------------------------------------------------------------------
// DeepL (backup provider)
// ---------------------------------------------------------------------------
const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const xmlUnescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function protect(text: string, keep: string[]) {
  let out = xmlEscape(text);
  for (const k of [...keep].sort((a, b) => b.length - a.length)) {
    const ek = xmlEscape(k);
    out = out.split(ek).join(`<keep>${ek}</keep>`);
  }
  return out.replace(/\n/g, "<br/>");
}
const unprotect = (text: string) => xmlUnescape(text.replace(/<br\s*\/?>/g, "\n").replace(/<\/?keep>/g, ""));

async function deeplTranslate(fields: Fields, target: "ar" | "en", keep: string[]): Promise<{ result: Translation; model: string }> {
  const key = Deno.env.get("DEEPL_API_KEY");
  if (!key) throw new ProviderError("not_configured", "TRANSLATION_PROVIDER is deepl but the DEEPL_API_KEY secret is missing.");
  const host = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const texts = [fields.name, fields.description, ...fields.colors].map((t) => protect(t || " ", keep));
  const res = await timedFetch(`${host}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texts, target_lang: target === "ar" ? "AR" : "EN-US", tag_handling: "xml", ignore_tags: ["keep"], formality: "prefer_more" }),
  });
  if (res.status === 403) throw new ProviderError("invalid_key", "DeepL refused the API key.");
  if (res.status === 429) throw new ProviderError("rate_limited", "DeepL rate limit reached. Please retry shortly.");
  if (res.status === 456) throw new ProviderError("quota_exceeded", "DeepL's free monthly character quota is used up.");
  if (!res.ok) throw new ProviderError("provider_error", `DeepL error (HTTP ${res.status}).`);
  const data = await res.json() as { translations: { text: string; detected_source_language: string }[] };
  const out = data.translations.map((t) => unprotect(t.text).trim());
  return {
    model: host.includes("free") ? "deepl-free" : "deepl-pro",
    result: {
      source_language: (data.translations[0]?.detected_source_language ?? "").toLowerCase(),
      name: fields.name ? out[0] : "",
      description: fields.description ? out[1] : "",
      colors: out.slice(2),
    },
  };
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("invalid_request", "Use POST.", 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: isAdmin, error: adminErr } = await supabase.rpc("is_admin");
  if (adminErr || isAdmin !== true) return fail("unauthorized", "Admin access is required.", 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_request", "Request body must be JSON.", 400);
  }
  const fields = clean(body.fields);
  if (!fields || (!fields.name && !fields.description && !fields.colors.length)) {
    return fail("invalid_request", "Nothing to translate: add a product name or description first.", 400);
  }
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 120) : "";
  const sku = typeof body.sku === "string" ? body.sku.trim().slice(0, 120) : "";

  const target: "ar" | "en" = arabicRatio(`${fields.name} ${fields.description}`) >= 0.4 ? "en" : "ar";
  const provider = (Deno.env.get("TRANSLATION_PROVIDER") ?? "gemini").toLowerCase() === "deepl" ? "deepl" : "gemini";
  const keep = protectedTokens(fields, brand, sku);
  const cacheKey = await sha256(JSON.stringify({ v: 1, provider, target, model: "free-chain-v3-latin-names", fields, keep }));

  // 1. Cache
  if (body.force !== true) {
    const { data: hit } = await supabase.from("translation_cache").select("result, model, source_language, hits").eq("cache_key", cacheKey).maybeSingle();
    if (hit) {
      await supabase.from("translation_cache").update({ hits: (hit.hits ?? 0) + 1, last_used_at: new Date().toISOString() }).eq("cache_key", cacheKey);
      return json({ ok: true, cached: true, provider, model: hit.model, source_language: hit.source_language, target_language: target, translation: hit.result, warnings: [] });
    }
  }

  // 2. Translate
  let out: { result: Translation; model: string; attempts?: string[] };
  try {
    out = provider === "deepl" ? await deeplTranslate(fields, target, keep) : await geminiTranslate(fields, target, keep);
  } catch (e) {
    if (e instanceof ProviderError) return fail(e.code, e.message);
    return fail("provider_error", "Translation failed unexpectedly. Please retry.");
  }

  // 3. Validate — never return something that silently lost content
  const r = out.result;
  if (fields.name && !r.name.trim()) return fail("bad_output", "The translation came back without a title. Please retry.");
  if (fields.description && !r.description.trim()) return fail("bad_output", "The translation came back without a description. Please retry.");
  if (r.colors.length !== fields.colors.length) {
    // keep colours aligned with the originals; untranslated slots stay empty
    r.colors = fields.colors.map((_, i) => r.colors[i] ?? "");
  }
  if (r.description.length > fields.description.length * 4 + 400) {
    return fail("bad_output", "The translation looked much longer than the original and was rejected. Please retry.");
  }
  const warnings: string[] = [];
  const translatedText = `${r.name}\n${r.description}`;
  const lost = keep.filter((k) => !translatedText.includes(k));
  if (lost.length) warnings.push(`Check these were kept unchanged: ${lost.join(", ")}`);

  const translation = { name: r.name.trim(), description: r.description.trim(), colors: r.colors.map((c) => c.trim()) };

  // 4. Cache (best effort)
  await supabase.from("translation_cache").upsert({
    cache_key: cacheKey,
    provider,
    model: out.model,
    source_language: r.source_language || null,
    target_language: target,
    result: translation,
  });

  return json({ ok: true, cached: false, provider, model: out.model, attempts: out.attempts ?? [], source_language: r.source_language, target_language: target, translation, warnings });
});
