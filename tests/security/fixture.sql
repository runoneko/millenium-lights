-- Minimal copy of the production objects the IP/HMAC migration touches (tables only, no real data).
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create schema if not exists vault;
create table if not exists vault.secrets (name text primary key, decrypted_secret text);
create or replace view vault.decrypted_secrets as select * from vault.secrets;
create table public.lights (id text primary key, status text not null default 'published', reports int not null default 0);
create table public.reports (id bigserial primary key, light_id text references public.lights(id) on delete cascade, ip_hash text, created_at timestamptz default now());
create table public.christmas_wishes (id bigserial primary key, event_year int, public_id text unique, status text, reports int not null default 0);
create table public.christmas_wish_reports (wish_id bigint references public.christmas_wishes(id), ip_hash text not null, created_at timestamptz default now(), primary key (wish_id, ip_hash));
create schema concert;
create table concert.read_secret (singleton boolean primary key check(singleton), salt uuid not null);
insert into concert.read_secret values (true, gen_random_uuid());
create table concert.read_budget (bucket bytea primary key, expires timestamptz not null, used int not null);
grant usage on schema public to anon, authenticated;
