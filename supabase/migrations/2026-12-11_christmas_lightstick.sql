-- A Very Backstreet Christmas: the Christmas lightstick (a festive wrapping for a lightstick lit on Christmas Day).
-- Purely additive: a new table and two new functions. It does NOT touch public.lights, light_stick, light_points,
-- counters, clusters or milestones. The colour stays blue or white; this only remembers "wrapped for Christmas".
-- Rollback: supabase/rollback/2026-12-11_christmas_lightstick_rollback.sql

begin;

create table if not exists public.light_designs (
  light_id   text primary key references public.lights (id) on delete cascade,
  design     text not null check (design in ('christmas')),
  year       int  not null,
  created_at timestamptz not null default now()
);
alter table public.light_designs enable row level security;   -- no policies: only the functions below can touch it
revoke all on public.light_designs from public, anon, authenticated;

-- Wrap a lightstick for Christmas. Needs the lightstick's private key (same proof as remove_light) and is only accepted
-- while the Christmas season is on somewhere on Earth, by the server's clock: from the first moment of the Mailroom's opening day
-- in UTC+14 to the last moment of the closing day in UTC-12.
create or replace function public.set_light_design(p_id text, p_token text, p_design text default 'christmas') returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e christmas_events;
begin
  if p_design is distinct from 'christmas' then return false; end if;
  select * into e from christmas_events where enabled order by year desc limit 1;
  if not found then return false; end if;
  if now() < (e.mailroom_opens::timestamp - interval '14 hours') at time zone 'UTC'
     or now() >= ((e.submissions_close + 1)::timestamp + interval '12 hours') at time zone 'UTC' then return false; end if;
  if not exists (select 1 from lights where id = p_id and token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')) then
    return false;
  end if;
  insert into light_designs (light_id, design, year) values (p_id, 'christmas', e.year) on conflict (light_id) do nothing;
  return true;
end $$;

-- Which of these (published) lightsticks are wrapped: ["id", …]. At most 100 ids.
create or replace function public.light_designs_by_id(p_ids text[]) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(d.light_id), '[]'::json)
  from light_designs d join lights l on l.id = d.light_id
  where d.light_id = any (p_ids[1:100]) and l.status = 'published'
$$;

revoke execute on function public.set_light_design(text, text, text), public.light_designs_by_id(text[]) from public;
grant  execute on function public.set_light_design(text, text, text), public.light_designs_by_id(text[]) to anon, authenticated;

commit;
