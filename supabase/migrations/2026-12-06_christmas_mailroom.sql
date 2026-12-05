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
