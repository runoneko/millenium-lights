-- Removes the issue reports table and its helpers. Deletes every report.
-- Screenshots are not deleted by SQL: empty the bucket issue-reports in Storage first, then run this.
begin;
drop function if exists public.issue_report_create(jsonb), public.issue_report_drop_attachment(uuid), public.issue_report_purge();
drop view if exists concert.issue_reports_summary;
drop table if exists concert.issue_reports;
drop function if exists concert.issue_reports_touch();
delete from storage.buckets where id = 'issue-reports' and not exists (select 1 from storage.objects where bucket_id = 'issue-reports');
commit;
