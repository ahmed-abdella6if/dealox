-- 21. Site settings editable from the admin (Admin → Site settings).
-- One row per setting, with English and Arabic text. An empty value means
-- "use the built-in default text" from the site's translations.
-- First setting: hero_line — the slogan at the top of the home page.
-- Safe to re-run.

create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,60}$'),
  value_en    text check (value_en is null or char_length(value_en) <= 200),
  value_ar    text check (value_ar is null or char_length(value_ar) <= 200),
  updated_at  timestamptz not null default now()
);

drop trigger if exists site_settings_updated_at on public.site_settings;
create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;
drop policy if exists "site_settings: public read" on public.site_settings;
create policy "site_settings: public read" on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists "site_settings: admin insert" on public.site_settings;
create policy "site_settings: admin insert" on public.site_settings
  for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "site_settings: admin update" on public.site_settings;
create policy "site_settings: admin update" on public.site_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "site_settings: admin delete" on public.site_settings;
create policy "site_settings: admin delete" on public.site_settings
  for delete to authenticated using ((select public.is_admin()));
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
revoke insert, update, delete, truncate on public.site_settings from anon;
revoke truncate on public.site_settings from authenticated;

insert into public.site_settings (key) values ('hero_line') on conflict (key) do nothing;

notify pgrst, 'reload schema';
