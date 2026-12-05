-- Millennium Lights — Supabase setup
-- Run this whole file once in your Supabase project: SQL Editor → New query → paste → Run.
-- Visitors never touch the tables directly. Everything goes through the functions below,
-- which validate input, rate-limit, moderate and only ever return public fields.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;   -- similar-message check

create table if not exists public.lights (
  id          text primary key check (id ~ '^[a-z0-9]{6,16}$'),
  color       text not null check (color in ('blue', 'white')),
  name        text not null default '' check (char_length(name) <= 40),
  country     text not null check (country ~ '^[A-Z]{2}$'),
  city        text not null default '' check (char_length(city) <= 60),
  since       int  check (since between 1993 and 2100),
  msg         text not null check (char_length(msg) between 2 and 500),
  lon         double precision not null check (lon between -180 and 180),
  lat         double precision not null check (lat between -90 and 90),
  status      text not null default 'pending' check (status in ('published', 'pending', 'hidden')),
  token_hash  text not null,          -- SHA-256 of the private removal key (the key itself stays on the fan's device)
  ip_hash     text,                   -- salted hash, only used for rate limiting
  reports     int  not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists lights_status_idx  on public.lights (status, created_at);
create index if not exists lights_country_idx on public.lights (country, created_at) where status = 'published';
create index if not exists lights_ip_idx      on public.lights (ip_hash, created_at);

create table if not exists public.reports (
  id         bigserial primary key,
  light_id   text references public.lights (id) on delete cascade,
  ip_hash    text,
  created_at timestamptz not null default now()
);

alter table public.lights  enable row level security;
alter table public.reports enable row level security;
-- No policies on purpose: the public API key cannot read or write these tables directly.
revoke all on public.lights, public.reports from anon, authenticated;

-- Salted hash of the visitor's IP (change the salt to any long random text).
create or replace function public._ip_hash() returns text
language sql stable security definer set search_path = public, extensions as $$
  select encode(digest(
    coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown')
    || 'CHANGE-ME-millennium-lights-salt', 'sha256'), 'hex')
$$;

-- Light a lightstick. Called only by the "light" Edge Function (never directly from browsers),
-- which checks the bot test and passes salted hashes of the visitor's connection and device.
-- Returns: 'published' | 'pending' (waits for a moderator) | 'already_lit' | 'rate_limited' | 'duplicate' | 'similar'.
alter table public.lights add column if not exists device_hash text;
create index if not exists lights_device_idx on public.lights (device_hash);
create index if not exists lights_msg_idx on public.lights (lower(msg), created_at);

drop function if exists public.light_stick(text, text, text, text, text, int, text, double precision, double precision, text);
-- ---------- Banned visitors ----------
-- Anonymous hashes (connection and/or device) that may no longer light lightsticks. To ban whoever lit a
-- given lightstick (and hide it):
--   insert into public.banned (hash, kind, reason, light_id)
--   select ip_hash, 'ip', 'abusive message', id from lights where id = '<id>'
--   union all select device_hash, 'device', 'abusive message', id from lights where id = '<id>' and device_hash is not null
--   on conflict do nothing;
--   update lights set status = 'hidden' where id = '<id>';
-- To lift a ban: delete from public.banned where light_id = '<id>';
create table if not exists public.banned (
  hash       text primary key,
  kind       text not null check (kind in ('ip', 'device')),
  reason     text,
  light_id   text,
  created_at timestamptz not null default now()
);
alter table public.banned enable row level security;
revoke all on public.banned from anon, authenticated;

create or replace function public.light_stick(
  p_id text, p_color text, p_name text, p_country text, p_city text, p_since int,
  p_msg text, p_lon double precision, p_lat double precision, p_token text,
  p_ip_hash text, p_device_hash text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_msg  text := trim(coalesce(p_msg, ''));
  v_txt text;
  v_status text;
begin
  -- every field is required
  if char_length(v_name) < 1 or char_length(v_name) > 40 then raise exception 'name required'; end if;
  if char_length(v_city) < 1 or char_length(v_city) > 60 then raise exception 'city required'; end if;
  if p_since is null or p_since < 1993 or p_since > extract(year from now())::int then raise exception 'fan since required'; end if;
  if char_length(v_msg) < 2 or char_length(v_msg) > 500 then raise exception 'message required'; end if;
  if char_length(coalesce(p_token, '')) < 16 then raise exception 'invalid token'; end if;
  if coalesce(p_ip_hash, '') = '' or coalesce(p_device_hash, '') = '' then raise exception 'missing visitor hashes'; end if;

  -- banned visitors: they're told their lightstick awaits moderation, but nothing is saved
  -- (so they don't simply try again from somewhere else)
  if exists (select 1 from banned where hash in (p_ip_hash, p_device_hash)) then return 'pending'; end if;

  -- one lightstick per person: one per device (anonymous random id kept in the browser) …
  if exists (select 1 from lights where device_hash = p_device_hash) then return 'already_lit'; end if;
  -- … at most 3 a day per connection (leaves room for a family sharing Wi-Fi) …
  if (select count(*) from lights where ip_hash = p_ip_hash and created_at > now() - interval '24 hours') >= 3 then
    return 'rate_limited';
  end if;
  -- … and the same message can't be posted again within 30 days
  if exists (select 1 from lights where lower(msg) = lower(v_msg) and created_at > now() - interval '30 days') then
    return 'duplicate';
  end if;
  -- … nor a near-copy from the same city this week (someone re-lighting to "edit" their message from
  -- another phone or browser). Two signals: a long message that is mostly the same text, or a related
  -- name (Dinu / Dinushi) with a fairly similar message. Short common messages ("Please come to
  -- Portugal") only count when the names are related, so different fans can still say the same thing.
  if exists (
    select 1 from lights l
    where l.country = p_country and lower(l.city) = lower(v_city)
      and l.created_at > now() - interval '7 days'
      and (
        (char_length(l.msg) >= 60 and char_length(v_msg) >= 60 and similarity(lower(l.msg), lower(v_msg)) >= 0.55)
        or (
          char_length(split_part(lower(l.name), ' ', 1)) >= 3 and char_length(split_part(lower(v_name), ' ', 1)) >= 3
          and (starts_with(split_part(lower(l.name), ' ', 1), left(split_part(lower(v_name), ' ', 1), 4))
            or starts_with(split_part(lower(v_name), ' ', 1), left(split_part(lower(l.name), ' ', 1), 4)))
          and similarity(lower(l.msg), lower(v_msg)) >= 0.35
        )
      )
  ) then
    return 'similar';
  end if;

  v_txt := lower(v_msg || ' ' || v_name || ' ' || v_city);
  -- Links, e-mail addresses, phone numbers and flagged words wait for a moderator.
  -- To moderate every message before it appears, replace 'published' below with 'pending'.
  v_status := case
    when v_txt ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|ru|xyz|ly|me|co)\M|@[a-z0-9-]+\.[a-z])'
      or v_txt ~ '\d[\d\s().-]{8,}\d'
      or v_txt ~ '\m(fuck|shit|cunt|bitch|whore|slut|nigg|fag|retard|rape|kys|kill yourself|nazi)'
    then 'pending' else 'published' end;

  insert into lights (id, color, name, country, city, since, msg, lon, lat, status, token_hash, ip_hash, device_hash)
  values (p_id, p_color, v_name, p_country, v_city, p_since, v_msg,
          round(p_lon::numeric, 4), round(p_lat::numeric, 4), v_status, encode(digest(p_token, 'sha256'), 'hex'), p_ip_hash, p_device_hash);
  return v_status;
end $$;

-- Every published light as a compact list: [id, color, lon, lat, country, lit-at ms]
-- Coordinates are rounded to 4 decimals (about 11 m; lights are already spread ~600 m inside their city),
-- which makes the list about a third smaller.
create or replace function public.light_points() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_array(id, case when color = 'white' then 'w' else 'b' end,
         round(lon::numeric, 4), round(lat::numeric, 4), country,
         (extract(epoch from created_at) * 1000)::bigint) order by created_at), '[]'::json)
  from lights where status = 'published'
$$;


-- Details for published lights; only the status for others (pending / hidden).
create or replace function public.lights_by_id(p_ids text[]) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(case when status = 'published' then json_build_object(
           'id', id, 'color', color, 'name', name, 'country', country, 'city', city, 'since', since, 'msg', msg,
           'lon', lon, 'lat', lat, 'status', status, 'at', (extract(epoch from created_at) * 1000)::bigint)
         else json_build_object('id', id, 'status', status) end), '[]'::json)
  from lights where id = any (p_ids[1:100])
$$;

-- The 80 most recent published lights in a country.
create or replace function public.lights_in_country(p_country text) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x), '[]'::json) from (
    select id, color, name, country, city, since, msg, lon, lat, status, (extract(epoch from created_at) * 1000)::bigint as at
    from lights where status = 'published' and country = p_country
    order by created_at desc limit 80) x
$$;

-- Remove a lightstick with its private key (kept only on the fan's device).
create or replace function public.remove_light(p_id text, p_token text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from lights where id = p_id and token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return found;
end $$;

-- Report a message. One report per connection per light; 5 reports send it back to moderation.
create or replace function public.report_light(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text := public._ip_hash();
begin
  if exists (select 1 from reports where light_id = p_id and ip_hash = v_ip) then return; end if;
  insert into reports (light_id, ip_hash) values (p_id, v_ip);
  update lights set reports = reports + 1,
                    status = case when reports + 1 >= 5 and status = 'published' then 'pending' else status end
  where id = p_id;
end $$;

revoke execute on function public._ip_hash() from public, anon, authenticated;
-- light_stick is for the Edge Function (service role) only.
revoke execute on function public.light_stick(text, text, text, text, text, int, text, double precision, double precision, text, text, text) from public, anon, authenticated;
grant execute on function public.light_stick(text, text, text, text, text, int, text, double precision, double precision, text, text, text) to service_role;
grant execute on function public.light_points(), public.lights_by_id(text[]), public.lights_in_country(text),
                          public.remove_light(text, text), public.report_light(text)
  to anon, authenticated;

-- Moderation: Table Editor → lights → filter status = pending → set status to 'published' (approve) or 'hidden'.
-- Reported messages: sort lights by "reports".

-- ---------- Contact form ----------
-- Rate-limit log for the "contact" Edge Function (only the server's service role can use it).
create table if not exists public.contact_log (
  id         bigserial primary key,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index if not exists contact_log_ip_idx on public.contact_log (ip_hash, created_at);
create index if not exists contact_log_time_idx on public.contact_log (created_at);
alter table public.contact_log enable row level security;
revoke all on public.contact_log from anon, authenticated;
-- The "contact" Edge Function reads and writes this table directly with the service role
-- (counting recent messages for rate limiting, then logging the new one). Without these grants it
-- answers {"ok":false,"error":"server"}. Nothing else is granted: no UPDATE/DELETE, and browsers still have no access.
grant select, insert on table public.contact_log to service_role;
grant usage on sequence public.contact_log_id_seq to service_role;

-- ---------- Explore: latest lightsticks (accessible list view) ----------
create or replace function public.recent_lights() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x), '[]'::json) from (
    select id, color, name, country, city, since, msg, lon, lat, status, (extract(epoch from created_at) * 1000)::bigint as at
    from lights where status = 'published'
    order by created_at desc limit 20) x
$$;
grant execute on function public.recent_lights() to anon, authenticated;

-- ---------- Milestones (1,000 · 5,000 · … · 1,000,000 published lightsticks) ----------
-- Thresholds live in one table: to add a milestone later, insert a row (e.g. insert into
-- public.milestone_thresholds values (2000000);). A milestone is recorded once, by the database,
-- in the same transaction that publishes the lightstick which reaches it — every way of
-- publishing (the light function, approving in the Table Editor, SQL) goes through one trigger.
-- Only 'published' lightsticks count; pending, hidden and removed ones never do.

alter table public.lights add column if not exists published_at timestamptz;   -- when it first joined the map
update public.lights set published_at = created_at where status = 'published' and published_at is null;
create index if not exists lights_pub_idx on public.lights (published_at, id) where status = 'published';

create table if not exists public.milestone_thresholds (threshold int primary key check (threshold > 0));
insert into public.milestone_thresholds (threshold)
values (1000), (5000), (10000), (25000), (50000), (100000), (250000), (500000), (1000000)
on conflict do nothing;

create table if not exists public.milestones (
  id               bigserial primary key,
  threshold        int not null unique references public.milestone_thresholds (threshold),
  achieved_at      timestamptz not null,           -- server time the threshold was reached (authoritative)
  celebrate_until  timestamptz not null,           -- achieved_at + 48 hours
  light_id         text references public.lights (id) on delete set null,   -- the lightstick that reached it
  created_at       timestamptz not null default now()
);
alter table public.milestone_thresholds enable row level security;
alter table public.milestones enable row level security;
revoke all on public.milestone_thresholds, public.milestones from anon, authenticated;

-- Records every threshold that the published count has reached and that has no record yet.
-- p_trigger_id: the lightstick being published right now (null = catch-up when this file is installed).
create or replace function public._record_milestones(p_trigger_id text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
  v_t int;
  v_light text;
  v_at timestamptz;
begin
  -- One milestone check at a time across all sessions. Lightsticks published in parallel wait here
  -- for a moment, and each then counts what is committed (plus its own row), so a threshold is
  -- crossed by exactly one of them.
  perform pg_advisory_xact_lock(7240311000);
  select count(*) into v_count from lights where status = 'published';
  for v_t in
    select t.threshold from milestone_thresholds t
    where t.threshold <= v_count and not exists (select 1 from milestones m where m.threshold = t.threshold)
    order by t.threshold
  loop
    if p_trigger_id is not null and v_count = v_t then
      v_light := p_trigger_id;               -- the usual case: this lightstick is the one that reached it
      v_at := clock_timestamp();
    else
      -- several thresholds at once (bulk approval) or the install-time catch-up:
      -- the Nth lightstick in publication order (ties broken by id, so it is deterministic)
      select id, published_at into v_light, v_at from lights
      where status = 'published' order by published_at, id offset v_t - 1 limit 1;
      if p_trigger_id is not null then v_at := clock_timestamp(); end if;
    end if;
    insert into milestones (threshold, achieved_at, celebrate_until, light_id)
    values (v_t, v_at, v_at + interval '48 hours', v_light)
    on conflict (threshold) do nothing;
  end loop;
end $$;
revoke execute on function public._record_milestones(text) from public, anon, authenticated;

-- Stamp the publication time the first time a lightstick becomes published.
create or replace function public._lights_stamp_published() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then new.published_at := clock_timestamp(); end if;
  return new;
end $$;
drop trigger if exists lights_stamp_published on public.lights;
create trigger lights_stamp_published before insert or update of status on public.lights
  for each row execute function public._lights_stamp_published();

create or replace function public._lights_check_milestones() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._record_milestones(new.id);
  return null;
end $$;
drop trigger if exists lights_check_milestones on public.lights;
create trigger lights_check_milestones after insert or update of status on public.lights
  for each row when (new.status = 'published') execute function public._lights_check_milestones();

-- Catch-up: if the site already passed a threshold before this was installed, record it now with
-- the lightstick that really reached it and its real publication time (the 48 hours start then).
do $$ begin perform public._record_milestones(null); end $$;

-- Public: achieved milestones only (no lightstick IDs) plus the server's clock, so every visitor's
-- 48-hour window is measured on the same clock.
create or replace function public.milestones_public() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'now', (extract(epoch from now()) * 1000)::bigint,
    'list', coalesce((select json_agg(json_build_object(
        'threshold', threshold,
        'at', (extract(epoch from achieved_at) * 1000)::bigint,
        'until', (extract(epoch from celebrate_until) * 1000)::bigint) order by threshold)
      from milestones), '[]'::json))
$$;

-- Private: which milestones did my lightsticks reach? Needs each lightstick's private key
-- (kept only on the fan's device), so nobody else can find out who lit a milestone light.
create or replace function public.my_milestones(p_ids text[], p_tokens text[]) returns json
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object('threshold', m.threshold, 'id', l.id) order by m.threshold), '[]'::json)
  from unnest(p_ids[1:20], p_tokens[1:20]) as k(id, token)
  join lights l on l.id = k.id and l.status = 'published'
             and l.token_hash = encode(digest(coalesce(k.token, ''), 'sha256'), 'hex')
  join milestones m on m.light_id = l.id
$$;

grant execute on function public.milestones_public(), public.my_milestones(text[], text[]) to anon, authenticated;

-- ---------- Editing a lightstick ----------
-- The fan who lit a lightstick can change its name, city (and position) and message with the private key
-- kept on their device — the same key that lets them remove it. Country and color stay as lit.
-- The same rules as lighting apply: all fields required, no copy of someone else's message, and links,
-- e-mail addresses, phone numbers or flagged words send it back to moderation.
alter table public.lights add column if not exists edited_at timestamptz;
alter table public.lights add column if not exists edits int not null default 0;

create or replace function public.edit_light(
  p_id text, p_token text, p_name text, p_city text, p_msg text, p_lon double precision, p_lat double precision)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  r lights%rowtype;
  v_name text := trim(coalesce(p_name, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_msg  text := trim(coalesce(p_msg, ''));
  v_txt  text;
  v_status text;
begin
  select * into r from lights
  where id = p_id and token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
  for update;
  if not found then return 'not_found'; end if;           -- wrong key or no such lightstick (indistinguishable on purpose)
  if r.status = 'hidden' then return 'hidden'; end if;     -- moderated out: can't be edited back in
  if r.edits >= 30 then return 'too_many'; end if;
  if char_length(v_name) not between 1 and 40 or char_length(v_city) not between 1 and 60
     or char_length(v_msg) not between 2 and 500
     or p_lon is null or p_lat is null or p_lon not between -180 and 180 or p_lat not between -90 and 90 then
    return 'invalid';
  end if;
  if exists (select 1 from lights where id <> p_id and lower(msg) = lower(v_msg) and created_at > now() - interval '30 days') then
    return 'duplicate';
  end if;

  v_txt := lower(v_msg || ' ' || v_name || ' ' || v_city);
  v_status := case
    when v_txt ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|ru|xyz|ly|me|co)\M|@[a-z0-9-]+\.[a-z])'
      or v_txt ~ '\d[\d\s().-]{8,}\d'
      or v_txt ~ '\m(fuck|shit|cunt|bitch|whore|slut|nigg|fag|retard|rape|kys|kill yourself|nazi)'
    then 'pending' else r.status end;

  update lights set name = v_name, city = v_city, msg = v_msg,
                    lon = round(p_lon::numeric, 4), lat = round(p_lat::numeric, 4),
                    status = v_status, edited_at = now(), edits = edits + 1
  where id = p_id;
  return v_status;   -- 'published' | 'pending'
end $$;
revoke execute on function public.edit_light(text, text, text, text, text, double precision, double precision) from public;
grant execute on function public.edit_light(text, text, text, text, text, double precision, double precision) to anon, authenticated;

-- ---------- Light updates for the map (needs published_at and edited_at, added above) ----------
-- Only the lights that appeared or changed (lit, approved or edited) in the last few minutes.
-- The map polls this small list instead of downloading every light again.
create or replace function public.light_points_recent(p_minutes int default 15) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_array(id, case when color = 'white' then 'w' else 'b' end,
         round(lon::numeric, 4), round(lat::numeric, 4), country,
         (extract(epoch from created_at) * 1000)::bigint) order by created_at), '[]'::json)
  from lights
  where status = 'published'
    and greatest(created_at, coalesce(published_at, created_at), coalesce(edited_at, created_at))
        > now() - make_interval(mins => least(greatest(coalesce(p_minutes, 15), 1), 60))
$$;
grant execute on function public.light_points_recent(int) to anon, authenticated;

-- ---------- Top Sharers & "Because of you" counter (migration 2026-12-03) ----------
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


-- ============================================================================================
-- A Very Backstreet Christmas — Santa's Backstreet Mailroom (Christmas wishes)
-- ============================================================================================
-- Additive and non-destructive: new tables and functions only. Nothing in `lights` changes, so
-- Christmas wishes never touch lightstick counts, country/city statistics or milestones.
--
-- How it works
--   • christmas_events      one row per year: when the Mailroom opens, when the Mailbag can be read,
--                           the last day for wishes, and a master switch (enabled).
--   • christmas_wishes      the public postcard fields + moderation status.
--   • christmas_wish_meta   private abuse-prevention data (salted hashes only), never readable publicly.
--   • christmas_wish_reports one report per connection per wish.
--
-- Dates are calendar days in the visitor's own time zone (IANA name sent by the browser), checked with
-- the database clock (now()), never the visitor's device clock. A browser can claim another time zone,
-- which at most moves its window by a few hours; nothing more is needed for a seasonal event.
--
-- Moderation (Table Editor → christmas_wishes):
--   status = 'pending'   waits for a moderator (links, e-mails, phone numbers, flagged words, or reported)
--   status = 'approved'  will be shown in the Mailbag — but only once it has opened (Dec 25, local time)
--   status = 'hidden'    never shown (reject / remove)
-- Approving a wish before Christmas does NOT publish it early: every public function checks the date.
-- ============================================================================================

create table if not exists public.christmas_events (
  year              int primary key check (year between 2026 and 2100),
  mailroom_opens    date not null,          -- first day wishes can be sent (local)
  mailbag_opens     date not null,          -- first day wishes can be read (local)
  submissions_close date not null,          -- last day wishes can be sent (local, inclusive)
  enabled           boolean not null default true  -- master switch for NEW wishes (reading never depends on it)
);
insert into public.christmas_events (year, mailroom_opens, mailbag_opens, submissions_close)
values (2026, '2026-12-05', '2026-12-25', '2026-12-25')
on conflict (year) do nothing;

create table if not exists public.christmas_wishes (
  id                  bigint generated always as identity primary key,
  public_id           text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 12),
  event_year          int  not null references public.christmas_events (year),
  nickname            text not null check (char_length(nickname) between 1 and 40),
  city                text not null check (char_length(city) between 1 and 60),
  country_code        text not null check (country_code ~ '^[A-Z]{2}$'),
  message             text not null check (char_length(message) between 2 and 500),
  fan_since           int  check (fan_since between 1993 and 2100),
  locale              text check (locale is null or char_length(locale) <= 35),
  submission_timezone text not null check (char_length(submission_timezone) <= 64),
  status              text not null default 'pending' check (status in ('approved', 'pending', 'hidden')),
  reports             int  not null default 0,
  created_at          timestamptz not null default now(),
  approved_at         timestamptz,
  updated_at          timestamptz not null default now()
);
create index if not exists christmas_wishes_pub_idx     on public.christmas_wishes (event_year, id) where status = 'approved';
create index if not exists christmas_wishes_country_idx on public.christmas_wishes (event_year, country_code, id) where status = 'approved';
create index if not exists christmas_wishes_status_idx  on public.christmas_wishes (event_year, status, created_at);

create table if not exists public.christmas_wish_meta (
  wish_id     bigint primary key references public.christmas_wishes (id) on delete cascade,
  event_year  int  not null,
  client_hash text not null,   -- salted hash of the anonymous browser id (one wish per browser per year)
  ip_hash     text not null,   -- salted hash of the connection (rate limiting only)
  created_at  timestamptz not null default now(),
  unique (event_year, client_hash)
);
create index if not exists christmas_wish_meta_ip_idx on public.christmas_wish_meta (ip_hash, created_at);

create table if not exists public.christmas_wish_reports (
  wish_id    bigint not null references public.christmas_wishes (id) on delete cascade,
  ip_hash    text not null,
  created_at timestamptz not null default now(),
  primary key (wish_id, ip_hash)
);

alter table public.christmas_events       enable row level security;
alter table public.christmas_wishes       enable row level security;
alter table public.christmas_wish_meta    enable row level security;
alter table public.christmas_wish_reports enable row level security;
-- No policies: visitors can't read or write these tables directly. Everything goes through the
-- functions below (reading) or the "wish" Edge Function (writing).
revoke all on public.christmas_events, public.christmas_wishes, public.christmas_wish_meta, public.christmas_wish_reports
  from anon, authenticated;

-- Keep updated_at / approved_at right when a moderator changes a wish in the Table Editor.
create or replace function public._christmas_wish_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'approved' and (old.status is distinct from 'approved') then new.approved_at := now(); end if;
  if new.status <> 'approved' then new.approved_at := null; end if;
  return new;
end $$;
drop trigger if exists christmas_wish_touch on public.christmas_wishes;
create trigger christmas_wish_touch before update on public.christmas_wishes
  for each row execute function public._christmas_wish_touch();

-- The visitor's calendar day. Unknown time zones count as the latest one on Earth (UTC−12),
-- so a made-up name can never open anything early.
create or replace function public._christmas_local_day(p_tz text) returns date
language sql stable set search_path = public as $$
  select (now() at time zone coalesce(
    (select name from pg_timezone_names where name = p_tz limit 1), 'Etc/GMT+12'))::date
$$;

-- Is the Mailbag readable for this visitor (approved wishes are public only from mailbag_opens, local)?
create or replace function public._christmas_readable(p_year int, p_tz text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from christmas_events e where e.year = p_year and public._christmas_local_day(p_tz) >= e.mailbag_opens)
$$;

-- ---------- Sending a wish (Edge Function "wish" only, with the service role) ----------
-- Returns json: { status: 'received' | 'already_sent' | 'rate_limited' | 'duplicate' | 'not_open' | 'closed',
--                 moderation?: 'approved' | 'pending' }
create or replace function public.submit_christmas_wish(
  p_year int, p_nickname text, p_city text, p_country text, p_message text, p_fan_since int,
  p_tz text, p_locale text, p_client_hash text, p_ip_hash text
) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  e        christmas_events;
  v_day    date;
  v_nick   text := btrim(coalesce(p_nickname, ''));
  v_city   text := btrim(coalesce(p_city, ''));
  v_msg    text := btrim(coalesce(p_message, ''));
  v_txt    text;
  v_status text;
  v_prev   text;
  v_id     bigint;
begin
  select * into e from christmas_events where year = p_year;
  if not found or not e.enabled then return json_build_object('status', 'closed'); end if;
  if p_tz is null or not exists (select 1 from pg_timezone_names where name = p_tz) then raise exception 'invalid timezone'; end if;
  v_day := (now() at time zone p_tz)::date;
  if v_day < e.mailroom_opens then return json_build_object('status', 'not_open'); end if;
  if v_day > e.submissions_close then return json_build_object('status', 'closed'); end if;

  if char_length(v_nick) < 1 or char_length(v_nick) > 40 then raise exception 'invalid nickname'; end if;
  if char_length(v_city) < 1 or char_length(v_city) > 60 then raise exception 'invalid city'; end if;
  if coalesce(p_country, '') !~ '^[A-Z]{2}$' then raise exception 'invalid country'; end if;
  if char_length(v_msg) < 2 or char_length(v_msg) > 500 then raise exception 'invalid message'; end if;
  if p_fan_since is not null and (p_fan_since < 1993 or p_fan_since > p_year) then raise exception 'invalid fan since'; end if;
  if coalesce(p_client_hash, '') = '' or coalesce(p_ip_hash, '') = '' then raise exception 'invalid visitor hashes'; end if;

  -- One wish per browser per Christmas. Pressing "send" twice simply gets the first answer back.
  select w.status into v_prev from christmas_wish_meta m join christmas_wishes w on w.id = m.wish_id
  where m.event_year = p_year and m.client_hash = p_client_hash;
  if found then
    return json_build_object('status', 'already_sent', 'moderation', case when v_prev = 'approved' then 'approved' else 'pending' end);
  end if;

  -- Banned visitors (same list as lightsticks): told it's waiting for moderation, nothing is saved.
  if exists (select 1 from banned where hash in (p_ip_hash, p_client_hash)) then
    return json_build_object('status', 'received', 'moderation', 'pending');
  end if;

  -- Families and fan groups share Wi-Fi, so this is generous: 10 wishes a day per connection.
  if (select count(*) from christmas_wish_meta where ip_hash = p_ip_hash and created_at > now() - interval '24 hours') >= 10 then
    return json_build_object('status', 'rate_limited');
  end if;
  -- The exact same wish can't be sent twice in the same Christmas.
  if exists (select 1 from christmas_wishes where event_year = p_year and lower(message) = lower(v_msg)) then
    return json_build_object('status', 'duplicate');
  end if;

  -- Same filter as lightsticks: links, e-mail addresses, phone numbers and flagged words wait for a moderator.
  -- To moderate every wish before it can be published, replace 'approved' below with 'pending'.
  v_txt := lower(v_msg || ' ' || v_nick || ' ' || v_city);
  v_status := case
    when v_txt ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|ru|xyz|ly|me|co)\M|@[a-z0-9-]+\.[a-z])'
      or v_txt ~ '\d[\d\s().-]{8,}\d'
      or v_txt ~ '\m(fuck|shit|cunt|bitch|whore|slut|nigg|fag|retard|rape|kys|kill yourself|nazi)'
    then 'pending' else 'approved' end;

  insert into christmas_wishes (event_year, nickname, city, country_code, message, fan_since, locale, submission_timezone, status, approved_at)
  values (p_year, v_nick, v_city, p_country, v_msg, p_fan_since, nullif(left(coalesce(p_locale, ''), 35), ''), p_tz,
          v_status, case when v_status = 'approved' then now() end)
  returning id into v_id;
  insert into christmas_wish_meta (wish_id, event_year, client_hash, ip_hash) values (v_id, p_year, p_client_hash, p_ip_hash);
  return json_build_object('status', 'received', 'moderation', v_status);
exception when unique_violation then
  -- two presses arriving at the same moment: the first one won
  return json_build_object('status', 'already_sent', 'moderation', 'pending');
end $$;

-- ---------- Reading (public, but only once the Mailbag has opened for the visitor) ----------
-- Postcard shape: { id (public), n (nickname), c (city), cc (country code), m (message), s (fan since|null), d (YYYY-MM-DD) }
create or replace function public._christmas_card(w christmas_wishes) returns json
language sql stable set search_path = public as $$
  select json_build_object('id', w.public_id, 'n', w.nickname, 'c', w.city, 'cc', w.country_code, 'm', w.message,
                           's', w.fan_since, 'd', to_char((w.created_at at time zone w.submission_timezone)::date, 'YYYY-MM-DD'))
$$;

-- A page of approved postcards (oldest first), optionally for one country. Before the Mailbag opens: { sealed: true }.
create or replace function public.christmas_wishes_page(p_year int, p_tz text, p_country text default null,
                                                        p_offset int default 0, p_limit int default 24) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_country text := case when coalesce(p_country, '') ~ '^[A-Z]{2}$' then p_country end;
begin
  if not public._christmas_readable(p_year, p_tz) then return json_build_object('sealed', true); end if;
  return json_build_object('sealed', false, 'items', coalesce((
    select json_agg(public._christmas_card(w) order by w.id)
    from (select * from christmas_wishes
          where event_year = p_year and status = 'approved' and (v_country is null or country_code = v_country)
          order by id offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 24), 1), 50)) w
  ), '[]'::json));
end $$;

-- One postcard by its public id (shared links). Removed / not approved: { missing: true }.
create or replace function public.christmas_wish(p_year int, p_tz text, p_id text) returns json
language plpgsql stable security definer set search_path = public as $$
declare w christmas_wishes;
begin
  if not public._christmas_readable(p_year, p_tz) then return json_build_object('sealed', true); end if;
  select * into w from christmas_wishes where event_year = p_year and public_id = p_id and status = 'approved';
  if not found then return json_build_object('sealed', false, 'missing', true); end if;
  return json_build_object('sealed', false, 'item', public._christmas_card(w));
end $$;

-- Counters + countries for the filter: { sealed, wishes, countries, by: [[code, n], …] }. Approved wishes only.
create or replace function public.christmas_stats(p_year int, p_tz text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._christmas_readable(p_year, p_tz) then return json_build_object('sealed', true); end if;
  return (
    select json_build_object('sealed', false, 'wishes', coalesce(sum(n), 0), 'countries', count(*),
                             'by', coalesce(json_agg(json_build_array(country_code, n) order by n desc, country_code), '[]'::json))
    from (select country_code, count(*) as n from christmas_wishes where event_year = p_year and status = 'approved' group by country_code) t
  );
end $$;

-- Report a postcard. One report per connection per wish; 3 reports send it back to moderation.
create or replace function public.report_christmas_wish(p_year int, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text := public._ip_hash(); v_wid bigint;
begin
  select id into v_wid from christmas_wishes where event_year = p_year and public_id = p_id and status = 'approved';
  if not found then return; end if;
  insert into christmas_wish_reports (wish_id, ip_hash) values (v_wid, v_ip) on conflict do nothing;
  if not found then return; end if;
  update christmas_wishes set reports = reports + 1,
                              status = case when reports + 1 >= 3 then 'pending' else status end
  where id = v_wid;
end $$;

revoke execute on function public._christmas_wish_touch(), public._christmas_local_day(text), public._christmas_readable(int, text),
  public._christmas_card(christmas_wishes) from public, anon, authenticated;
revoke execute on function public.submit_christmas_wish(int, text, text, text, text, int, text, text, text, text) from public, anon, authenticated;
grant  execute on function public.submit_christmas_wish(int, text, text, text, text, int, text, text, text, text) to service_role;
grant  execute on function public.christmas_wishes_page(int, text, text, int, int), public.christmas_wish(int, text, text),
                           public.christmas_stats(int, text), public.report_christmas_wish(int, text)
  to anon, authenticated;

-- Moderation, day to day:
--   Pending:   Table Editor → christmas_wishes → filter status = pending → set 'approved' or 'hidden'
--   Reported:  sort by "reports"
--   Remove:    set status = 'hidden' (it disappears from the Mailbag; shared links show "no longer available")
--   Removal request from the author: find it by nickname + city, set status = 'hidden'
--   Emergency stop for new wishes: update christmas_events set enabled = false where year = 2026;
