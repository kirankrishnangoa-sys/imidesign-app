-- IMI Design app · update of 24 October 2026: electrical and HVAC sheets, electrical points and risers, Form I for the Goa fire NOC, shared building floors.
-- Run once in Supabase → SQL Editor, then upload the app. Safe to run more than once.
alter table calc_sheets drop constraint if exists calc_sheets_kind_check;
alter table calc_sheets add constraint calc_sheets_kind_check check (kind in ('water','pipe','riser','pump','drain','fire','alarm','firereq','points','elecload','cable','lighting','earthing','hvacload','vent','duct'));
alter table approvals add column if not exists form1 jsonb;
-- the building's floors (names, floor-to-floor heights, floors that repeat another), shared by the project's calculations
alter table projects add column if not exists building jsonb;
