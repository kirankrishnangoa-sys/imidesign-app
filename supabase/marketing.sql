-- IMI Design app · Marketing contacts (architects, builders, owners) for the Marketing page.
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  firm text,
  audience text not null default 'architect' check (audience in ('architect','builder','owner','commercial','industrial','structural')),
  town text,
  email text,
  phone text,
  stage text not null default 'to_contact' check (stage in ('to_contact','emailed','replied','first_look','meeting','quoted','won','lost','dnc')),
  next_step text,
  next_date date,
  notes text,
  source text,
  created_at timestamptz default now()
);
create index if not exists leads_email on leads (lower(email));
alter table leads enable row level security;
drop policy if exists "managers" on leads;
create policy "managers" on leads for all using (is_manager()) with check (is_manager());
do $$ begin
  begin execute 'alter publication supabase_realtime add table leads'; exception when duplicate_object then null; end;
end $$;
