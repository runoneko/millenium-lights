-- Millennium Lights · issue reports (bugs, catalogue corrections, suggestions).
-- Written only by the `report` Edge Function (service role). No public read, update or delete.
-- Reviewed by the team in the Supabase Table Editor (concert.issue_reports) and Storage (bucket issue-reports).
-- Community corrections never change catalogue rows: they are just reports until a person acts on them.
-- Rollback: rollback/2026-12-12_issue_reports_rollback.sql
begin;
set local lock_timeout = '5s';

create table concert.issue_reports (
  id                   uuid primary key default gen_random_uuid(),
  ref_no               bigint generated always as identity unique,
  reference_code       text generated always as ('ML-' || lpad(ref_no::text, 4, '0')) stored,
  request_id           uuid not null unique,                       -- set by the browser: a repeated send returns the same report
  category             text not null check (category in (
                         'broken','visual','concert_info','missing_concert','venue_info','performance','suggestion','other',
                         'correction','wrong_date','wrong_venue','duplicate_concert','wrong_status',
                         'wrong_location','duplicate_venue')),
  severity             text not null default 'unclassified' check (severity in ('unclassified','critical','high','medium','low')),
  status               text not null default 'new' check (status in ('new','triaged','in_progress','resolved','duplicate','dismissed')),
  description          text not null check (length(description) between 5 and 2000),
  reporter_email       text check (reporter_email is null or (length(reporter_email) <= 254 and reporter_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$')),
  reporter_user_id     uuid,                                        -- only when the browser proved a signed-in (or guest) session
  source_route         text check (length(source_route) <= 300),
  section              text check (section in ('map','i-was-there','guide','other')),
  entity_type          text check (entity_type in ('concert','venue','catalogue','light','profile')),
  entity_id            text check (length(entity_id) <= 200),
  suggested_correction text check (length(suggested_correction) <= 1000),
  source_url           text check (source_url is null or (length(source_url) <= 500 and source_url ~ '^https?://')),
  diagnostic_context   jsonb check (pg_column_size(diagnostic_context) <= 8192),
  attachment_path      text check (length(attachment_path) <= 200),
  duplicate_of         uuid references concert.issue_reports(id) on delete set null,
  internal_notes       text,
  ip_hash              text,                                        -- salted hash, for rate limits only
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  resolved_at          timestamptz
);
create index issue_reports_open_idx   on concert.issue_reports (status, created_at desc);
create index issue_reports_entity_idx on concert.issue_reports (entity_type, entity_id) where entity_id is not null;
create index issue_reports_ip_idx     on concert.issue_reports (ip_hash, created_at desc);

-- Keep updated_at / resolved_at right when the team edits a row in the Table Editor.
create function concert.issue_reports_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status in ('resolved','duplicate','dismissed') and old.status not in ('resolved','duplicate','dismissed') then new.resolved_at := now(); end if;
  if new.status not in ('resolved','duplicate','dismissed') then new.resolved_at := null; end if;
  return new;
end $$;
create trigger issue_reports_touch before update on concert.issue_reports for each row execute function concert.issue_reports_touch();

-- Locked down: RLS on and no policies, so only the service role (Edge Function) and the dashboard can touch it.
alter table concert.issue_reports enable row level security;
revoke all on concert.issue_reports from public, anon, authenticated;
revoke all on function concert.issue_reports_touch() from public, anon, authenticated;

-- Team overview (dashboard only).
create view concert.issue_reports_summary with (security_invoker = true) as
select count(*)                                                                          as total,
       count(*) filter (where status in ('new','triaged','in_progress'))                as unresolved,
       count(*) filter (where severity = 'critical' and status in ('new','triaged','in_progress')) as critical_open,
       count(*) filter (where entity_type in ('concert','venue','catalogue'))           as catalogue,
       count(*) filter (where category = 'suggestion')                                  as suggestions,
       count(*) filter (where created_at > now() - interval '7 days')                   as last_7_days
from concert.issue_reports;
revoke all on concert.issue_reports_summary from public, anon, authenticated;

-- The only way in: called by the `report` Edge Function with the service role. Validates again, rate-limits by
-- salted IP hash, and returns the same reference when the browser repeats a request.
create function public.issue_report_create(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r concert.issue_reports; ip text := nullif(p->>'ip_hash', ''); recent int;
begin
  if p is null or ip is null or (p->>'request_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'INVALID_INPUT'; end if;
  select * into r from concert.issue_reports where request_id = (p->>'request_id')::uuid;
  if found then return jsonb_build_object('id', r.id, 'reference', r.reference_code, 'repeat', true, 'notify', false); end if;
  if (select count(*) from concert.issue_reports where ip_hash = ip and created_at > now() - interval '1 hour') >= 4
     or (select count(*) from concert.issue_reports where ip_hash = ip and created_at > now() - interval '1 day') >= 12
     or (select count(*) from concert.issue_reports where created_at > now() - interval '1 hour') >= 120 then raise exception 'RATE_LIMITED'; end if;
  if nullif(p->>'attachment_path', '') is not null
     and (select count(*) from concert.issue_reports where attachment_path is not null and created_at > now() - interval '1 day') >= 60 then raise exception 'ATTACHMENT_LIMIT'; end if;
  select count(*) into recent from concert.issue_reports where created_at > now() - interval '1 hour';
  insert into concert.issue_reports (request_id, category, description, reporter_email, reporter_user_id, source_route, section,
                                     entity_type, entity_id, suggested_correction, source_url, diagnostic_context, attachment_path, ip_hash)
  values ((p->>'request_id')::uuid, p->>'category', p->>'description', nullif(p->>'reporter_email', ''), nullif(p->>'reporter_user_id', '')::uuid,
          nullif(p->>'source_route', ''), nullif(p->>'section', ''), nullif(p->>'entity_type', ''), nullif(p->>'entity_id', ''),
          nullif(p->>'suggested_correction', ''), nullif(p->>'source_url', ''), p->'diagnostic_context', nullif(p->>'attachment_path', ''), ip)
  returning * into r;
  return jsonb_build_object('id', r.id, 'reference', r.reference_code, 'repeat', false, 'notify', recent < 30);
end $$;

-- When the screenshot upload fails after the report was saved, keep the report and forget the path.
create function public.issue_report_drop_attachment(p_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update concert.issue_reports set attachment_path = null where id = p_id;
$$;

-- Retention, run occasionally by the Edge Function: diagnostics older than 180 days are cleared, and screenshots
-- older than 90 days are released (the function returns their paths so it can delete the files from Storage).
create function public.issue_report_purge() returns setof text
language plpgsql volatile security definer set search_path = '' as $$
begin
  update concert.issue_reports set diagnostic_context = null where diagnostic_context is not null and created_at < now() - interval '180 days';
  return query
    with old as (select id, attachment_path from concert.issue_reports
                 where attachment_path is not null and created_at < now() - interval '90 days' limit 50 for update skip locked)
    update concert.issue_reports t set attachment_path = null from old where t.id = old.id returning old.attachment_path;
end $$;

revoke all on function public.issue_report_create(jsonb), public.issue_report_drop_attachment(uuid), public.issue_report_purge() from public, anon, authenticated;
grant execute on function public.issue_report_create(jsonb), public.issue_report_drop_attachment(uuid), public.issue_report_purge() to service_role;

-- Private bucket for optional screenshots: 2 MB, PNG / JPEG / WebP only. No storage policies = no public access.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-reports', 'issue-reports', false, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

commit;
