-- IMI Design app · TDS receivable tracker
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
alter table payments add column if not exists tds_status text;        -- pending, in_26as, certificate
alter table payments add column if not exists tds_checked_on date;
