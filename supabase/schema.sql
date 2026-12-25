-- ============================================================
-- IMI Design app — database setup (version 3)
-- Run this whole file once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing and refreshes the rules.
-- ============================================================

-- ---------- core ----------
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  name text not null,
  role text not null default 'staff' check (role in ('admin','manager','staff')),
  title text, phone text,
  bill_rate numeric not null default 0,
  capacity numeric not null default 40,
  joined date,
  active boolean not null default true,
  created_at timestamptz default now()
);
create table if not exists member_costs (
  member_id uuid primary key references members(id) on delete cascade,
  cost_rate numeric not null default 0
);

-- ---------- clients ----------
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_type text default 'Individual',
  contact_person text, email text, phone text,
  address text, city text, state_code text, pincode text,
  gstin text, pan text, source text, notes text,
  created_at timestamptz default now()
);
create table if not exists client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  name text not null,
  email text not null,
  phone text, designation text,
  is_billing boolean not null default false,
  portal_access boolean not null default false,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);
create index if not exists client_contacts_email on client_contacts (lower(email));

-- ---------- quotations and order confirmation ----------
create table if not exists quotations (
  id uuid primary key default gen_random_uuid(),
  number text not null,
  revision int not null default 0,
  client_id uuid references clients(id) on delete set null,
  title text not null,
  location text, project_type text, built_up_area numeric, area_unit text default 'sq ft',
  issue_date date not null,
  valid_until date,
  status text not null default 'draft' check (status in ('draft','sent','accepted','declined','confirmed')),
  fee_basis text not null default 'lump',
  project_cost numeric, fee_percent numeric,
  total_fee numeric not null default 0,
  stages jsonb not null default '[]'::jsonb,
  scope text, exclusions text, terms text,
  client_response text, responded_at timestamptz,
  oc_number text, oc_date date, client_ref text, oc_notes text,
  project_id uuid,
  sent_at timestamptz,
  created_at timestamptz default now()
);

-- ---------- projects ----------
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  number text,
  name text not null,
  client_id uuid references clients(id) on delete set null,
  quotation_id uuid references quotations(id) on delete set null,
  status text not null default 'active' check (status in ('active','hold','complete','cancelled')),
  color int not null default 1,
  location text, project_type text, built_up_area numeric, area_unit text default 'sq ft',
  manager_id uuid references members(id) on delete set null,
  start_date date, completion_date date,
  notes text,
  created_at timestamptz default now()
);
create table if not exists phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  fee numeric not null default 0,
  start_date date, end_date date,
  deliverables text,
  revisions_included int not null default 2,
  achieved_on date,
  unlock_override text, unlocked_by uuid,
  created_at timestamptz default now()
);
create table if not exists milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  phase_id uuid not null references phases(id) on delete cascade,
  name text not null,
  amount numeric not null default 0,
  trigger text not null default 'complete' check (trigger in ('start','complete')),
  sort int not null default 0,
  invoice_id uuid,
  created_at timestamptz default now()
);
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  title text not null, notes text,
  assignee_id uuid references members(id) on delete set null,
  due_date date,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  created_by uuid, done_at timestamptz,
  created_at timestamptz default now()
);

-- ---------- revisions ----------
create table if not exists change_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  number text,
  title text not null, description text,
  source text not null default 'client' check (source in ('client','team')),
  requested_by text,
  requested_on date not null default current_date,
  status text not null default 'requested' check (status in ('requested','approved','in_progress','done','rejected')),
  chargeable boolean not null default false,
  fee numeric not null default 0,
  invoice_id uuid,
  decided_on date,
  created_at timestamptz default now()
);
create table if not exists design_rounds (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  round int not null default 1,
  title text not null,
  presented_on date,
  options jsonb not null default '[]'::jsonb,
  status text not null default 'presented' check (status in ('draft','presented','approved','rework')),
  approved_option text, client_comment text, decided_on timestamptz, decided_by text,
  shared_with_client boolean not null default true,
  created_at timestamptz default now()
);

-- ---------- drawings ----------
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  path text not null unique,
  name text not null,
  size bigint, mime text,
  kind text not null default 'document',
  shared_with_client boolean not null default false,
  uploaded_by uuid,
  created_at timestamptz default now()
);
create table if not exists drawings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  number text not null,
  title text not null,
  discipline text not null default 'A',
  scale text, sheet_size text default 'A1',
  status text not null default 'in_progress' check (status in ('in_progress','for_approval','approved','for_construction','superseded')),
  created_at timestamptz default now()
);
create table if not exists drawing_revisions (
  id uuid primary key default gen_random_uuid(),
  drawing_id uuid not null references drawings(id) on delete cascade,
  rev text not null,
  rev_date date not null default current_date,
  description text,
  change_request_id uuid references change_requests(id) on delete set null,
  file_id uuid references files(id) on delete set null,
  by_member uuid,
  created_at timestamptz default now()
);
create table if not exists transmittals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  number text not null,
  issue_date date not null default current_date,
  issued_to text, purpose text default 'For approval',
  items jsonb not null default '[]'::jsonb,
  notes text,
  shared_with_client boolean not null default true,
  sent_at timestamptz,
  created_at timestamptz default now()
);

-- ---------- site ----------
create table if not exists site_visits (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  kind text not null default 'visit' check (kind in ('visit','meeting')),
  number text,
  visit_date date not null default current_date,
  location text, attendees text, summary text, observations text,
  actions jsonb not null default '[]'::jsonb,
  photo_ids jsonb not null default '[]'::jsonb,
  shared_with_client boolean not null default false,
  created_by uuid,
  created_at timestamptz default now()
);
create table if not exists certificates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  number text not null,
  kind text not null default 'Completion Certificate',
  issue_date date not null default current_date,
  addressed_to text,
  body text,
  shared_with_client boolean not null default true,
  sent_at timestamptz,
  created_at timestamptz default now()
);

-- ---------- finance ----------
create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null,
  project_id uuid references projects(id) on delete set null,
  client_id uuid references clients(id) on delete set null,
  issue_date date not null,
  due_date date,
  status text not null default 'draft' check (status in ('draft','issued','cancelled')),
  tax_rate numeric not null default 18,
  tax_mode text not null default 'gst',
  place_of_supply text,
  lines jsonb not null default '[]'::jsonb,
  notes text,
  sent_at timestamptz, sent_to text,
  created_at timestamptz default now()
);
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  paid_on date not null,
  amount numeric not null default 0,
  tds numeric not null default 0,
  mode text, reference text,
  tds_status text, tds_checked_on date,
  created_at timestamptz default now()
);
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references members(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  spent_on date not null,
  category text not null default 'Other',
  description text,
  amount numeric not null default 0,
  billable boolean not null default false,
  reimbursable boolean not null default true,
  status text not null default 'submitted' check (status in ('submitted','approved','rejected','reimbursed')),
  invoice_id uuid,
  created_at timestamptz default now()
);

-- ---------- people ----------
create table if not exists time_entries (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  work_date date not null,
  hours numeric not null check (hours >= 0 and hours <= 24),
  note text,
  created_at timestamptz default now()
);
create index if not exists time_entries_member_date on time_entries(member_id, work_date);
create table if not exists leaves (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  leave_type text not null default 'Casual',
  start_date date not null, end_date date not null,
  half_day boolean not null default false,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz default now()
);
create table if not exists holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null,
  name text not null
);

-- ---------- logs ----------
create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  project_id uuid references projects(id) on delete cascade,
  client_id uuid references clients(id) on delete cascade,
  actor text, kind text, text text
);
create index if not exists activity_project on activity(project_id, at desc);
create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  to_addr text, subject text, kind text, ref_id uuid,
  status text, error text, sent_by uuid
);

-- ============================================================
-- Who is signed in
-- ============================================================
create or replace function my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where user_id = auth.uid() and active limit 1 $$;
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active) $$;
create or replace function is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active and role in ('admin','manager')) $$;
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active and role = 'admin') $$;
-- client portal: which client accounts this login can see
create or replace function my_client_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select client_id from client_contacts where user_id = auth.uid() and portal_access $$;
create or replace function is_my_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p where p.id = pid and p.client_id in (select my_client_ids())) $$;

-- link a new login to the team member or client contact with the same email;
-- the very first person to sign up becomes the admin
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update members set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  update client_contacts set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  if not exists (select 1 from members) then
    insert into members (user_id, email, name, role)
    values (new.id, lower(new.email), initcap(split_part(new.email, '@', 1)), 'admin');
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function link_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(trim(new.email));
  if new.user_id is null then
    select id into new.user_id from auth.users where lower(email) = new.email limit 1;
  end if;
  return new;
end $$;
drop trigger if exists members_link on members;
create trigger members_link before insert or update of email on members
  for each row execute function link_member();
drop trigger if exists contacts_link on client_contacts;
create trigger contacts_link before insert or update of email on client_contacts
  for each row execute function link_member();

-- ============================================================
-- Client portal actions (the only things clients can change)
-- ============================================================
create or replace function client_respond_quotation(qid uuid, accept boolean, note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare q quotations;
begin
  select * into q from quotations where id = qid;
  if q.id is null or q.client_id not in (select my_client_ids()) then raise exception 'Not allowed'; end if;
  if q.status <> 'sent' then raise exception 'This quotation is no longer open'; end if;
  update quotations set status = case when accept then 'accepted' else 'declined' end,
    client_response = note, responded_at = now() where id = qid;
  insert into activity (client_id, actor, kind, text)
    values (q.client_id, 'Client', 'quotation', 'Client ' || case when accept then 'accepted' else 'declined' end || ' quotation ' || q.number);
end $$;

create or replace function client_decide_design(rid uuid, option_key text, approve boolean, comment text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r design_rounds;
begin
  select * into r from design_rounds where id = rid;
  if r.id is null or not r.shared_with_client or not is_my_project(r.project_id) then raise exception 'Not allowed'; end if;
  if r.status <> 'presented' then raise exception 'This round has already been decided'; end if;
  update design_rounds set status = case when approve then 'approved' else 'rework' end,
    approved_option = case when approve then option_key else null end,
    client_comment = comment, decided_on = now(),
    decided_by = (select name from client_contacts where user_id = auth.uid() limit 1)
  where id = rid;
  insert into activity (project_id, actor, kind, text)
    values (r.project_id, 'Client', 'design', 'Client ' || case when approve then 'approved option ' || coalesce(option_key, '') else 'asked for rework on' end || ' in "' || r.title || '"');
end $$;

create or replace function client_raise_change(pid uuid, ph uuid, title text, description text) returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid; n int;
begin
  if not is_my_project(pid) then raise exception 'Not allowed'; end if;
  select count(*) + 1 into n from change_requests where project_id = pid;
  insert into change_requests (project_id, phase_id, number, title, description, source, requested_by, status)
  values (pid, ph, 'CR-' || lpad(n::text, 2, '0'), title, description, 'client',
    (select name from client_contacts where user_id = auth.uid() limit 1), 'requested')
  returning id into new_id;
  insert into activity (project_id, actor, kind, text) values (pid, 'Client', 'change', 'Client raised change request: ' || title);
  return new_id;
end $$;

-- ============================================================
-- Access rules
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array['settings','members','member_costs','clients','client_contacts','quotations','projects','phases',
    'milestones','tasks','change_requests','design_rounds','files','drawings','drawing_revisions','transmittals',
    'site_visits','certificates','invoices','payments','expenses','time_entries','leaves','holidays','activity','email_log']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read" on %I', t);
    execute format('drop policy if exists "client read" on %I', t);
    execute format('drop policy if exists "write" on %I', t);
    execute format('drop policy if exists "insert" on %I', t);
    execute format('drop policy if exists "update" on %I', t);
    execute format('drop policy if exists "delete" on %I', t);
  end loop;
end $$;

-- settings: team reads, clients read (letterhead, bank details), admins change
create policy "read" on settings for select using (is_member() or exists (select 1 from my_client_ids()));
create policy "write" on settings for all using (is_admin()) with check (is_admin());
create policy "read" on members for select using (is_member());
create policy "write" on members for all using (is_admin()) with check (is_admin());
create policy "read" on member_costs for select using (is_manager());
create policy "write" on member_costs for all using (is_admin()) with check (is_admin());
create policy "read" on holidays for select using (is_member());
create policy "write" on holidays for all using (is_admin()) with check (is_admin());

-- clients and quotations: managers; clients see their own
create policy "read" on clients for select using (is_member() or id in (select my_client_ids()));
create policy "write" on clients for all using (is_manager()) with check (is_manager());
create policy "read" on client_contacts for select using (is_member() or client_id in (select my_client_ids()));
create policy "write" on client_contacts for all using (is_manager()) with check (is_manager());
create policy "read" on quotations for select using (is_manager() or (status <> 'draft' and client_id in (select my_client_ids())));
create policy "write" on quotations for all using (is_manager()) with check (is_manager());

-- projects: team reads; managers change; clients read their own
create policy "read" on projects for select using (is_member() or client_id in (select my_client_ids()));
create policy "write" on projects for all using (is_manager()) with check (is_manager());
create policy "read" on phases for select using (is_member() or is_my_project(project_id));
create policy "write" on phases for all using (is_manager()) with check (is_manager());
create policy "read" on milestones for select using (is_member() or is_my_project(project_id));
create policy "write" on milestones for all using (is_manager()) with check (is_manager());

-- tasks: team reads all; anyone on the team adds; assignee or managers update
create policy "read" on tasks for select using (is_member());
create policy "insert" on tasks for insert with check (is_member());
create policy "update" on tasks for update using (is_manager() or assignee_id = my_member_id() or created_by = my_member_id()) with check (is_member());
create policy "delete" on tasks for delete using (is_manager() or created_by = my_member_id());

-- revisions: team works on them; clients see their project's; clients act only through the functions above
create policy "read" on change_requests for select using (is_member() or is_my_project(project_id));
create policy "write" on change_requests for all using (is_member()) with check (is_member());
create policy "read" on design_rounds for select using (is_member() or (shared_with_client and status <> 'draft' and is_my_project(project_id)));
create policy "write" on design_rounds for all using (is_member()) with check (is_member());

-- drawings and files: team works on them; clients see what has been issued or shared
create policy "read" on files for select using (is_member() or (shared_with_client and is_my_project(project_id)));
create policy "write" on files for all using (is_member()) with check (is_member());
create policy "read" on drawings for select using (is_member() or (is_my_project(project_id) and exists (
  select 1 from transmittals t where t.project_id = drawings.project_id and t.shared_with_client
    and t.items @> jsonb_build_array(jsonb_build_object('drawing_id', drawings.id::text)))));
create policy "write" on drawings for all using (is_member()) with check (is_member());
create policy "read" on drawing_revisions for select using (is_member() or exists (
  select 1 from transmittals t join drawings d on d.id = drawing_revisions.drawing_id
  where t.project_id = d.project_id and t.shared_with_client and is_my_project(d.project_id)
    and t.items @> jsonb_build_array(jsonb_build_object('rev_id', drawing_revisions.id::text))));
create policy "write" on drawing_revisions for all using (is_member()) with check (is_member());
create policy "read" on transmittals for select using (is_member() or (shared_with_client and is_my_project(project_id)));
create policy "write" on transmittals for all using (is_member()) with check (is_member());

-- site visits and certificates
create policy "read" on site_visits for select using (is_member() or (shared_with_client and is_my_project(project_id)));
create policy "write" on site_visits for all using (is_member()) with check (is_member());
create policy "read" on certificates for select using (is_member() or (shared_with_client and is_my_project(project_id)));
create policy "write" on certificates for all using (is_manager()) with check (is_manager());

-- finance: managers; clients see their issued invoices and payments
create policy "read" on invoices for select using (is_manager() or (status = 'issued' and client_id in (select my_client_ids())));
create policy "write" on invoices for all using (is_manager()) with check (is_manager());
create policy "read" on payments for select using (is_manager() or exists (
  select 1 from invoices i where i.id = payments.invoice_id and i.status = 'issued' and i.client_id in (select my_client_ids())));
create policy "write" on payments for all using (is_manager()) with check (is_manager());
create policy "read" on expenses for select using (is_manager() or member_id = my_member_id());
create policy "insert" on expenses for insert with check (is_manager() or (member_id = my_member_id() and status = 'submitted'));
create policy "update" on expenses for update using (is_manager() or (member_id = my_member_id() and status = 'submitted')) with check (is_manager() or (member_id = my_member_id() and status = 'submitted'));
create policy "delete" on expenses for delete using (is_manager() or (member_id = my_member_id() and status = 'submitted'));

-- time and leave
create policy "read" on time_entries for select using (is_member());
create policy "insert" on time_entries for insert with check (is_manager() or member_id = my_member_id());
create policy "update" on time_entries for update using (is_manager() or member_id = my_member_id()) with check (is_manager() or member_id = my_member_id());
create policy "delete" on time_entries for delete using (is_manager() or member_id = my_member_id());
create policy "read" on leaves for select using (is_member());
create policy "insert" on leaves for insert with check (is_manager() or (member_id = my_member_id() and status = 'pending'));
create policy "update" on leaves for update using (is_manager() or (member_id = my_member_id() and status = 'pending')) with check (is_manager() or (member_id = my_member_id() and status = 'pending'));
create policy "delete" on leaves for delete using (is_manager() or (member_id = my_member_id() and status = 'pending'));

-- logs
create policy "read" on activity for select using (is_member() or is_my_project(project_id) or client_id in (select my_client_ids()));
create policy "insert" on activity for insert with check (is_member());
create policy "read" on email_log for select using (is_manager());
create policy "insert" on email_log for insert with check (is_manager());

grant execute on function client_respond_quotation(uuid, boolean, text) to authenticated;
grant execute on function client_decide_design(uuid, text, boolean, text) to authenticated;
grant execute on function client_raise_change(uuid, uuid, text, text) to authenticated;

-- ============================================================
-- File storage (drawings, photos, signed documents)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)
on conflict (id) do update set public = false;

drop policy if exists "team files" on storage.objects;
drop policy if exists "client files" on storage.objects;
create policy "team files" on storage.objects for all to authenticated
  using (bucket_id = 'files' and is_member()) with check (bucket_id = 'files' and is_member());
-- a client may download a file if it is shared with them, or is a drawing revision on an issue sheet shared with them
create or replace function client_can_read_file(object_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from files f where f.path = object_path and (
      (f.shared_with_client and is_my_project(f.project_id))
      or exists (select 1 from drawing_revisions dr join drawings d on d.id = dr.drawing_id
                 join transmittals t on t.project_id = d.project_id and t.shared_with_client
                   and t.items @> jsonb_build_array(jsonb_build_object('rev_id', dr.id::text))
                 where dr.file_id = f.id and is_my_project(d.project_id))))
$$;
create policy "client files" on storage.objects for select to authenticated
  using (bucket_id = 'files' and client_can_read_file(name));

-- ============================================================
-- Live updates
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array['settings','members','member_costs','clients','client_contacts','quotations','projects','phases',
    'milestones','tasks','change_requests','design_rounds','files','drawings','drawing_revisions','transmittals',
    'site_visits','certificates','invoices','payments','expenses','time_entries','leaves','holidays','activity']
  loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ============================================================
-- Version 4 additions: enquiries, approvals, consultants and contractors,
-- tenders and bills, drawing comments, workload planning, notifications, reminders.
-- (Safe to run on an existing database: it only adds what is missing.)
-- ============================================================

create table if not exists enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text, email text, source text,
  project_type text, location text, area text, budget text, brief text, came_from text,
  status text not null default 'new' check (status in ('new','contacted','meeting','quoting','won','lost')),
  next_follow_up date, assigned_to uuid references members(id) on delete set null,
  client_id uuid references clients(id) on delete set null,
  quotation_id uuid references quotations(id) on delete set null,
  lost_reason text, log jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

create table if not exists approvals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  authority text not null, application text not null,
  reference_no text,
  status text not null default 'preparing' check (status in ('preparing','submitted','query','approved','rejected')),
  submitted_on date, next_follow_up date, expected_by date, approved_on date, valid_until date,
  fees numeric not null default 0,
  notes text, log jsonb not null default '[]'::jsonb, file_ids jsonb not null default '[]'::jsonb,
  shared_with_client boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists partners (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'consultant' check (kind in ('consultant','contractor','vendor')),
  name text not null, firm text, discipline text,
  email text, phone text, address text, gstin text, pan text, notes text,
  created_at timestamptz default now()
);
create table if not exists project_partners (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  partner_id uuid not null references partners(id) on delete cascade,
  role text, scope text,
  fee numeric not null default 0,
  paid_by text not null default 'firm' check (paid_by in ('firm','client')),
  created_at timestamptz default now()
);
create table if not exists partner_payments (
  id uuid primary key default gen_random_uuid(),
  project_partner_id uuid not null references project_partners(id) on delete cascade,
  paid_on date not null, amount numeric not null default 0, tds numeric not null default 0,
  reference text, created_at timestamptz default now()
);
create table if not exists tenders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  package text not null,
  issued_on date, due_on date,
  status text not null default 'open' check (status in ('draft','open','evaluating','awarded','cancelled')),
  estimate numeric,
  bids jsonb not null default '[]'::jsonb,
  awarded_partner_id uuid references partners(id) on delete set null, awarded_amount numeric,
  notes text, created_at timestamptz default now()
);
create table if not exists contractor_bills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  partner_id uuid not null references partners(id) on delete cascade,
  tender_id uuid references tenders(id) on delete set null,
  number text not null, bill_date date not null, period_to date,
  claimed_to_date numeric not null default 0,
  certified_to_date numeric not null default 0,
  retention_pct numeric not null default 5,
  deductions numeric not null default 0,
  previous_certified numeric not null default 0,
  net_payable numeric not null default 0,
  status text not null default 'received' check (status in ('received','reviewing','certified','rejected')),
  certified_on date, notes text,
  shared_with_client boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists drawing_comments (
  id uuid primary key default gen_random_uuid(),
  drawing_id uuid not null references drawings(id) on delete cascade,
  rev_id uuid references drawing_revisions(id) on delete set null,
  author_kind text not null default 'team' check (author_kind in ('team','client')),
  author_name text, user_id uuid,
  text text not null, resolved boolean not null default false,
  created_at timestamptz default now()
);
alter table drawing_revisions add column if not exists client_status text;
alter table drawing_revisions add column if not exists client_decided_by text;
alter table drawing_revisions add column if not exists client_decided_at timestamptz;

create table if not exists allocations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  week_start date not null,
  hours numeric not null default 0,
  unique (member_id, project_id, week_start)
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  kind text, text text not null, link text,
  read boolean not null default false,
  created_at timestamptz default now()
);
create index if not exists notifications_member on notifications(member_id, created_at desc);

create table if not exists reminders_sent (
  ref text not null, stage text not null, sent_at timestamptz default now(),
  primary key (ref, stage)
);
alter table invoices add column if not exists reminders_paused boolean not null default false;

-- ---------- access rules for the new tables ----------
do $$
declare t text;
begin
  foreach t in array array['enquiries','approvals','partners','project_partners','partner_payments','tenders','contractor_bills',
                           'drawing_comments','allocations','notifications','reminders_sent']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read" on %I', t);
    execute format('drop policy if exists "write" on %I', t);
    execute format('drop policy if exists "insert" on %I', t);
    execute format('drop policy if exists "update" on %I', t);
    execute format('drop policy if exists "delete" on %I', t);
  end loop;
end $$;

create policy "read" on enquiries for select using (is_manager());
create policy "write" on enquiries for all using (is_manager()) with check (is_manager());
create policy "read" on approvals for select using (is_member() or (shared_with_client and is_my_project(project_id)));
create policy "write" on approvals for all using (is_member()) with check (is_member());
create policy "read" on partners for select using (is_member() or exists (
  select 1 from contractor_bills b where b.partner_id = partners.id and b.status = 'certified' and b.shared_with_client and is_my_project(b.project_id)));
create policy "write" on partners for all using (is_manager()) with check (is_manager());
create policy "read" on project_partners for select using (is_manager());
create policy "write" on project_partners for all using (is_manager()) with check (is_manager());
create policy "read" on partner_payments for select using (is_manager());
create policy "write" on partner_payments for all using (is_manager()) with check (is_manager());
create policy "read" on tenders for select using (is_manager());
create policy "write" on tenders for all using (is_manager()) with check (is_manager());
create policy "read" on contractor_bills for select using (is_manager() or (status = 'certified' and shared_with_client and is_my_project(project_id)));
create policy "write" on contractor_bills for all using (is_manager()) with check (is_manager());
create policy "read" on drawing_comments for select using (is_member() or exists (
  select 1 from drawings d where d.id = drawing_comments.drawing_id and is_my_project(d.project_id)));
create policy "write" on drawing_comments for all using (is_member()) with check (is_member());
create policy "read" on allocations for select using (is_member());
create policy "write" on allocations for all using (is_manager()) with check (is_manager());
create policy "read" on notifications for select using (member_id = my_member_id());
create policy "update" on notifications for update using (member_id = my_member_id()) with check (member_id = my_member_id());
create policy "delete" on notifications for delete using (member_id = my_member_id());
create policy "insert" on notifications for insert with check (is_member());
create policy "read" on reminders_sent for select using (is_manager());

-- ---------- client actions on drawings ----------
create or replace function client_comment_drawing(did uuid, rid uuid, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare d drawings; new_id uuid;
begin
  select * into d from drawings where id = did;
  if d.id is null or not is_my_project(d.project_id) then raise exception 'Not allowed'; end if;
  if coalesce(trim(body), '') = '' then raise exception 'Write a comment first'; end if;
  insert into drawing_comments (drawing_id, rev_id, author_kind, author_name, user_id, text)
  values (did, rid, 'client', (select name from client_contacts where user_id = auth.uid() limit 1), auth.uid(), left(body, 2000))
  returning id into new_id;
  return new_id;
end $$;
create or replace function client_decide_drawing(rid uuid, approve boolean, note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r drawing_revisions; d drawings; who text;
begin
  select * into r from drawing_revisions where id = rid;
  select * into d from drawings where id = r.drawing_id;
  if r.id is null or not is_my_project(d.project_id) then raise exception 'Not allowed'; end if;
  who := (select name from client_contacts where user_id = auth.uid() limit 1);
  update drawing_revisions set client_status = case when approve then 'approved' else 'changes' end,
    client_decided_by = who, client_decided_at = now() where id = rid;
  if approve then update drawings set status = 'approved' where id = d.id and status in ('in_progress','for_approval'); end if;
  if coalesce(trim(note), '') <> '' then
    insert into drawing_comments (drawing_id, rev_id, author_kind, author_name, user_id, text) values (d.id, rid, 'client', who, auth.uid(), left(note, 2000));
  end if;
  insert into activity (project_id, actor, kind, text) values (d.project_id, 'Client', 'drawing',
    'Client ' || case when approve then 'approved ' else 'asked for changes to ' end || d.number || ' ' || r.rev);
end $$;
grant execute on function client_comment_drawing(uuid, uuid, text) to authenticated;
grant execute on function client_decide_drawing(uuid, boolean, text) to authenticated;

-- ---------- notifications, written by the database itself ----------
create or replace function notify_members(ids uuid[], kind text, body text, link text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (member_id, kind, text, link)
  select distinct x, kind, body, link from unnest(ids) as x where x is not null $$;
create or replace function manager_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from members where active and role in ('admin','manager') $$;
create or replace function lead_of(pid uuid) returns uuid
language sql stable security definer set search_path = public as $$ select manager_id from projects where id = pid $$;

create or replace function trg_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare pname text; d drawings; r record;
begin
  -- each table is handled in its own block so no column is read from the wrong table
  if tg_table_name = 'change_requests' then
    if tg_op = 'INSERT' then
      if new.source = 'client' then
        select name into pname from projects where id = new.project_id;
        perform notify_members(manager_ids() || lead_of(new.project_id), 'change', 'Client asked for a change on ' || pname || ': ' || new.title, '#/projects/' || new.project_id || '?tab=revisions');
      end if;
    end if;
  elsif tg_table_name = 'design_rounds' then
    if tg_op = 'UPDATE' then
      if old.status = 'presented' and new.status in ('approved','rework') then
        select name into pname from projects where id = new.project_id;
        perform notify_members(manager_ids() || lead_of(new.project_id), 'design', case when new.status = 'approved' then 'Client approved option ' || coalesce(new.approved_option, '') || ' in "' || new.title || '" (' || pname || ')' else 'Client asked for rework on "' || new.title || '" (' || pname || ')' end, '#/projects/' || new.project_id || '?tab=revisions');
      end if;
    end if;
  elsif tg_table_name = 'quotations' then
    if tg_op = 'UPDATE' then
      if old.status = 'sent' and new.status in ('accepted','declined') then
        perform notify_members(manager_ids(), 'quotation', 'Quotation ' || new.number || ' (' || new.title || ') was ' || new.status || ' by the client', '#/quotations/' || new.id);
      end if;
    end if;
  elsif tg_table_name = 'drawing_comments' then
    if tg_op = 'INSERT' then
      if new.author_kind = 'client' then
        select * into d from drawings where id = new.drawing_id;
        perform notify_members(manager_ids() || lead_of(d.project_id), 'drawing', coalesce(new.author_name, 'Client') || ' commented on ' || d.number || ': ' || left(new.text, 80), '#/projects/' || d.project_id || '?tab=drawings');
      end if;
    end if;
  elsif tg_table_name = 'drawing_revisions' then
    if tg_op = 'UPDATE' then
      if new.client_status is distinct from old.client_status and new.client_status is not null then
        select * into d from drawings where id = new.drawing_id;
        perform notify_members(manager_ids() || lead_of(d.project_id) || new.by_member, 'drawing', 'Client ' || case when new.client_status = 'approved' then 'approved ' else 'asked for changes to ' end || d.number || ' ' || new.rev, '#/projects/' || d.project_id || '?tab=drawings');
      end if;
    end if;
  elsif tg_table_name = 'payments' then
    if tg_op = 'INSERT' then
      perform notify_members(manager_ids(), 'payment', 'Payment of ₹' || to_char(new.amount, 'FM99,99,99,999') || ' recorded for ' || coalesce((select number from invoices where id = new.invoice_id), 'an invoice'), '#/invoices/' || new.invoice_id);
    end if;
  elsif tg_table_name = 'tasks' then
    if new.assignee_id is not null and new.assignee_id is distinct from my_member_id() then
      if tg_op = 'INSERT' then
        perform notify_members(array[new.assignee_id], 'task', 'New task for you: ' || new.title || coalesce(' (due ' || to_char(new.due_date, 'DD Mon') || ')', ''), '#/tasks');
      elsif new.assignee_id is distinct from old.assignee_id then
        perform notify_members(array[new.assignee_id], 'task', 'New task for you: ' || new.title || coalesce(' (due ' || to_char(new.due_date, 'DD Mon') || ')', ''), '#/tasks');
      end if;
    end if;
  elsif tg_table_name = 'leaves' then
    if tg_op = 'INSERT' then
      perform notify_members(manager_ids(), 'leave', coalesce((select name from members where id = new.member_id), 'Someone') || ' requested ' || new.leave_type || ' leave from ' || to_char(new.start_date, 'DD Mon'), '#/leave');
    elsif new.status is distinct from old.status and new.status <> 'pending' then
      perform notify_members(array[new.member_id], 'leave', 'Your leave from ' || to_char(new.start_date, 'DD Mon') || ' was ' || case when new.status = 'approved' then 'approved' else 'declined' end, '#/leave');
    end if;
  elsif tg_table_name = 'expenses' then
    if tg_op = 'UPDATE' then
      if new.status is distinct from old.status and new.member_id is not null then
        perform notify_members(array[new.member_id], 'expense', 'Your expense "' || coalesce(new.description, new.category) || '" is now ' || new.status, '#/expenses');
      end if;
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['change_requests','design_rounds','quotations','drawing_comments','drawing_revisions','payments','tasks','leaves','expenses']
  loop
    execute format('drop trigger if exists notify_%s on %I', t, t);
    execute format('create trigger notify_%s after insert or update on %I for each row execute function trg_notify()', t, t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['enquiries','approvals','partners','project_partners','partner_payments','tenders','contractor_bills','drawing_comments','allocations','notifications']
  loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ============================================================
-- v5 · Website blog (written in the app, published to imidesign.in)
-- ============================================================
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  seo_title text,
  excerpt text not null default '',
  keywords text,
  category text not null default 'MEP & Fire',
  tags text[] not null default '{}',
  services text[] not null default '{}',
  author text,
  cover_url text, cover_alt text, cover_w int, cover_h int,
  body_md text not null default '',
  body_html text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  publish_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_at timestamptz default now()
);
create table if not exists site_publishes (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  status text, message text, files int, by_name text
);
alter table blog_posts enable row level security;
alter table site_publishes enable row level security;
drop policy if exists "read" on blog_posts; drop policy if exists "write" on blog_posts;
drop policy if exists "read" on site_publishes;
create policy "read" on blog_posts for select using (is_member());
create policy "write" on blog_posts for all using (is_manager()) with check (is_manager());
create policy "read" on site_publishes for select using (is_manager());

-- images for the website live in a public bucket (they are published on the website anyway)
insert into storage.buckets (id, name, public, file_size_limit)
values ('site-media', 'site-media', true, 10485760)
on conflict (id) do update set public = true;
drop policy if exists "site media write" on storage.objects;
create policy "site media write" on storage.objects for all to authenticated
  using (bucket_id = 'site-media' and is_manager()) with check (bucket_id = 'site-media' and is_manager());

do $$ begin
  begin execute 'alter publication supabase_realtime add table blog_posts'; exception when duplicate_object then null; end;
end $$;


-- IMI Design · website projects (Website → Projects in the app)
-- Run once in Supabase → SQL Editor. Safe to run again: it won't duplicate or overwrite projects you've edited.

create table if not exists site_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sort_order int not null default 100,
  title text not null,                 -- card title on the Projects page
  short text,                          -- short name for menus, e.g. "Villa plumbing, Arossim"
  heading text,                        -- big heading on the project page (defaults to the title)
  seo_title text,
  excerpt text not null default '',    -- meta description for Google
  keywords text,
  location text,
  summary text not null default '',    -- one or two lines under the card title
  lede text not null default '',       -- introduction under the page heading
  services text[] not null default '{}',
  facts jsonb not null default '[]',   -- [["Location","Vasco da Gama"],["Service","…"]]
  faqs jsonb not null default '[]',    -- [["Question","Answer"]]
  cover_url text, cover_alt text, cover_w int, cover_h int,
  body_md text not null default '',
  body_html text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  updated_at timestamptz not null default now(),
  created_at timestamptz default now()
);
alter table site_projects enable row level security;
drop policy if exists "read" on site_projects; drop policy if exists "write" on site_projects;
create policy "read" on site_projects for select using (is_member());
create policy "write" on site_projects for all using (is_manager()) with check (is_manager());
do $$ begin
  begin execute 'alter publication supabase_realtime add table site_projects'; exception when duplicate_object then null; end;
end $$;

insert into site_projects (slug, sort_order, title, short, heading, seo_title, excerpt, keywords, location, summary, lede, services, facts, faqs, cover_url, cover_alt, cover_w, cover_h, body_md, body_html, status) values
('fire-protection-dabolim', 1, 'Fire protection design for a residential and commercial building, Dabolim', 'Fire protection, Dabolim', 'Fire protection design for a residential and commercial building in Dabolim', 'Fire Protection Design, Dabolim, Goa | IMI Design Project', 'Fire protection design to NBC 2016 and IS 15105 for a basement plus six-floor building in Dabolim, Goa: downcomer, sprinklers and terrace fire pump.', 'fire protection design Goa, fire fighting design Dabolim, downcomer system NBC, sprinkler design basement parking, fire NOC drawings Goa, IS 15105', 'Dabolim, Mormugao, Goa', 'Downcomer, hose reels, basement and shop sprinklers, terrace tank and fire pump for a building with basement parking, ground-floor shops and six upper floors.', 'Basement parking, shops on the ground floor and apartments on six floors above. We designed the complete fire protection system to the National Building Code for its height and occupancy.', array['services/fire-protection-design/']::text[], '[["Location","Dabolim, Mormugao, Goa"],["Service","Fire protection design"],["Building","Basement, ground and six floors"],["Codes","NBC 2016 Part 4, IS 15105:2021, IS 3844, IS 13039"],["Package","6 A0 sheets, March 2026"]]'::jsonb, '[["Which fire protection system does a 15 to 35 m building need under NBC 2016?","It depends on the occupancy and height. For this building, the NBC 2016 minimum requirements called for a downcomer with landing valves, first-aid hose reels on every floor, fire extinguishers, a terrace fire water tank, and sprinklers in the basement and designated areas. We check the table for each building''s occupancy and height."],["Why was a terrace fire pump needed?","The terrace tank could not give the minimum residual pressure required at the upper outlets by gravity alone, so a terrace pump keeps the downcomer pressurised."]]'::jsonb, '/projects/dabolim-fire-schematic.png', 'Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet', 1000, 1702, '## The brief

The building sits in the 15 to 35 metre height category of NBC 2016, with apartments above a commercial ground floor and a basement car park. The owner needed a complete fire protection design that the contractor could build from and that would support the fire NOC application.

## What we designed

- A downcomer system with landing valves and first-aid hose reels on every floor
- Wet-pipe automatic sprinklers: ordinary hazard in the basement car park and light hazard in the ground-floor shops
- A terrace fire water tank with a terrace fire pump and bypass, because gravity head alone could not give the required pressure at the upper outlets
- A fire brigade inlet at road level and floor control stations with flow switches
- Fire extinguishers on every floor
- Hydraulic isometrics, testing and commissioning notes, and standard installation details

![Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet](/projects/dabolim-fire-schematic.png "Fire protection schematic: terrace tank and fire pump feeding the downcomer, with landing valves and hose reels on each floor (sheet FP-103).")

## Sprinklers coordinated with the structure

Basement piping is exposed, so the mains run below the structural beams with upright sprinklers at code clearance from the slab, and headroom over the parking bays was checked in section. Sprinkler spacing, coverage per head and distance from walls follow IS 15105 for each hazard class.

![Isometric of the basement sprinkler network with pipe sizes and run lengths, Dabolim, Goa](/projects/dabolim-sprinkler-isometric.png "Basement sprinkler isometric with pipe sizes and run lengths for the hydraulic calculation (sheet FP-102).")

![Section through the basement car park showing sprinkler mains below the beams](/projects/dabolim-basement-section.png "Section through the basement: sprinkler mains below the beams, clear of the parked cars.")
', '<h2>The brief</h2>
<p>The building sits in the 15 to 35 metre height category of NBC 2016, with apartments above a commercial ground floor and a basement car park. The owner needed a complete fire protection design that the contractor could build from and that would support the fire NOC application.</p>
<h2>What we designed</h2>
<ul>
<li>A downcomer system with landing valves and first-aid hose reels on every floor</li>
<li>Wet-pipe automatic sprinklers: ordinary hazard in the basement car park and light hazard in the ground-floor shops</li>
<li>A terrace fire water tank with a terrace fire pump and bypass, because gravity head alone could not give the required pressure at the upper outlets</li>
<li>A fire brigade inlet at road level and floor control stations with flow switches</li>
<li>Fire extinguishers on every floor</li>
<li>Hydraulic isometrics, testing and commissioning notes, and standard installation details</li>
</ul>
<p><img src="/projects/dabolim-fire-schematic.png" alt="Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet" title="Fire protection schematic: terrace tank and fire pump feeding the downcomer, with landing valves and hose reels on each floor (sheet FP-103)."></p>
<h2>Sprinklers coordinated with the structure</h2>
<p>Basement piping is exposed, so the mains run below the structural beams with upright sprinklers at code clearance from the slab, and headroom over the parking bays was checked in section. Sprinkler spacing, coverage per head and distance from walls follow IS 15105 for each hazard class.</p>
<p><img src="/projects/dabolim-sprinkler-isometric.png" alt="Isometric of the basement sprinkler network with pipe sizes and run lengths, Dabolim, Goa" title="Basement sprinkler isometric with pipe sizes and run lengths for the hydraulic calculation (sheet FP-102)."></p>
<p><img src="/projects/dabolim-basement-section.png" alt="Section through the basement car park showing sprinkler mains below the beams" title="Section through the basement: sprinkler mains below the beams, clear of the parked cars."></p>
', 'published'),
('plumbing-design-vasco-da-gama', 2, 'Plumbing design for a mixed-use building with stack parking, Vasco da Gama', 'Plumbing, Vasco da Gama', 'Plumbing design for a mixed-use building with stack parking in Vasco da Gama', 'Plumbing Design, Mixed-Use Building, Vasco | IMI Design', 'Water supply and drainage design to NBC 2016 Part 9 for a stilt plus eight-floor mixed-use building with stack parking in Vasco da Gama, Goa.', 'plumbing design Vasco da Gama, plumbing consultant Goa, water supply design NBC 2016, drainage design building Goa, MEP consultant Vasco', 'Vasco da Gama, Goa', 'Water supply and drainage for a stilt plus eight-floor building: 75,000 L sump, 30,000 L overhead tank, separate grey, black and rainwater stacks.', 'Shops and apartments over a stilt level with twin mechanical stack parking, eight floors above. We designed the complete water supply and drainage systems.', array['services/mep-design/']::text[], '[["Location","Vasco da Gama, Goa"],["Service","Plumbing: water supply and drainage"],["Building","Stilt with stack parking, eight upper floors"],["Codes","NBC 2016 Part 9, IS 2065, IS 1172"],["Package","17 A0 sheets, April 2026"]]'::jsonb, '[]'::jsonb, '/projects/vasco-drainage-isometric.png', 'Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama', 1000, 1298, '## Water supply

Water is stored in a 75,000 litre underground sump, which includes a 25,000 litre reserve for fire fighting, and pumped by transfer pumps to a 30,000 litre overhead tank that feeds the building by gravity. Every floor has its own isolation valves for maintenance, and showers get hot water from electric heaters.

## Drainage

Grey water and black water run in separate stacks, sized from drainage fixture units to NBC 2016, with vents to prevent trap siphonage. Rainwater from the roof and terraces is collected separately to the storm drains. Below the stilt level, drainage is carried under the stack parking to inspection chambers and the underground network.

![Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama](/projects/vasco-drainage-isometric.png "Drainage isometric from the first-floor toilets and kitchen down to the inspection chamber (sheet DR-109).")

## Details the contractor can build from

Each toilet and kitchen is drawn at 1:20 in plan and isometric, with every pipe size, slope, floor trap and cleanout located, so nothing is left to be decided on site.

![Enlarged toilet and kitchen drainage plan at 1:20 with pipe sizes and cleanouts](/projects/vasco-toilet-drainage-plan.png "Enlarged drainage plan of a toilet and kitchen at 1:20 (sheet DR-109).")
', '<h2>Water supply</h2>
<p>Water is stored in a 75,000 litre underground sump, which includes a 25,000 litre reserve for fire fighting, and pumped by transfer pumps to a 30,000 litre overhead tank that feeds the building by gravity. Every floor has its own isolation valves for maintenance, and showers get hot water from electric heaters.</p>
<h2>Drainage</h2>
<p>Grey water and black water run in separate stacks, sized from drainage fixture units to NBC 2016, with vents to prevent trap siphonage. Rainwater from the roof and terraces is collected separately to the storm drains. Below the stilt level, drainage is carried under the stack parking to inspection chambers and the underground network.</p>
<p><img src="/projects/vasco-drainage-isometric.png" alt="Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama" title="Drainage isometric from the first-floor toilets and kitchen down to the inspection chamber (sheet DR-109)."></p>
<h2>Details the contractor can build from</h2>
<p>Each toilet and kitchen is drawn at 1:20 in plan and isometric, with every pipe size, slope, floor trap and cleanout located, so nothing is left to be decided on site.</p>
<p><img src="/projects/vasco-toilet-drainage-plan.png" alt="Enlarged toilet and kitchen drainage plan at 1:20 with pipe sizes and cleanouts" title="Enlarged drainage plan of a toilet and kitchen at 1:20 (sheet DR-109)."></p>
', 'published'),
('villa-plumbing-arossim', 3, 'Plumbing design for a single-family villa, Arossim', 'Villa plumbing, Arossim', 'Plumbing design for a single-family villa in Arossim', 'Villa Plumbing Design, Arossim, Goa | IMI Design Project', 'Hot and cold water, solar water heating, booster pumps and drainage design for the reconstruction and extension of a family villa in Arossim, Goa.', 'villa plumbing design Goa, villa MEP consultant Goa, solar water heater design villa, plumbing consultant Mormugao, water supply design villa', 'Arossim, Mormugao, Goa', 'Hot and cold water, solar water heating, booster pumps and drainage for the reconstruction and extension of a family villa.', 'The reconstruction and extension of a family home on two floors. We sized the water supply from a demand calculation and designed every bathroom, the kitchen and the drainage.', array['services/mep-design/']::text[], '[["Location","Arossim, Mormugao, Goa"],["Service","Plumbing: water supply and drainage"],["Building","Villa reconstruction and extension, G+1"],["Codes","NBC 2016 Part 9, IS 2065, IS 1172"],["Package","22 A3 sheets, March 2026"]]'::jsonb, '[]'::jsonb, '/projects/arossim-water-schematic.png', 'Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater', 1400, 455, '## Sized from a demand calculation

| Item | Design value |
|---|---|
| Occupants | 14 people |
| Hot water demand | 560 litres a day, at 40 litres per person |
| Underground tank | 4,000 litres |
| Overhead tank | 2,000 litres |
| Transfer pump | 6 m³/h at 20 m head |
| Booster set | 1 duty and 1 standby, 6 m³/h at 20 m head, with pressure control (optional) |
| Solar water heater | 500 litres a day with 3 kW electric backup |

Hot and cold water run in CPVC to every fixture, with isolation valves for each bathroom. Pipe sizes come from water supply fixture units to NBC 2016.

![Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater](/projects/arossim-water-schematic.png "Water supply schematic with fixture units and pipe sizes for every fixture (sheet WS-109).")

## Every bathroom drawn in 3D

Isometrics of each toilet, the utility and the kitchen show the plumber every pipe size, valve and connection height.

![Isometric views of the ground-floor toilets, utility and kitchen water supply in the Arossim villa](/projects/arossim-toilet-isometrics.png "Ground-floor toilet, utility and kitchen isometrics (sheet WS-110).")

## Drainage

Soil, waste and vent stacks with traps and cleanouts, roof rainwater pipes, and a trapped gully chamber before disposal to the soak pit.
', '<h2>Sized from a demand calculation</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Design value</th>
</tr>
</thead>
<tbody><tr>
<td>Occupants</td>
<td>14 people</td>
</tr>
<tr>
<td>Hot water demand</td>
<td>560 litres a day, at 40 litres per person</td>
</tr>
<tr>
<td>Underground tank</td>
<td>4,000 litres</td>
</tr>
<tr>
<td>Overhead tank</td>
<td>2,000 litres</td>
</tr>
<tr>
<td>Transfer pump</td>
<td>6 m³/h at 20 m head</td>
</tr>
<tr>
<td>Booster set</td>
<td>1 duty and 1 standby, 6 m³/h at 20 m head, with pressure control (optional)</td>
</tr>
<tr>
<td>Solar water heater</td>
<td>500 litres a day with 3 kW electric backup</td>
</tr>
</tbody></table>
<p>Hot and cold water run in CPVC to every fixture, with isolation valves for each bathroom. Pipe sizes come from water supply fixture units to NBC 2016.</p>
<p><img src="/projects/arossim-water-schematic.png" alt="Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater" title="Water supply schematic with fixture units and pipe sizes for every fixture (sheet WS-109)."></p>
<h2>Every bathroom drawn in 3D</h2>
<p>Isometrics of each toilet, the utility and the kitchen show the plumber every pipe size, valve and connection height.</p>
<p><img src="/projects/arossim-toilet-isometrics.png" alt="Isometric views of the ground-floor toilets, utility and kitchen water supply in the Arossim villa" title="Ground-floor toilet, utility and kitchen isometrics (sheet WS-110)."></p>
<h2>Drainage</h2>
<p>Soil, waste and vent stacks with traps and cleanouts, roof rainwater pipes, and a trapped gully chamber before disposal to the soak pit.</p>
', 'published'),
('plotted-development-infrastructure-issorcim', 4, 'Roads and utilities for a 21-plot development, Issorcim', 'Plotted development, Issorcim', 'Roads and utilities for a 21-plot development in Issorcim', 'Roads & Utilities, Plotted Development, Goa | IMI Design', 'Road, drainage, sewer, water supply, hydrant and street lighting design in Civil 3D for a 21-plot development in Issorcim, Mormugao, Goa.', 'plotted development design Goa, road and drainage design Goa, layout infrastructure design, Civil 3D road design, sewer and water supply layout Goa, plot layout utilities', 'Issorcim, Mormugao, Goa', 'Road alignment, U-drains, sewer, water supply, hydrants, street lighting and a utility corridor, designed in Civil 3D.', 'Everything a new layout needs before the first plot is sold: internal road, storm water, sewer, potable water, fire hydrants, street lighting and ducts for power, telecom and gas.', array[]::text[], '[["Location","Issorcim, Mormugao, Goa"],["Service","Infrastructure design in Civil 3D"],["Layout","21 plots, two road alignments"],["Codes","IRC 86, IRC:SP:42, IRC 98, MoRTH, CPHEEO, IS 4111"],["Package","17 A0 sheets, July 2026"]]'::jsonb, '[]'::jsonb, '/projects/issorcim-master-plan.png', 'Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights', 1400, 1054, '## One corridor, every service

We designed the road and the services within it together, so the U-drains, sewer, water main, hydrants, street lights and utility ducts each have their own place in the cross section with the clearances the codes require.

![Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights](/projects/issorcim-master-plan.png "Master plan with chainages, U-drains, manholes, hydrants, street lights and the water tanks (sheet 04).")

## What we designed

- Horizontal and vertical road alignment, with cross sections every 10 metres
- U-drains and catch pits set to invert levels for positive drainage
- Sewer lines, manholes and inspection chambers
- Borewell, underground sump, pump house and an elevated overhead tank
- Water mains and fire hydrants
- Street lighting and electrical distribution pillars
- A utility corridor for electricity, telecom and gas
- Quantities of material

![Longitudinal road profile with design and ground levels, vertical curves and U-drain invert levels](/projects/issorcim-road-profile.png "Longitudinal profile with design and existing levels, vertical curves and U-drain inverts.")

![Road cross sections at 10 m intervals showing pavement and U-drains](/projects/issorcim-cross-sections.png "Cross sections at 10 m intervals.")

![Plan and elevation of the overhead water tank on RCC staging](/projects/issorcim-overhead-tank.png "Overhead water tank on RCC staging, plan and elevation (sheet 35).")
', '<h2>One corridor, every service</h2>
<p>We designed the road and the services within it together, so the U-drains, sewer, water main, hydrants, street lights and utility ducts each have their own place in the cross section with the clearances the codes require.</p>
<p><img src="/projects/issorcim-master-plan.png" alt="Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights" title="Master plan with chainages, U-drains, manholes, hydrants, street lights and the water tanks (sheet 04)."></p>
<h2>What we designed</h2>
<ul>
<li>Horizontal and vertical road alignment, with cross sections every 10 metres</li>
<li>U-drains and catch pits set to invert levels for positive drainage</li>
<li>Sewer lines, manholes and inspection chambers</li>
<li>Borewell, underground sump, pump house and an elevated overhead tank</li>
<li>Water mains and fire hydrants</li>
<li>Street lighting and electrical distribution pillars</li>
<li>A utility corridor for electricity, telecom and gas</li>
<li>Quantities of material</li>
</ul>
<p><img src="/projects/issorcim-road-profile.png" alt="Longitudinal road profile with design and ground levels, vertical curves and U-drain invert levels" title="Longitudinal profile with design and existing levels, vertical curves and U-drain inverts."></p>
<p><img src="/projects/issorcim-cross-sections.png" alt="Road cross sections at 10 m intervals showing pavement and U-drains" title="Cross sections at 10 m intervals."></p>
<p><img src="/projects/issorcim-overhead-tank.png" alt="Plan and elevation of the overhead water tank on RCC staging" title="Overhead water tank on RCC staging, plan and elevation (sheet 35)."></p>
', 'published')
on conflict (slug) do nothing;


-- IMI Design app · meetings calendar (Meetings in the app)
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


-- IMI Design app · blocked time + private calendar feed (Meetings in the app)
-- Run once in Supabase → SQL Editor, after meetings.sql. Safe to run again.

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


-- IMI Design app · Competitors (Competitors in the app)
-- Run once in Supabase → SQL Editor. Safe to run again: it won't duplicate the starting list or overwrite your edits.

create table if not exists competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null default 'goa' check (kind in ('goa','india','online','bim','contractor')),
  location text,
  website text,
  maps_url text,                              -- their Google Maps / Business Profile link
  services text[] not null default '{}',
  claims text,                                -- what they say about themselves (years, projects, clients)
  strengths text,
  weaknesses text,
  notes text,
  threat text not null default 'medium' check (threat in ('low','medium','high')),
  rating numeric,                             -- latest Google rating
  reviews int,                                -- latest number of Google reviews
  checked_on date,
  history jsonb not null default '[]',        -- [{"on":"2026-10-22","rating":4.6,"reviews":31,"note":"…"}]
  created_at timestamptz default now(),
  updated_at timestamptz not null default now()
);
alter table competitors enable row level security;
drop policy if exists "read" on competitors; drop policy if exists "write" on competitors;
create policy "read" on competitors for select using (is_manager());
create policy "write" on competitors for all using (is_manager()) with check (is_manager());

-- which competitor won an enquiry we lost
alter table enquiries add column if not exists lost_to uuid references competitors(id) on delete set null;

do $$ begin
  begin execute 'alter publication supabase_realtime add table competitors'; exception when duplicate_object then null; end;
end $$;

-- starting list, from each firm's own website (October 2026). Check and correct in the app.
insert into competitors (name, kind, location, website, services, claims, strengths, weaknesses, threat, notes) values
('SES MEP Consultants (Saijeet Engineering Services)', 'goa', 'Ponda, Goa', 'https://www.sesengineering.in',
  array['MEP','Electrical','HVAC','Plumbing','Fire fighting','Tender documents','Site supervision'],
  'Website says 34+ years in Goa and 200+ projects across Goa.',
  'Long track record and a large local project list; offers site supervision.', 'No BIM mentioned on their site.', 'high',
  'Most established Goa MEP name found. Watch their projects page and Google reviews.'),
('Trilateral Consulting MEP Engineers', 'goa', 'Goa (Sangolda) and Sawantwadi, Maharashtra', 'https://trilateralconsultants.in',
  array['Plumbing','STP/ETP','Fire fighting','Fire NOC','HVAC','Electrical','Solar PV','BOQ','Site supervision'],
  'Website says founded 2021, 40+ projects; clients include Goa Cricket Association, Info Tech Corporation of Goa and TCPL Packaging.',
  'Young firm like us, but with named government and industrial clients and a clear service list.', 'Small team; numbers on their site are inconsistent.', 'high',
  'Closest competitor in size and age. Compare their project list with ours every quarter.'),
('Joshi Engineering Consultancy', 'goa', 'Goa (confirm address)', 'https://joshiengg.com',
  array['HVAC','Electrical','Plumbing','Fire fighting','ELV'],
  'Sectors: hospitality, healthcare, education, commercial, industrial.', '', 'Website gives no location, team or projects.', 'medium',
  'Shows up in Goa MEP searches. Confirm their office and size.'),
('Kromatics MEP Consultants', 'india', 'Has a Goa page on its website (confirm office)', 'https://www.kromatics.in/goa',
  array['MEP'], 'Runs a "MEP consultants in Goa" landing page.', 'Targets Goa searches online.', '', 'medium',
  'Check whether they have a real Goa office or only an online page.'),
('PillarPlus', 'online', 'Jaipur, Rajasthan (online)', 'https://pillarplus.com/mep-consultant-in-goa/',
  array['MEP drawings','Fire','BOQ','Reports'],
  'Founded 2020; MEP drawings and BOQs produced with their own software, sold per project.',
  'Low price and speed; ranks for "MEP consultant in Goa".', 'No local site visits or authority liaison in Goa.', 'medium',
  'Price competitor for small villas and shops. Our answer: site visits, local approvals, direct engineer contact.'),
('Arnita Consultant Pvt. Ltd.', 'india', 'Mumbai and Goa', null,
  array['Architecture','Engineering design','Pharma','Biotech','R&D','Logistics'],
  'Founded 1993; architecture and engineering for pharmaceutical, biotech, R&D and logistics buildings.',
  'Strong in pharma and industrial projects, which Verna has many of.', 'Larger firm; less suited to small projects.', 'medium',
  'Relevant if we pursue Verna industrial estate work.'),
('Faircon Uno', 'india', 'Mumbai (earlier office in Goa)', 'https://www.fairconuno.com',
  array['Electrical','HV/LV','Lighting design','Fire alarm','CCTV','BMS','Electrical safety audits','IGBC/GRIHA'],
  'Website says 350+ projects and 50 million sq ft completed.', 'Electrical and lighting depth.', 'Electrical only; no plumbing or fire fighting.', 'low',
  'Competes only on electrical scopes.'),
('Fyregard Enterprises', 'contractor', 'Old Goa', 'https://www.fyregardgoa.com',
  array['Fire safety audits','Fire system design','Installation','Fire NOC assistance','AMC'],
  'Website says 30+ years and 500+ projects.', 'Design plus installation in one; owners like a single contact.', 'Design is tied to their own installation work.', 'medium',
  'Can be a competitor for fire NOC jobs or a partner: we design, they install.'),
('Fire Safety Goa', 'contractor', 'Varca, Salcete, Goa', 'https://firesafetygoa.com',
  array['Fire extinguishers','Refilling','Fire NOC licensing assistance','Training'],
  'Extinguisher supply and service, NOC licensing help.', '', 'No design or drawings mentioned.', 'low',
  'Possible referral partner for small shops needing NOC drawings.'),
('Cadeosys', 'bim', 'Kochi, Kerala', 'https://cadeosys.com',
  array['MEP outsourcing','BIM','Revit','CAD drafting','HVAC','Electrical','Point cloud'],
  'Outsourcing for clients in the USA, UK, Australia and Europe.', 'Established overseas client base for BIM outsourcing.', '', 'medium',
  'Benchmark for BIM outsourcing pricing and how they present work to overseas clients.')
on conflict (name) do nothing;
-- IMI Design app · ISO 19650 drawing names, status codes and revisions
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- Adds columns only: existing drawings, revisions and issue sheets are not changed.

-- the project's code used at the start of every drawing name (e.g. 2601 or VDG01)
alter table projects add column if not exists info_code text;

-- the parts of a drawing's name: Project-Originator-Zone-Level-Type-Discipline-Number
alter table drawings add column if not exists volume text;     -- zone, e.g. ZZ
alter table drawings add column if not exists level text;      -- e.g. 00, 01, B1, ZZ
alter table drawings add column if not exists doc_type text;   -- e.g. DR drawing, CA calculations, SP specification
alter table drawings add column if not exists role text;       -- discipline code, e.g. P, FP, E, M
alter table drawings add column if not exists seq text;        -- e.g. 0001

-- status (suitability) code of each revision: S0 to S4, A1 to A3, B1, CR
alter table drawing_revisions add column if not exists suitability text;
-- the status code an issue sheet issues at (e.g. S4 for approval, A1 for construction)
alter table transmittals add column if not exists suitability text;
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
alter table calc_sheets add constraint calc_sheets_kind_check check (kind in ('water','pipe','riser','pump','drain','fire','alarm','firereq','points','elecload','cable','lighting','earthing','hvacload','vent','duct','hydraulic','lightning','solar','dg','stp','rwh','erv'));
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

-- Form I (Goa fire NOC) answers, kept on the fire NOC application
alter table approvals add column if not exists form1 jsonb;

-- building floors shared by the calculations of a project
alter table projects add column if not exists building jsonb;

-- marketing contacts (also in marketing.sql)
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

-- November 2026 (also in calculators-nov-2026.sql)
alter table projects add column if not exists boq jsonb;
alter table site_visits add column if not exists photo_notes jsonb not null default '{}'::jsonb;
alter table quotations add column if not exists kind text not null default 'design';
alter table quotations add column if not exists epc jsonb;
