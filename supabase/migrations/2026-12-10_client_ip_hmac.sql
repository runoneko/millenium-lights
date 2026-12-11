-- ============================================================================================
-- Audit points 1 + 2 (definitive): trusted client IP for direct RPC calls + HMAC hashes (Vault key)
-- ============================================================================================
-- Diagnostic result (direct RPC, 2026-12-10):
--   • x-forwarded-for position 1 can be forged by the visitor  → never used
--   • cf-connecting-ip is set by Cloudflare; forging it is rejected (error 1000) → trusted source
--   • with a forged XFF, the real IP stays in the LAST xff position, equal to cf-connecting-ip
-- Trust rule: cf-connecting-ip must be a plain IPv4/IPv6 address AND, when x-forwarded-for exists,
-- equal its last value (both written by the edge). Anything else = no trusted IP = NULL. There is no
-- fallback to xff:1 and no shared "unknown" bucket: callers refuse to act without a trusted IP.
--
-- Note: calls made by our own backend (Vercel → Supabase) carry the SERVER's IP, not the visitor's.
-- Today no backend call uses these functions (api/concert-show.js calls concert_show, which has no
-- rate limit or hashing). Keep it that way, or pass the visitor's IP explicitly from a trusted backend.
--
-- BEFORE running this file, once, in the SQL Editor (the key is generated in the database and never
-- appears in a file, a migration or a chat):
--   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ml_ip_hmac_key',
--                              'HMAC key for anonymous connection hashes (reports, rate limits)');
-- Rollback: supabase/rollback/2026-12-10_client_ip_hmac_rollback.sql
-- Regression tests: tests/security/ip_hmac.test.sql
-- ============================================================================================

begin;   -- all or nothing

do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'ml_ip_hmac_key') then
    raise exception 'Create the Vault secret ml_ip_hmac_key first (see the header of this file)';
  end if;
end $$;

-- A plain IPv4/IPv6 address in canonical form, or NULL (no masks, ranges, names or garbage).
create or replace function public._valid_ip(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare a inet;
begin
  if p is null or p = '' or length(p) > 45 or p ~ '[/[:space:]]' then return null; end if;
  a := p::inet;
  return host(a);
exception when others then return null;
end $$;

-- The visitor's IP for direct calls to the Supabase API, or NULL if it can't be trusted.
create or replace function public._client_ip() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  cf text := public._valid_ip(btrim(h ->> 'cf-connecting-ip'));
  xff text[] := array(select btrim(p) from unnest(string_to_array(coalesce(h ->> 'x-forwarded-for', ''), ',')) p where btrim(p) <> '');
begin
  if cf is null then return null; end if;
  if cardinality(xff) > 0 and public._valid_ip(xff[cardinality(xff)]) is distinct from cf then return null; end if;
  return cf;
end $$;

-- HMAC-SHA256 with the Vault key: without the key a hash can't be turned back into an IP.
create or replace function public._ip_hmac(p_value text) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_value is null then null else
    encode(extensions.hmac(convert_to(p_value, 'UTF8'),
                           convert_to((select decrypted_secret from vault.decrypted_secrets where name = 'ml_ip_hmac_key'), 'UTF8'),
                           'sha256'), 'hex') end
$$;

-- NULL when there is no trusted IP (callers must not act on NULL).
create or replace function public._ip_hash() returns text
language sql stable security definer set search_path = '' as $$
  select 'h2:' || public._ip_hmac(public._client_ip())
$$;

-- Reports: without a trusted IP the report is ignored (otherwise NULL would bypass "one per connection").
create or replace function public.report_light(p_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_ip text := public._ip_hash();
begin
  if v_ip is null then return; end if;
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
  if v_ip is null then return; end if;
  select id into v_wid from christmas_wishes where event_year = p_year and public_id = p_id and status = 'approved';
  if not found then return; end if;
  insert into christmas_wish_reports (wish_id, ip_hash) values (v_wid, v_ip) on conflict do nothing;
  if not found then return; end if;
  update christmas_wishes set reports = reports + 1,
                              status = case when reports + 1 >= 3 then 'pending' else status end
  where id = v_wid;
end $$;

-- I Was There read limits: signed-in fans by account, others by trusted IP; no trusted IP → refused.
create or replace function concert.take_read_budget(category text, maximum int) returns void
language plpgsql volatile set search_path = '' as $$
declare minute timestamptz := date_trunc('minute', statement_timestamp()); k bytea; n int;
  who text := coalesce(auth.uid()::text, 'ip:' || public._client_ip());
begin
  if who is null then raise exception 'CLIENT_IP_REQUIRED' using errcode = 'PT400'; end if;
  select sha256(convert_to(salt::text || category || minute::text || who, 'UTF8')) into k from concert.read_secret;
  delete from concert.read_budget where bucket in (select bucket from concert.read_budget where expires <= minute limit 16);
  insert into concert.read_budget as b values (k, minute + interval '1 minute', 1)
  on conflict (bucket) do update set used = b.used + 1 returning used into n;
  if n > maximum then raise exception 'RATE_LIMITED' using errcode = 'PT429'; end if;
end $$;

revoke all on function public._valid_ip(text), public._client_ip(), public._ip_hmac(text), public._ip_hash()
  from public, anon, authenticated;
revoke all on function concert.take_read_budget(text, int) from public;
-- report_light / report_christmas_wish keep their existing grants (anon, authenticated).

commit;
