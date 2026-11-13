-- =============================================================================
-- dealox · 12 · TRACKING PRIVACY + PRIVILEGE CLEAN-UP (audit follow-up 2026-11-13)
--  1. Network fingerprint uses ONLY cf-connecting-ip (set by Cloudflare, cannot
--     be forged by the client). The X-Forwarded-For / X-Real-IP fallbacks were
--     removed because a client can prepend arbitrary values to them.
--  2. IPv6 addresses are reduced to their /64 network before hashing, so one
--     household/device cannot rotate addresses to bypass the per-network limits.
--  3. Network hashes are deleted after 48 hours (pg_cron, hourly). De-duplication
--     only needs the last hour, so analytics totals are unaffected.
--  4. Signed-in users lose TRUNCATE (not covered by RLS) on every public table.
-- Safe to re-run.
-- =============================================================================

create or replace function public.request_client_hash()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  h    json;
  raw  text;
  addr inet;
  net  text;
  salt text;
begin
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;

  raw := nullif(btrim(h->>'cf-connecting-ip'), '');
  if raw is null then return null; end if;          -- no trusted header → no network fingerprint

  begin
    addr := raw::inet;
  exception when others then
    return null;
  end;

  if family(addr) = 6 then
    net := host(network(set_masklen(addr, 64))) || '/64';   -- whole IPv6 /64
  else
    net := host(addr);                                        -- single IPv4 address
  end if;

  select value into salt from public.app_secrets where name = 'tracking_salt';
  return encode(extensions.digest(net || '|' || current_date::text || '|' || coalesce(salt, ''), 'sha256'), 'hex');
end;
$$;
revoke all on function public.request_client_hash() from public, anon, authenticated;

-- ---------------------------------------------------------------- 48h retention
create or replace function public.purge_tracking_fingerprints()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n1 integer;
  n2 integer;
begin
  update public.product_views set client_hash = null
   where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n1 = row_count;
  update public.external_clicks set client_hash = null
   where client_hash is not null and created_at < now() - interval '48 hours';
  get diagnostics n2 = row_count;
  return n1 + n2;
end;
$$;
revoke all on function public.purge_tracking_fingerprints() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'dealox-purge-fingerprints';
select cron.schedule('dealox-purge-fingerprints', '17 * * * *', $$select public.purge_tracking_fingerprints();$$);
select public.purge_tracking_fingerprints();

-- ---------------------------------------------------------------- privileges
revoke truncate on all tables in schema public from authenticated, anon;
alter default privileges in schema public revoke truncate on tables from authenticated, anon;

notify pgrst, 'reload schema';
