-- Regression tests for 2026-12-10_client_ip_hmac.sql (audit points 1 + 2). Run with ./run.sh
\set ON_ERROR_STOP 1
create or replace function pg_temp.eq(a anyelement, b anyelement, what text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception 'FAIL %: got %, expected %', what, a, b; end if; raise notice 'ok  %', what; end $$;
create or replace function pg_temp.hdr(j text) returns void language sql as $$ select set_config('request.headers', j, false) $$;

-- IP format
select pg_temp.eq(public._valid_ip('85.253.10.20'), '85.253.10.20', 'IPv4 accepted');
select pg_temp.eq(public._valid_ip('2001:DB8:0:0::1'), '2001:db8::1', 'IPv6 accepted and normalised');
select pg_temp.eq(public._valid_ip('10.0.0.0/8'), null::text, 'CIDR rejected');
select pg_temp.eq(public._valid_ip('example.com'), null::text, 'hostname rejected');
select pg_temp.eq(public._valid_ip('1.2.3.4 '), null::text, 'whitespace rejected');
select pg_temp.eq(public._valid_ip(''), null::text, 'empty rejected');

-- Trust rule — real RPC diagnostic of 2026-12-10 (database rule; the Edge rule is different, see edge-ip.test.mjs)
-- normal: XFF has one value (real), CF real · forged XFF: pos 1 fake, pos 2 real, CF real · forged X-Real-IP: dropped
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"85.253.10.20","x-real-ip":"203.0.113.7"}');
select pg_temp.eq(public._client_ip(), '85.253.10.20', 'diagnostic: forged X-Real-IP has no effect');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"85.253.10.20"}');
select pg_temp.eq(public._client_ip(), '85.253.10.20', 'normal request → real IP');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"203.0.113.7, 85.253.10.20"}');
select pg_temp.eq(public._client_ip(), '85.253.10.20', 'forged XFF position 1 is ignored');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"85.253.10.20, 203.0.113.7"}');
select pg_temp.eq(public._client_ip(), null::text, 'cf and last XFF disagree → untrusted');
select pg_temp.hdr('{"x-forwarded-for":"85.253.10.20"}');
select pg_temp.eq(public._client_ip(), null::text, 'no cf-connecting-ip → untrusted (no xff:1 fallback)');
select pg_temp.hdr('{"cf-connecting-ip":"garbage"}');
select pg_temp.eq(public._client_ip(), null::text, 'invalid cf-connecting-ip → untrusted');
select pg_temp.hdr('{"cf-connecting-ip":"2001:db8::1"}');
select pg_temp.eq(public._client_ip(), '2001:db8::1', 'IPv6 without XFF → trusted');

-- HMAC
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20"}');
select pg_temp.eq(left(public._ip_hash(), 3), 'h2:', 'hash has h2: prefix');
select pg_temp.eq(length(public._ip_hash()), 67, 'hash is HMAC-SHA256 hex');
select pg_temp.eq(public._ip_hash() = 'h2:' || encode(extensions.digest('85.253.10.20', 'sha256'), 'hex'), false, 'hash is not a plain SHA-256 of the IP');
select pg_temp.hdr('{}');
select pg_temp.eq(public._ip_hash(), null::text, 'no trusted IP → NULL hash (no shared "unknown" bucket)');

-- Reports: one per trusted connection; forged headers and missing IP do nothing
insert into public.lights (id) values ('abc123');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"203.0.113.1, 85.253.10.20"}');
select public.report_light('abc123');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"203.0.113.2, 85.253.10.20"}');
select public.report_light('abc123');
select pg_temp.eq((select reports from public.lights where id = 'abc123'), 1, 'forged XFF can''t multiply reports');
select pg_temp.hdr('{}');
select public.report_light('abc123'); select public.report_light('abc123');
select pg_temp.eq((select reports from public.lights where id = 'abc123'), 1, 'report without trusted IP is ignored');
do $$ begin
  for i in 2..5 loop
    perform set_config('request.headers', format('{"cf-connecting-ip":"85.253.10.%s"}', i), false);
    perform public.report_light('abc123');
  end loop;
end $$;
select pg_temp.eq((select status from public.lights where id = 'abc123'), 'pending', '5 distinct connections still send a light to review');
insert into public.christmas_wishes (event_year, public_id, status) values (2026, 'w1', 'approved');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20"}');
select public.report_christmas_wish(2026, 'w1'); select public.report_christmas_wish(2026, 'w1');
select pg_temp.eq((select reports from public.christmas_wishes where public_id = 'w1'), 1, 'wish report counted once per connection');
select pg_temp.hdr('{}');
select public.report_christmas_wish(2026, 'w1');
select pg_temp.eq((select reports from public.christmas_wishes where public_id = 'w1'), 1, 'wish report without trusted IP is ignored');

-- Read budget: per visitor, not shared; refused without identity
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20"}');
select concert.take_read_budget('t', 2); select concert.take_read_budget('t', 2);
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.99"}');
select concert.take_read_budget('t', 2);
select pg_temp.eq(true, true, 'another visitor has its own budget');
select pg_temp.hdr('{"cf-connecting-ip":"85.253.10.20","x-forwarded-for":"203.0.113.9, 85.253.10.20"}');
do $$ begin perform concert.take_read_budget('t', 2); raise exception 'FAIL budget not enforced'; exception when sqlstate 'PT429' then raise notice 'ok  3rd read in a minute is limited (forged XFF does not help)'; end $$;
select pg_temp.hdr('{}');
do $$ begin perform concert.take_read_budget('t', 2); raise exception 'FAIL anonymous read without IP accepted'; exception when sqlstate 'PT400' then raise notice 'ok  read without trusted IP or account is refused'; end $$;
select set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
select concert.take_read_budget('t', 2);
select pg_temp.eq(true, true, 'signed-in fan without IP is budgeted by account');
select set_config('test.uid', '', false);

-- Privileges
set role anon;
do $$ begin perform public._ip_hash(); raise exception 'FAIL anon can call _ip_hash'; exception when insufficient_privilege then raise notice 'ok  anon cannot call _ip_hash'; end $$;
do $$ begin perform public._ip_hmac('x'); raise exception 'FAIL anon can call _ip_hmac'; exception when insufficient_privilege then raise notice 'ok  anon cannot call _ip_hmac'; end $$;
do $$ begin perform public._client_ip(); raise exception 'FAIL anon can call _client_ip'; exception when insufficient_privilege then raise notice 'ok  anon cannot call _client_ip'; end $$;
reset role;
select 'ALL IP/HMAC TESTS PASSED';
