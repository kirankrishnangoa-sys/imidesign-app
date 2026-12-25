-- IMI Design app · November 2026 update: seven new calculators, bill of quantities, photo captions, WhatsApp updates list.
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.

-- new calculation types: fire hydraulics, lightning risk, solar PV, DG set, STP, rainwater harvesting, fresh air / ERV / DOAS
alter table calc_sheets drop constraint if exists calc_sheets_kind_check;
alter table calc_sheets add constraint calc_sheets_kind_check check (kind in ('water','pipe','riser','pump','drain','fire','alarm','firereq','points','elecload','cable','lighting','earthing','hvacload','vent','duct',
  'hydraulic','lightning','solar','dg','stp','rwh','erv'));

-- bill of quantities: quantities you change, rates and extra lines, kept on the project
alter table projects add column if not exists boq jsonb;

-- captions for site visit photos
alter table site_visits add column if not exists photo_notes jsonb not null default '{}'::jsonb;

-- WhatsApp updates are recorded in the email log (kind 'whatsapp' or 'whatsapp_skip'); nothing to change there.

-- EPC quotations (supply, installation, testing and commissioning), alongside design-fee quotations
alter table quotations add column if not exists kind text not null default 'design';
alter table quotations add column if not exists epc jsonb;
