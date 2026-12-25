-- IMI Design app · Fee estimate on imidesign.in
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- The website's fee estimator reads your fee calculator rates (Settings → Quotations & documents),
-- but only when "Show a fee estimate on imidesign.in" is ticked. Only the service name, basis,
-- rate and minimum are shared; scope text and everything else stay private.

create or replace function public_fee_rates() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce((data->>'fee_estimator')::boolean, false) then jsonb_build_object(
    'spread', coalesce(nullif(data->>'fee_estimator_spread', '')::numeric, 15),
    'rates', coalesce((select jsonb_agg(jsonb_build_object('service', r->>'service', 'basis', r->>'basis', 'rate', r->>'rate', 'minimum', r->>'minimum'))
       from jsonb_array_elements(coalesce(data->'fee_rates', '[]'::jsonb)) r
       where coalesce(r->>'rate', '') <> '' and (r->>'basis') in ('sqft', 'sqm', 'unit', 'lump')
         and not (r->>'service' ilike '%structural%')), '[]'::jsonb))
  else null end
  from settings where id = 1 $$;
revoke all on function public_fee_rates() from public;
grant execute on function public_fee_rates() to anon, authenticated;
