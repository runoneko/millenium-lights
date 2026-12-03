-- Millennium Lights — Top Sharers & "Because of you" counter
-- Migration 2026-12-03. Non-destructive and safe to run more than once.
--
-- What it adds (nothing existing is changed or removed):
--   • lights.ref_id         the lightstick whose shared link brought this fan here (validated on the server)
--   • lights.sharer_public  the owner's choice to take part in Top Sharers (default: no; the private counter works either way)
--   • light_stick_ref()     same as light_stick() plus the referral; used by the "light" Edge Function only
--   • my_sparks()           private: how many lights each of MY lightsticks inspired (needs the private key)
--   • set_sharer_public()   private: opt in / out of the public ranking (needs the private key)
--   • _sharer_counts()      internal: the one counting rule shared by the two functions below
--   • top_sharers()         public: the 10 fans whose links inspired the most lights, only among those who opted in
--
-- How a fan is counted (always worked out from the live table, so it is consistent by construction:
-- removed, hidden, banned or pending lights simply stop counting, and simultaneous lightings can't race):
--   • only published lights count, on both sides (the inspiring light and the inspired one)
--   • never the same device as the inspiring light, never the light itself
--   • each device counted once; at most 5 devices per connection for the same inspiring light (friends on one Wi-Fi still count)
--   • the inspiring light must already be on the map when the new one is lit
--
-- Rollback: supabase/rollback/2026-12-03_top_sharers_rollback.sql (kept outside migrations/ on purpose)

-- ---------- columns ----------
alter table public.lights add column if not exists ref_id text
  check (ref_id is null or ref_id ~ '^[a-z0-9]{6,16}$');
alter table public.lights add column if not exists sharer_public boolean not null default false;

create index if not exists lights_ref_idx on public.lights (ref_id, ip_hash)
  where ref_id is not null and status = 'published';

-- ---------- lighting with a referral (Edge Function only) ----------
-- Calls the existing light_stick() unchanged, then records the referral on the row it just inserted,
-- in the same transaction. A bad or suspicious referral never blocks the lighting: it's just not recorded.
create or replace function public.light_stick_ref(
  p_id text, p_color text, p_name text, p_country text, p_city text, p_since int,
  p_msg text, p_lon double precision, p_lat double precision, p_token text,
  p_ip_hash text, p_device_hash text, p_ref text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_status text;
  v_ref text := lower(trim(coalesce(p_ref, '')));
begin
  v_status := public.light_stick(p_id, p_color, p_name, p_country, p_city, p_since, p_msg, p_lon, p_lat,
                                 p_token, p_ip_hash, p_device_hash);
  if v_status in ('published', 'pending') and v_ref ~ '^[a-z0-9]{6,16}$' and v_ref <> p_id then
    update lights n set ref_id = v_ref
    where n.id = p_id
      and n.device_hash = p_device_hash              -- only the row this call inserted (a banned visitor inserts none)
      and n.ref_id is null
      and exists (select 1 from lights r
                  where r.id = v_ref and r.status = 'published'
                    and r.device_hash is distinct from p_device_hash
                    and coalesce(r.published_at, r.created_at) < n.created_at);
  end if;
  return v_status;
end $$;
revoke execute on function public.light_stick_ref(text, text, text, text, text, int, text, double precision, double precision, text, text, text, text) from public, anon, authenticated;
grant execute on function public.light_stick_ref(text, text, text, text, text, int, text, double precision, double precision, text, text, text, text) to service_role;

-- ---------- the counting rule (one place, used by my_sparks and top_sharers) ----------
-- Inspired lights per inspiring light: published only; each device counted once (even if two requests from
-- the same device raced through at the same moment, or it came back from another connection: its first
-- inspired light counts); then at most 5 devices per connection for the same inspiring light.
-- p_ref = null → every inspiring light. Internal: not callable from the browser.
create or replace function public._sharer_counts(p_ref text) returns table (ref_id text, total int)
language sql stable security definer set search_path = public as $$
  with d as (
    select distinct on (n.ref_id, coalesce(n.device_hash, n.id)) n.ref_id, n.ip_hash
    from lights n
    where n.ref_id is not null and n.status = 'published' and (p_ref is null or n.ref_id = p_ref)
    order by n.ref_id, coalesce(n.device_hash, n.id), n.created_at, n.id
  ), c as (
    select d.ref_id, d.ip_hash, count(*) as k from d group by d.ref_id, d.ip_hash
  )
  select c.ref_id, sum(least(c.k, 5))::int from c group by c.ref_id
$$;
revoke execute on function public._sharer_counts(text) from public, anon, authenticated;

-- ---------- private: my counter ----------
-- For each of my lightsticks (id + private key, at most 20): how many lights it inspired, and whether I chose to
-- appear in Top Sharers. Works the same whether or not I take part in the public ranking.
create or replace function public.my_sparks(p_ids text[], p_tokens text[]) returns json
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object(
           'id', l.id,
           'inspired', coalesce((select s.total from public._sharer_counts(l.id) s), 0),
           'public', l.sharer_public)), '[]'::json)
  from unnest(p_ids[1:20], p_tokens[1:20]) as k(id, token)
  join lights l on l.id = k.id and l.status = 'published'
             and l.token_hash = encode(digest(coalesce(k.token, ''), 'sha256'), 'hex')
$$;

-- ---------- private: opt in / out of the public ranking ----------
create or replace function public.set_sharer_public(p_id text, p_token text, p_on boolean) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  update lights set sharer_public = coalesce(p_on, false)
  where id = p_id and status = 'published'
    and token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return found;
end $$;

-- ---------- public: Top Sharers ----------
-- The 10 fans whose shared links inspired the most lights, among those who CHOSE to take part
-- (sharer_public = true). Everyone else is left out completely, not shown anonymously.
-- Same counting rule as my_sparks. No hashes, no other private data.
create or replace function public.top_sharers() returns json
language sql stable security definer set search_path = public as $$
  with top as (
    select s.total, r.id, r.name, r.country, r.published_at
    from public._sharer_counts(null) s
    join lights r on r.id = s.ref_id and r.status = 'published' and r.sharer_public
    where s.total > 0
    order by s.total desc, r.published_at, r.id
    limit 10
  )
  select coalesce(json_agg(json_build_object('id', id, 'name', name, 'country', country, 'count', total)
           order by total desc, published_at, id), '[]'::json)
  from top
$$;

revoke execute on function public.my_sparks(text[], text[]), public.set_sharer_public(text, text, boolean), public.top_sharers() from public;
grant execute on function public.my_sparks(text[], text[]), public.set_sharer_public(text, text, boolean), public.top_sharers()
  to anon, authenticated;
