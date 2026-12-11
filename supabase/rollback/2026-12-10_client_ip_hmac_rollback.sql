-- Rollback of 2026-12-10_client_ip_hmac.sql: puts back the previous functions exactly as they were.
-- Reports made in between keep their "h2:" hashes; they simply stop matching new reports.
begin;
create or replace function public._ip_hash() returns text
language sql stable security definer set search_path to 'public', 'extensions' as $$
  select encode(digest(
    coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown')
    || 'CHANGE-ME-millennium-lights-salt', 'sha256'), 'hex')
$$;
create or replace function public.report_light(p_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_ip text := public._ip_hash();
begin
  if exists (select 1 from reports where light_id = p_id and ip_hash = v_ip) then return; end if;
  insert into reports (light_id, ip_hash) values (p_id, v_ip);
  update lights set reports = reports + 1,
                    status = case when reports + 1 >= 5 and status = 'published' then 'pending' else status end
  where id = p_id;
end $$;
create or replace function public.report_christmas_wish(p_year integer, p_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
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
create or replace function concert.take_read_budget(category text, maximum int) returns void
language plpgsql volatile set search_path = '' as $$
declare minute timestamptz := date_trunc('minute', statement_timestamp()); k bytea; n int;
 headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
begin
  select sha256(convert_to(salt::text || category || minute::text || coalesce(auth.uid()::text,
    btrim(split_part(headers ->> 'x-forwarded-for', ',', -1)), 'local'), 'UTF8')) into k from concert.read_secret;
  delete from concert.read_budget where bucket in (select bucket from concert.read_budget where expires <= minute limit 16);
  insert into concert.read_budget as b values (k, minute + interval '1 minute', 1)
  on conflict (bucket) do update set used = b.used + 1 returning used into n;
  if n > maximum then raise exception 'RATE_LIMITED' using errcode = 'PT429'; end if;
end $$;
revoke all on function public._ip_hash() from public;
revoke all on function concert.take_read_budget(text, int) from public;
drop function if exists public._ip_hmac(text);
drop function if exists public._client_ip();
drop function if exists public._valid_ip(text);
commit;
-- The Vault key can stay (harmless) or be removed in Project Settings → Vault.
