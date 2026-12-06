-- The hourly jobs that send reminders now prove they're the jobs: each call carries a random key
-- (x-tally-tick header) that the database makes once and keeps in Vault. The push and remind
-- functions read the same key and ignore a tick without it, so nobody else can trigger sends.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'tally_tick_key') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      'tally_tick_key',
      'Sent by the hourly tally-remind and tally-push jobs; checked by those functions');
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname in ('tally-remind', 'tally-push');
select cron.schedule(
  'tally-remind',
  '7 * * * *',
  $$select net.http_post(
      url := 'https://xklfnsqypmsqvcernpwq.supabase.co/functions/v1/remind',
      body := '{"tick":true}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-tally-tick', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'tally_tick_key'))
    )$$
);
select cron.schedule(
  'tally-push',
  '17 * * * *',
  $$select net.http_post(
      url := 'https://xklfnsqypmsqvcernpwq.supabase.co/functions/v1/push',
      body := '{"tick":true}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-tally-tick', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'tally_tick_key'))
    )$$
);
