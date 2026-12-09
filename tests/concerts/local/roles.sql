create role anon;
create role authenticated;
create role service_role;
create role supabase_admin;
create schema auth;
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create function auth.uid() returns uuid language sql stable as $$
 select (nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub')::uuid
$$;
grant usage on schema auth to anon,authenticated;
