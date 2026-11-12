-- =============================================================================
-- dealox · 10 · TRANSLATION CACHE
-- Stores completed machine translations (Gemini / DeepL) keyed by a SHA-256
-- fingerprint of the source text + provider + model + target language, so the
-- same product text is never sent for translation twice.
-- Written and read only by the translate-product Edge Function on behalf of an
-- admin. Not visible to visitors. Safe to re-run.
-- =============================================================================

create table if not exists public.translation_cache (
  cache_key       text primary key check (cache_key ~ '^[0-9a-f]{64}$'),
  provider        text not null check (provider in ('gemini', 'deepl')),
  model           text not null,
  source_language text,
  target_language text not null check (target_language in ('ar', 'en')),
  result          jsonb not null,
  hits            integer not null default 0,
  created_at      timestamptz not null default now(),
  last_used_at    timestamptz not null default now()
);

create index if not exists translation_cache_created_idx on public.translation_cache (created_at desc);

alter table public.translation_cache enable row level security;

drop policy if exists "translation_cache: admin all" on public.translation_cache;
create policy "translation_cache: admin all" on public.translation_cache
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.translation_cache from anon;

notify pgrst, 'reload schema';
