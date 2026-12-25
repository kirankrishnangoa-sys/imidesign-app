-- IMI Design app · meeting reminders schedule
-- Checks every 5 minutes for meetings starting soon and emails the reminder (30 minutes before, or as set on the meeting).
--
-- Before running this in the SQL Editor, replace (same values as in cron.sql):
--   PROJECT_REF   the part before .supabase.co in your Project URL (e.g. abcd1234)
--   CRON_SECRET   the value you saved as the CRON_SECRET secret
-- Safe to run again: it replaces the existing schedule.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'imi-design-meeting-reminders';

select cron.schedule(
  'imi-design-meeting-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := 'https://PROJECT_REF.supabase.co/functions/v1/meeting-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- To check it ran:   select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'imi-design-meeting-reminders') order by start_time desc limit 5;
-- To stop it:       select cron.unschedule('imi-design-meeting-reminders');
