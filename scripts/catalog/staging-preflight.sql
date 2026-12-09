-- Read-only. Run in the isolated test Supabase SQL Editor.
select current_database() as database_name,
       to_regclass('public.lights') is not null as lights_table,
       to_regclass('concert.shows') is not null as shows_table,
       to_regclass('concert.sources') is not null as sources_table,
       to_regclass('concert.profiles') is not null as profiles_table,
       to_regclass('concert.attendance') is not null as attendance_table,
       to_regclass('concert.settings') is not null as diary_gate,
       to_regclass('concert.identity_settings') is not null as identity_gate,
       to_regprocedure('public.concert_identity_ready()') is not null as identity_ready_rpc;
-- All flags should be true before continuing. This does not certify RLS or Auth configuration.
