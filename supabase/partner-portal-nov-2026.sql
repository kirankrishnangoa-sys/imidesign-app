-- IMI Design app · Partner pages for architects and consultants
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- Each partner can be given a private link (app.imidesign.in/#/partner/<token>) that shows the projects
-- you share with them: stages, the drawing register, drawings issued and shared site reports.
-- No fees, invoices or client details are shown, and no login is needed.

alter table partners add column if not exists portal_token text;
alter table partners add column if not exists portal_enabled boolean not null default false;
create unique index if not exists partners_portal_token on partners (portal_token) where portal_token is not null;

create or replace function partner_portal(tok text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pt partners;
begin
  if tok is null or length(tok) < 24 then return null; end if;
  select * into pt from partners where portal_token = tok and portal_enabled;
  if not found then return null; end if;
  return jsonb_build_object(
    'partner', jsonb_build_object('name', pt.name, 'firm', pt.firm, 'discipline', pt.discipline),
    'firm', (select jsonb_build_object('name', coalesce(data->>'name', 'IMI Design'), 'phone', data->>'phone', 'email', data->>'email', 'website', data->>'website') from settings where id = 1),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pr.id, 'number', pr.number, 'name', pr.name, 'location', pr.location, 'status', pr.status, 'role', pp.role,
        'phases', (select coalesce(jsonb_agg(jsonb_build_object('name', ph.name, 'start', ph.start_date, 'end', ph.end_date, 'done', ph.achieved_on) order by ph.sort), '[]'::jsonb) from phases ph where ph.project_id = pr.id),
        'drawings', (select coalesce(jsonb_agg(jsonb_build_object('number', d.number, 'title', d.title, 'status', d.status,
              'rev', (select r.rev from drawing_revisions r where r.drawing_id = d.id order by r.rev_date desc, r.created_at desc limit 1),
              'rev_date', (select r.rev_date from drawing_revisions r where r.drawing_id = d.id order by r.rev_date desc, r.created_at desc limit 1)) order by d.number), '[]'::jsonb)
            from drawings d where d.project_id = pr.id and d.status <> 'superseded'),
        'transmittals', (select coalesce(jsonb_agg(jsonb_build_object('number', t.number, 'date', t.issue_date, 'purpose', t.purpose, 'count', jsonb_array_length(t.items)) order by t.issue_date desc), '[]'::jsonb)
            from transmittals t where t.project_id = pr.id and t.shared_with_client),
        'visits', (select coalesce(jsonb_agg(jsonb_build_object('number', v.number, 'date', v.visit_date, 'kind', v.kind, 'summary', v.summary, 'actions', v.actions) order by v.visit_date desc), '[]'::jsonb)
            from site_visits v where v.project_id = pr.id and v.shared_with_client)
      ) order by pr.number desc)
      from project_partners pp join projects pr on pr.id = pp.project_id
      where pp.partner_id = pt.id and pr.status <> 'cancelled'), '[]'::jsonb));
end $$;
revoke all on function partner_portal(text) from public;
grant execute on function partner_portal(text) to anon, authenticated;
