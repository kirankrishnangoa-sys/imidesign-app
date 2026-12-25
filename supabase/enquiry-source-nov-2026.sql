-- IMI Design app · Which website page each enquiry came from.
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
alter table enquiries add column if not exists came_from text;
