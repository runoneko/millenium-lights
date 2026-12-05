-- Rollback for 2026-12-06_christmas_mailroom.sql
-- Option A (recommended): just close the Mailroom and keep every wish.
--   update public.christmas_events set enabled = false where year = 2026;
--
-- Option B: remove the functions (the site then shows "The elves dropped the mail" on send, and a sealed
-- Mailbag). Wishes stay in the tables.
drop function if exists public.submit_christmas_wish(int, text, text, text, text, int, text, text, text, text);
drop function if exists public.christmas_wishes_page(int, text, text, int, int);
drop function if exists public.christmas_wish(int, text, text);
drop function if exists public.christmas_stats(int, text);
drop function if exists public.report_christmas_wish(int, text);
--
-- Option C (DESTROYS every Christmas wish — only if you are sure, e.g. after a failed test):
-- drop table if exists public.christmas_wish_reports, public.christmas_wish_meta, public.christmas_wishes, public.christmas_events cascade;
-- drop function if exists public._christmas_card(christmas_wishes), public._christmas_readable(int, text),
--                         public._christmas_local_day(text), public._christmas_wish_touch();
