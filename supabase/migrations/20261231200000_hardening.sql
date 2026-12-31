-- Hardening: limits on every query, a record of each hourly run, and retry state for banks and notifications.
-- Safe on a live database: new nullable columns and columns with constant defaults don't rewrite the table,
-- and lock_timeout means a busy table makes this file fail and roll back instead of making the app wait.
set lock_timeout = '4s';
set statement_timeout = '30s';

-- The server functions, the hourly jobs and future migrations connect as postgres, which had a 2-minute query limit
-- and no limit at all on an open transaction or on waiting for a lock.
alter role postgres set statement_timeout = '30s';
alter role postgres set lock_timeout = '8s';
alter role postgres set idle_in_transaction_session_timeout = '30s';

-- Banks: how many times in a row SimpleFIN has failed, and when to try again.
alter table public.bank_links add column if not exists fails int not null default 0;
alter table public.bank_links add column if not exists retry_at timestamptz;

-- Notifications: when the phone's wake-up was accepted. Empty means the next hourly run tries again.
alter table public.push_queue add column if not exists woke_at timestamptz;
update public.push_queue set woke_at = created_at where woke_at is null;

-- One row per hourly run. The health check reads it; the server clears rows after 14 days.
create table if not exists public.job_runs (
  id     bigserial primary key,
  job    text not null,
  at     timestamptz not null default now(),
  ok     boolean not null,
  ms     int,
  detail jsonb
);
create index if not exists job_runs_job_at on public.job_runs (job, at desc);
alter table public.job_runs enable row level security;
revoke all on public.job_runs from anon, authenticated;

-- pg_net gave up after 5 seconds, so a run that took longer was logged as failed while it was still working.
select cron.unschedule(jobid) from cron.job where jobname in ('tally-remind', 'tally-push', 'tally-tidy');
select cron.schedule(
  'tally-remind',
  '7 * * * *',
  $$select net.http_post(
      url := 'https://xklfnsqypmsqvcernpwq.supabase.co/functions/v1/remind',
      body := '{"tick":true}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-tally-tick', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'tally_tick_key')),
      timeout_milliseconds := 145000
    )$$
);
select cron.schedule(
  'tally-push',
  '17 * * * *',
  $$select net.http_post(
      url := 'https://xklfnsqypmsqvcernpwq.supabase.co/functions/v1/push',
      body := '{"tick":true}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-tally-tick', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'tally_tick_key')),
      timeout_milliseconds := 145000
    )$$
);
-- The scheduler keeps a row for every run forever; two weeks is plenty.
select cron.schedule('tally-tidy', '41 8 * * *', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);
