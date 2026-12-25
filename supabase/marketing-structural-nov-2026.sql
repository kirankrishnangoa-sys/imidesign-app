-- IMI Design app · Allow "Structural consultant" as a marketing contact type.
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
alter table leads drop constraint if exists leads_audience_check;
alter table leads add constraint leads_audience_check check (audience in ('architect','builder','owner','commercial','industrial','structural'));
