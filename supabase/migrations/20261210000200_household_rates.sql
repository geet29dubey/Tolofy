-- Rate list for households. Two indicative sources, never a promise:
--  1. "My Kabadiwala": the rates their chosen collector publishes on a live storefront.
--  2. "Near you": what collectors in the household's region (first two pincode digits)
--     actually paid in the last three completed months, from real ledger entries only.
--     Shown only with at least 10 entries from at least 5 businesses (same rule as
--     market_rate_aggregates); otherwise nothing, not even counts.
create or replace function public.household_rate_list() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare
  v public.household_profiles;
  v_pin text;
  v_to timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_from timestamptz := (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '3 months') at time zone 'Asia/Kolkata';
begin
  perform private.require_feature('home');
  v := private.my_household();
  select a.pincode into v_pin from public.household_addresses a
   where a.household_id = v.id and a.deleted_at is null order by a.created_at limit 1;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'grade_code', g.code,
      'material_code', m.code,
      'kabadiwala_rate_paise', (
        select q.rate_paise from public.rate_quotes q
        join public.storefronts s on s.org_id = q.org_id and s.published
        where q.org_id = v.preferred_collector_org_id and q.grade_id = g.id and q.visibility = 'storefront'),
      'local', (
        select case when count(*) >= private.rate_min_obs() and count(distinct e.org_id) >= private.rate_min_orgs() then
          jsonb_build_object('low_paise', percentile_disc(0.1) within group (order by e.rate_paise),
                             'median_paise', percentile_disc(0.5) within group (order by e.rate_paise),
                             'high_paise', percentile_disc(0.9) within group (order by e.rate_paise))
        end
        from public.ledger_entries e
        join public.organizations o on o.id = e.org_id
        where v_pin is not null and e.grade_id = g.id and e.direction = 'buy' and not e.sample and not e.voided
          and not exists (select 1 from public.ledger_entries n where n.supersedes_id = e.id)
          and left(o.pincode, 2) = left(v_pin, 2)
          and e.occurred_at >= v_from and e.occurred_at < v_to)
    ) order by m.code, g.code), '[]')
    from public.material_grades g
    join public.materials m on m.id = g.material_id
    where g.status = 'active' and m.status = 'active' and 'household' = any (m.allowed_modes)
  );
end $$;

revoke all on function public.household_rate_list() from public, anon;
grant execute on function public.household_rate_list() to authenticated;
