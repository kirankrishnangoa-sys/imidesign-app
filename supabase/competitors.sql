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
