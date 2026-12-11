-- Public, read-only venue coordinates for the concert map.
-- Source: concert.venue_catalog_read (Wikidata coordinates that a reviewer has APPROVED). The view itself stays
-- server-only (service_role); this function exposes just name, city, country and a point, and nothing else
-- (no images, licenses, review data or candidate rows).
-- Returns one entry per (venue, city) pair used by a published, verified show, so every spelling of the same
-- venue_id gets its point.
create or replace function public.concert_venue_points() returns jsonb
language plpgsql volatile security definer set search_path='' as $$
begin
 perform set_config('response.headers','[{"Cache-Control":"public, max-age=300"}]',true);
 perform concert.take_read_budget('venue-points',60);
 return coalesce((
  select jsonb_agg(jsonb_build_object('venue',x.venue,'city',x.city,'country',x.country,'point',jsonb_build_array(x.lon,x.lat)) order by x.venue,x.city)
  from (
   select distinct p.venue,p.city,p.country,p.lon,p.lat from (
    select s.venue,s.city,s.country,
      case when jsonb_typeof(v.coordinates->'lon')='number' then (v.coordinates->>'lon')::float8 end lon,
      case when jsonb_typeof(v.coordinates->'lat')='number' then (v.coordinates->>'lat')::float8 end lat
    from concert.shows s
    join concert.venue_catalog_read v on v.venue_id=s.venue_id
    where s.published and s.verified and v.coordinates is not null
   ) p
   where p.lon between -180 and 180 and p.lat between -90 and 90 and not (p.lon=0 and p.lat=0)
  ) x
 ),'[]'::jsonb);
end $$;
revoke all on function public.concert_venue_points() from public,anon,authenticated,service_role;
grant execute on function public.concert_venue_points() to anon,authenticated;
