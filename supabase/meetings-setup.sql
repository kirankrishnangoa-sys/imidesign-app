-- IMI Design app · Meetings: table, blocked time and private calendar links (all in one)
-- Run once in Supabase → SQL Editor. Safe to run again.


create table if not exists meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'online' check (kind in ('online','office','site')),   -- online, at our office, site visit
  starts_at timestamptz not null,
  duration_min int not null default 60,
  location text,                         -- address for office and site meetings
  meeting_link text,                     -- Google Meet / Zoom / Teams link for online meetings
  client_id uuid references clients(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  guests jsonb not null default '[]',    -- people outside the team: [{"name":"…","email":"…"}]
  member_ids uuid[] not null default '{}',
  notes text,
  status text not null default 'scheduled' check (status in ('scheduled','cancelled','done')),
  remind_min int not null default 30,    -- minutes before the start; 0 = no reminder
  sequence int not null default 0,       -- goes up with each change so calendars update the same event
  invite_sent_at timestamptz,
  reminder_sent_at timestamptz,
  created_by uuid references members(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meetings_start on meetings (starts_at);
alter table meetings enable row level security;
drop policy if exists "read" on meetings; drop policy if exists "write" on meetings;
create policy "read" on meetings for select using (is_member());
create policy "write" on meetings for all using (is_manager()) with check (is_manager());
do $$ begin
  begin execute 'alter publication supabase_realtime add table meetings'; exception when duplicate_object then null; end;
end $$;


-- 1. meetings can also be "blocked time" (drawing work, travel, personal) with no guests
alter table meetings drop constraint if exists meetings_kind_check;
alter table meetings add constraint meetings_kind_check check (kind in ('online','office','site','block'));

-- 2. each team member gets a private link that Google Calendar / iPhone / Outlook can subscribe to
create table if not exists calendar_feeds (
  member_id uuid primary key references members(id) on delete cascade,
  token text not null unique,
  created_at timestamptz default now()
);
alter table calendar_feeds enable row level security;
drop policy if exists "own" on calendar_feeds;
create policy "own" on calendar_feeds for all using (member_id = my_member_id()) with check (member_id = my_member_id());
