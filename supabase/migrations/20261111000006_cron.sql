-- =============================================================================
-- dealox · 06 · SCHEDULED JOBS (pg_cron)
-- Marks deals as expired every 10 minutes. Public pages already hide expired
-- deals instantly; this job keeps the stored status accurate for the dashboard.
-- If pg_cron is unavailable on your plan, enable it under
-- Database → Extensions → pg_cron, then re-run this file.
-- =============================================================================

create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'dealox-expire-deals';

select cron.schedule('dealox-expire-deals', '*/10 * * * *', $$select public.expire_deals();$$);
