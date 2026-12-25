-- IMI Design app · calculation sheets and Fire NOC tracking
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.

-- design calculation sheets (Calculations in the app)
create table if not exists calc_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  number text,
  kind text not null,
  title text not null,
  inputs jsonb not null default '{}'::jsonb,
  notes text,
  checked_by text,
  prepared_by uuid,
  sheet_date date default current_date,
  drawing_id uuid references drawings(id) on delete set null,   -- the CA document in the drawing register
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table calc_sheets enable row level security;
alter table calc_sheets drop constraint if exists calc_sheets_kind_check;
alter table calc_sheets add constraint calc_sheets_kind_check check (kind in ('water','pipe','riser','pump','drain','fire','alarm','firereq','points','elecload','cable','lighting','earthing','hvacload','vent','duct'));
drop policy if exists "team" on calc_sheets;
create policy "team" on calc_sheets for all using (is_member()) with check (is_member());
do $$ begin
  begin execute 'alter publication supabase_realtime add table calc_sheets'; exception when duplicate_object then null; end;
end $$;

-- approvals: an inspection stage, and a document checklist (used for fire NOCs)
alter table approvals drop constraint if exists approvals_status_check;
alter table approvals add constraint approvals_status_check check (status in ('preparing','submitted','inspection','query','approved','rejected'));
alter table approvals add column if not exists checklist jsonb not null default '[]'::jsonb;
alter table approvals add column if not exists inspection_on date;
