-- Rollback of supabase/migrations/2026-12-03_top_sharers.sql
-- Kept OUTSIDE supabase/migrations/ so no automated migration run can execute it. Run it by hand only.
-- Safe at any time: the "light" Edge Function falls back to light_stick() when light_stick_ref() is missing,
-- and the website hides the counter / shows "unavailable" in the Top Sharers tab.
-- The two columns are kept on purpose (they hold the referrals collected so far and cost nothing).

drop function if exists public.light_stick_ref(text, text, text, text, text, int, text, double precision, double precision, text, text, text, text);
drop function if exists public.my_sparks(text[], text[]);
drop function if exists public.set_sharer_public(text, text, boolean);
drop function if exists public.top_sharers();
drop function if exists public._sharer_counts(text);
drop index if exists public.lights_ref_idx;

-- Only if you want to erase the referral data for good (irreversible):
-- alter table public.lights drop column if exists ref_id;
-- alter table public.lights drop column if exists sharer_public;
