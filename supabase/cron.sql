-- IMI Design app · daily automation schedule
-- Runs the daily-jobs function every morning at 9:00 am India time (03:30 UTC):
-- payment reminders, timesheet nudges and follow-up alerts.
--
-- Before running this in the SQL Editor, replace:
--   PROJECT_REF   the part before .supabase.co in your Project URL (e.g. abcd1234)
--   CRON_SECRET   the same value you saved as the CRON_SECRET secret for the function
-- Safe to run again: it replaces the existing schedule.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'imi-design-daily';

select cron.schedule(
  'imi-design-daily',
  '30 3 * * *',
  $$
  select net.http_post(
    url     := 'https://PROJECT_REF.supabase.co/functions/v1/daily-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- To check it ran:   select * from cron.job_run_details order by start_time desc limit 5;
-- To see replies:    select id, status_code, left(content::text, 300) from net._http_response order by id desc limit 5;
-- To stop it:       select cron.unschedule('imi-design-daily');
