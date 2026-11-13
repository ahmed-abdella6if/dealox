// dealox · csp-report Edge Function (public, no JWT)
// Receives Content-Security-Policy violation reports from browsers and writes a
// short, sanitised line to the function logs (Supabase → Edge Functions → csp-report → Logs).
// Nothing is stored in the database. Bodies are size-capped and only known fields are kept.

const MAX_BODY = 16 * 1024;
const ALLOWED_ORIGINS = [/^https:\/\/dealox\.vercel\.app$/, /^https:\/\/dealox-[a-z0-9-]+-dealox\.vercel\.app$/, /^http:\/\/localhost:\d+$/];

const clip = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : typeof v === "number" ? v : undefined);

/** Strip query strings / fragments so no personal data ends up in logs. */
const stripUrl = (v: unknown) => {
  if (typeof v !== "string") return undefined;
  try {
    const u = new URL(v);
    return `${u.origin}${u.pathname}`.slice(0, 200);
  } catch {
    return v.slice(0, 60); // e.g. "inline", "eval"
  }
};

function normalise(r: Record<string, unknown>) {
  return {
    document: stripUrl(r["document-uri"] ?? r.documentURL),
    directive: clip(r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"], 60),
    blocked: stripUrl(r["blocked-uri"] ?? r.blockedURL),
    source: stripUrl(r["source-file"] ?? r.sourceFile),
    line: clip(r["line-number"] ?? r.lineNumber),
    disposition: clip(r.disposition, 20),
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const origin = req.headers.get("origin") ?? "";
  if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) return new Response(null, { status: 204 });

  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_BODY) return new Response(null, { status: 413 });
  const text = (await req.text()).slice(0, MAX_BODY);

  try {
    const data = JSON.parse(text);
    // report-uri format: { "csp-report": {...} }  ·  Reporting API: [{ type, body: {...} }, ...]
    const reports = Array.isArray(data)
      ? data.filter((x) => x?.type === "csp-violation").map((x) => x.body ?? {})
      : [data?.["csp-report"] ?? {}];
    for (const r of reports.slice(0, 10)) console.warn("CSP violation", JSON.stringify(normalise(r)));
  } catch {
    /* ignore malformed reports */
  }
  return new Response(null, { status: 204 });
});
