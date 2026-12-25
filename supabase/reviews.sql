-- IMI Design app · Google review requests
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- When a project is marked Complete, the daily job emails the client your Google review link,
-- then one gentle reminder a week later. Turn it on or off in Settings → Reminders & alerts.

alter table projects add column if not exists completed_at timestamptz;
alter table projects add column if not exists review_status text;      -- sent, reminded, reviewed, skipped
alter table projects add column if not exists review_sent_at timestamptz;
alter table projects add column if not exists review_reminded_at timestamptz;

-- note when a project becomes Complete, so the request goes out the next morning
create or replace function stamp_project_completed() returns trigger language plpgsql as $$
begin
  if new.status = 'complete' and (tg_op = 'INSERT' or old.status is distinct from 'complete') then new.completed_at := now(); end if;
  if new.status <> 'complete' then new.completed_at := null; end if;
  return new;
end $$;
drop trigger if exists projects_completed on projects;
create trigger projects_completed before insert or update of status on projects for each row execute function stamp_project_completed();

-- projects that were already complete before this feature: don't email those clients automatically
-- (you can still send them a request by hand from the project page)
update projects set review_status = 'skipped' where status = 'complete' and review_status is null and completed_at is null;
