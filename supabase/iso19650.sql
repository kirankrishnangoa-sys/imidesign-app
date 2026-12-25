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
