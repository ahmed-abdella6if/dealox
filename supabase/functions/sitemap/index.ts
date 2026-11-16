// dealox · sitemap Edge Function (public)
// Serves an always-fresh sitemap.xml built from published brands, categories
// and products. vercel.json rewrites https://<site>/sitemap.xml to this function.
// Set the SITE_URL secret (e.g. https://dealox.com) so links use your domain.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const STATIC_PATHS = ["/", "/deals", "/brands", "/categories", "/new", "/best-discounts", "/popular", "/contact", "/privacy", "/terms", "/affiliate-disclosure"];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

Deno.serve(async (req) => {
  const reqUrl = new URL(req.url);
  const site = (Deno.env.get("SITE_URL") ?? reqUrl.searchParams.get("site") ?? "https://dealox.com").replace(/\/$/, "");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
  });

  const now = new Date().toISOString();
  const [brands, categories, products] = await Promise.all([
    supabase.from("brands").select("slug, updated_at").eq("is_active", true),
    supabase.from("categories").select("slug, updated_at, gender, parent:parent_id(slug)").eq("is_active", true),
    supabase
      .from("products")
      .select("slug, updated_at")
      .eq("status", "active")
      .eq("is_available", true)
      .or(`deal_expires_at.is.null,deal_expires_at.gt.${now}`)
      .order("updated_at", { ascending: false })
      .limit(45000),
  ]);

  const entries: { loc: string; lastmod?: string; priority: string; freq: string }[] = [
    ...STATIC_PATHS.map((p) => ({ loc: site + p, priority: p === "/" ? "1.0" : "0.8", freq: "daily" })),
    ...(brands.data ?? []).map((b) => ({ loc: `${site}/brands/${b.slug}`, lastmod: b.updated_at, priority: "0.7", freq: "daily" })),
    ...(categories.data ?? []).map((c: { slug: string; updated_at: string; gender: string | null; parent: { slug: string } | null }) => ({
      // Men / Women / Kids subcategories live at /categories/<main>/<gender>
      loc: c.gender && c.parent ? `${site}/categories/${c.parent.slug}/${c.gender}` : `${site}/categories/${c.slug}`,
      lastmod: c.updated_at,
      priority: "0.7",
      freq: "daily",
    })),
    ...(products.data ?? []).map((p) => ({ loc: `${site}/product/${p.slug}`, lastmod: p.updated_at, priority: "0.6", freq: "weekly" })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries
  .map((e) => {
    const sep = e.loc.includes("?") ? "&amp;" : "?";
    return `  <url>
    <loc>${esc(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : ""}
    <changefreq>${e.freq}</changefreq>
    <priority>${e.priority}</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${esc(e.loc)}${sep}lang=en"/>
    <xhtml:link rel="alternate" hreflang="ar" href="${esc(e.loc)}${sep}lang=ar"/>
  </url>`;
  })
  .join("\n")}
</urlset>`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
});
