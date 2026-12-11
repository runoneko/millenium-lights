# Report an issue · Millennium Lights

Bug reports, catalogue corrections and suggestions, from the map and from I Was There.

## How it works

```
Browser (lazy form, 8 kB, only when opened)
  └─ POST multipart → Edge Function `report`
        ├─ checks: origin, size, fields, honeypot, time, Turnstile, real image type
        ├─ public.issue_report_create (service role only): rate limits, idempotency, insert
        ├─ Storage `issue-reports` (private): screenshot, if any
        └─ notice (best effort): e-mail via Resend, Telegram if configured
Team: Supabase Table Editor → concert.issue_reports (+ concert.issue_reports_summary), Storage → issue-reports
```

- Corrections never touch `concert.shows` or any catalogue table. A person reads them and edits the catalogue by hand.
- Nothing loads for visitors who never open the form: no polling, no extra request on page load.
- The only always-on code is a 5-item in-memory list of recent page errors (`src/lib/errors.ts`).

## Where the buttons are

| Place | Button | Saves as |
|---|---|---|
| Map → About | Report an issue | general categories |
| I Was There → footer and "About I Was There" | Report an issue | general categories |
| Concert page | Suggest a correction or report a problem | `entity_type=concert`, `entity_id=<public id>` |
| Venue page | Suggest a correction or report a problem | `entity_type=venue`, `entity_id=<name · city · country>` |
| Shows (past/upcoming) and search | Report a missing concert | `entity_type=catalogue` |

The previous "Suggest a correction / Suggest a missing show" form (`Suggestion.tsx`, sent by e-mail through `contact`) is replaced by these.

## Deploy (in this order)

1. **SQL** — Supabase SQL Editor, run `supabase/migrations/2026-12-12_issue_reports.sql` (one transaction).
   It creates the table, three service-role-only functions, the summary view and the private bucket `issue-reports` (2 MB, PNG/JPEG/WebP).
2. **Edge Function** — deploy `supabase/functions/report` (both files):
   `supabase functions deploy report --no-verify-jwt`
   (`--no-verify-jwt` because anonymous visitors send the anon key; the function checks a real session itself.)
3. **Secrets** — the function reuses the `contact` ones. Required: `ALLOWED_ORIGINS`, `CONTACT_SALT`. Recommended: `TURNSTILE_SECRET`, `IP_SOURCE`.
   E-mail notice (optional): `RESEND_API_KEY`, `CONTACT_FROM`, `CONTACT_TO`.
   Telegram (optional, off until both are set): `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Optional `REPORTS_ADMIN_URL` (link in notices, e.g. your Table Editor URL).
   Never paste these values in chat or in the repository.
4. **Frontend** — normal Vercel deploy. No new environment variables. The build id shown in reports comes from Vercel's `VERCEL_GIT_COMMIT_SHA`.

## Daily use (no admin panel)

- Open reports: Table Editor → `concert.issue_reports`, filter `status` in `new, triaged, in_progress`, sort by `created_at`.
- Set `severity`, `status`, `internal_notes`, `duplicate_of` directly in the row. `updated_at` and `resolved_at` update by themselves.
- Screenshot: copy `attachment_path`, open Storage → `issue-reports` → that path.
- Overview: `select * from concert.issue_reports_summary;`
- Reports about one concert: `select * from concert.issue_reports where entity_type='concert' and entity_id='ml-show-0058';`
- Likely duplicates: `select entity_type, entity_id, count(*) from concert.issue_reports where status not in ('resolved','dismissed') group by 1,2 having count(*)>1;`

## Limits and retention

- Per connection: 4 reports/hour, 12/day. Whole site: 120/hour. Screenshots: 60/day. Notices: at most 30/hour.
- A repeated send (same request id, e.g. double tap or retry) returns the same reference; nothing is duplicated.
- Screenshots older than 90 days are deleted and diagnostics older than 180 days cleared, by the function itself (about 1 in 50 submissions runs the clean-up). Reports themselves are kept until you delete them.

## Rollback

1. Remove the buttons: redeploy the previous frontend.
2. `supabase functions delete report`.
3. Empty the bucket `issue-reports` in Storage, then run `supabase/rollback/2026-12-12_issue_reports_rollback.sql` (deletes all reports).

## Check after deploying (1 minute)

The function must be deployed with the exact lowercase name `report`. A name the gateway does not know answers 404 **without CORS headers**, which browsers show only as "Load failed" (Safari) or "Failed to fetch" (Chrome).

```
curl -i -X OPTIONS https://<project-ref>.supabase.co/functions/v1/report -H "Origin: https://bsbarmy.com"
```
Expect `200` and `access-control-allow-origin: https://bsbarmy.com`. Then send one synthetic report from the site and find it in `concert.issue_reports`.

## Logs

Edge Function logs have one JSON line per request: `{"fn":"report","rid":"…","stage":"saved|validate|spam|turnstile|rate|insert|upload|origin|ip|file|crash","status":…}`.
They never contain e-mail addresses, descriptions, tokens or IPs. Filter by `"fn":"report"` and `stage` in Supabase → Edge Functions → report → Logs.
