# Operating the concert diary

## Reproduce the local environment

Use the repository root, Node 24, npm, Docker Compose v2, Python 3 with Playwright, and a Chromium executable on PATH. The test project binds to loopback. Start with a new Compose project volume. The local browser map uses the original device-preview mode. The database regression suite separately installs the original Millennium Lights SQL. Set no production credentials.

```sh
npm ci --no-audit --no-fund
node tests/concerts/local/setup.mjs
docker compose --env-file .concert-test/stack.env -f tests/concerts/local/compose.yaml up -d
set -a
. .concert-test/client.env
set +a
node --import tsx tests/concerts/local/migrate.ts
npm run concerts:import -- --dry-run
npm run concerts:import -- --apply
npm run concerts:import -- --file scripts/catalog/reviewed-history.json --apply
npm run concerts:import -- --file tests/concerts/fixtures/performances.json --fixtures --apply
npm run concerts:operator -- enable-writes
VITE_UMAMI_WEBSITE_ID=local-test VITE_CONCERTS_FIXTURES=on npm run dev -- --host 127.0.0.1 --port 5173
```

Wait for the local Auth service before migration. If it is still initializing, check Compose status and retry the transactional migration once auth.users exists. The setup script generates local credentials under the ignored `.concert-test` directory. Reuse its files for subsequent runs. The migration is applied once per database. The importer can be replayed. The database suites create and remove only their own temporary `concert_test_*` database. A loopback hostname, a permitted database name, and a URL without connection overrides are enforced by the operator commands.

Open `http://127.0.0.1:5173/concerts-and-events`. OTP messages arrive in Mailpit at `http://127.0.0.1:55434`. The two email templates use the numeric token. Local users can run the demo and use the capped fixture catalog without a provider key. For repeat browser checks in a second shell, source the same local client environment. The full command list is in [Test results](concert-test-results.md).

## Route ownership

| URL | HTML and client | Identity and canonical behavior |
|---|---|---|
| `/`, `/light/<id>`, `/milestone/<n>` | Original map entry src/main.tsx → App.tsx, route parser and existing light/milestone metadata handlers | Anonymous map, existing SEO and device edit-token ownership |
| `/about`, `/christmas/2026` | scripts/prerender.tsx, src/christmas.tsx | Existing pages, lightweight Concerts links when enabled |
| `/concerts-and-events` | concerts-and-events.html, scripts/concerts.ts, scripts/tour.ts and src/concerts/main.tsx | Public hub and guide at bsbarmy.com, guide survives disabled/missing client |
| `/concerts`, `/bsb-tour-schedule` | Permanent redirects in vercel.json and Vite local middleware | Existing canonical hub |
| `?tab=upcoming`, `?tab=my-shows` on the hub | Same HTML, allowed tab query, server robots header | Public upcoming list or signed-in private data. Shared hub canonical, filtered/private views excluded from indexing |
| `/concerts-and-events/show/<public-id>` | api/concert-show.js, exact Vercel rewrite, matching Vite dev and preview handlers | Public generic metadata with own canonical, 200 for a published record, 404 for absent/hidden, 503 for catalog outage. Private owner state loads separately |
| Other assets, APIs, points, OG, robots and sitemap | Existing routing and static assets | No global SPA rewrite |

Only the concert entry imports the concert session. The map uses its original store, device identity and `ml_mine` tokens. OTP uses an in-page form with an exact internal return destination. There is no token-bearing callback route. Profile and diary requests use the account token, server actor checks and no-store reads. Show HTML has no-store and no-referrer. Umami is domain-gated and strips personal properties and identifiers from concert events.

## Catalog and rights

The official schedule has 56 individual performance dates at 10 stops. The performance source is the guide's date array. Sale milestones and VIP information stay in the guide. Reviewed date and city parity on 2026-12-08 was 6 Las Vegas, 12 Toronto, 2 Mexico City, 17 London, 2 Vienna, 3 Amsterdam, 2 Berlin, 2 Zürich, 3 Hamburg and 3 Munich. Four dates are in 2026 and 48 in 2027. The guide uses the shorter Letzigrund label and the longer Allianz Arena label. The official feed and guide describe the same stops. [Official events](https://backstreetboys.com/events/)

Independent history contains one verified completed show, 2017-03-01 at The AXIS in Las Vegas. The reviewed manifest records the contemporaneous evidence and reviewer rationale. Other years have no verified historical coverage in this release. There are zero licensed setlist.fm records. The 11 synthetic fixtures include one unpublished performance and are restricted to local verification. [Opening-night review](https://www.billboard.com/music/concerts/backstreet-boys-larger-than-life-las-vegas-residency-review-7710004/)

The public setlist.fm developer terms and API documentation were reviewed. No written persistence grant was supplied. The live adapter is disabled by default. An API key alone does not authorize retention. An operator enabling it needs a genuine dated rights record for this project, scope of storage, attribution, reviewer, expiry and verified artist MBID. Keep the written evidence and key outside the repo. Review each imported candidate before publishing, retain only permitted facts and honor withdrawal. The adapter verifies the artist, caps pages/retries and reports a resume page. No bulk artist history was fetched. [API terms](https://www.setlist.fm/help/terms) · [API documentation](https://api.setlist.fm/docs/1.0/index.html)

For a new source, prepare a version 1 records file following scripts/catalog/reviewed-history.json. Include stable public ID, provider/external ID, local calendar date, venue identity, country, status, HTTPS source, check date and reviewer decision. Use a unique verified time/label for same-day performances. An unknown time stays empty. Resolve ambiguous wall times manually. Validate the dry-run counts and per-row errors before adding `--apply`. A conflicting batch rolls back. Preserve the external identity for a renamed venue or reschedule and supply `correction: "reschedule"` for a date move. A genuine replacement gets a new identity and `replacementOf`. Review duplicates with the source editor. The importer never infers deletion from a missing row.

## Moderation, privacy and personal data

Run `npm run concerts:operator -- queue` in a trusted console. The local review command is `npm run concerts:operator -- review-memory --id ENTRY --revision REV --decision approved --reason "checked exact revision"`. Use `review-name` for names and `rejected` or `hidden` when appropriate. Keep queue contents private. New/renamed names require approval. Public names also require explicit per-show consent and current eligibility. A public memory requires its own submission, an approved name, moderation and eligible attendance. A text edit resets approval. Review rechecks the revision under lock. Removing attendance clears the favorite and retains an author-managed private draft. Re-adding attendance requires a new submission for publication.

Public entry reports are authenticated, rate limited and deduplicated per actor and public entry. Operators inspect the private queue, hide or reject the appropriate exact revision and record a short reason without copying personal content. Missing-show and correction forms go through the existing contact channel. Verify a suggestion independently before importing. Run `npm run concerts:operator -- retention` to remove expired read buckets, actor rate windows older than one day, reports after 90 days and operational audits after 180 days. Catalog history is retained. The owner should review these periods and the public privacy wording before release.

Users can delete individual records in My Shows. For account deletion, verify control of the sign-in address through the existing support process, confirm the scope, revoke active sessions and delete that auth user using a trusted operator interface. Cascading constraints remove that account's profile, attendance, favorite, memories, reports and actor quota. Non-content operational audits expire under the retention rule. Include backup expiry in the response to the requester. Do not map the request to anonymous light tokens. Those remain under their original owner's control.

## Change and recovery procedure

1. Save a restorable backup of the target database and auth configuration. Review grants/default privileges, trusted function owners, configured extensions and restore procedures on an isolated copy. Apply only supabase/migrations/2026-12-08_concerts.sql after the site's existing migrations. It runs in a transaction and creates a disabled server gate. Expose only the public RPC schema to PostgREST.
2. Keep the client flag off while checking imported source rights, exact performance IDs, coverage and moderation staffing. This repo's importer deliberately targets local databases only. Any future production import needs a separately reviewed operator process and current source verification.
3. For an authorized future release, configure `VITE_CONCERTS_URL` and `VITE_CONCERTS_ANON_KEY` for the same project in the browser build and server handler. Never use a service key there. Configure email OTP, sender domain, token template, expiration, delivery limits and the exact HTTPS site URL/allowed redirects. Keep previews on a separate test environment. Check trusted proxy handling for rate buckets. Keep the low request-body limit and only expose necessary methods at the gateway.
4. Build using `npm run build` with `VITE_CONCERTS_DIARY=on` for the interactive UI. The SQL gate is independently controlled by a trusted operator using `update concert.settings set writes=true`. `CONCERTS_INDEX=on` is a separate build/server decision for reviewed pages. Verify canonical and search data before enabling it. Check the original map, token ownership, holidays, moderation and account deletion before any release decision.
5. For rollback, first set the SQL gate false, then rebuild with `VITE_CONCERTS_DIARY=off` and remove the indexing flag. Keep the migration and saved records. Restore service by fixing the cause, running the same local suites, checking record counts and re-enabling the gates separately. Reserve backup restoration for reviewed recovery. Destructive downs are unnecessary.

Optional `CONCERTS_METRICS=on` logs only HTTP status and broad duration buckets for detail HTML. Track aggregate 4xx/5xx, rate-limit counts, database latency, email delivery failures, queue age and provider budget through trusted service dashboards. Never log OTPs, raw IPs, auth headers, email addresses, names or memory text. Per opened show, budget one metadata lookup for HTML, one client detail fetch, one names page, an optional memories page and an optional owner fetch. A first browse normally makes one years and one search request. My Shows loads one owner page plus session restoration. Personal PNG work runs in the browser. No new paid service was provisioned. Hosting, email volumes, cache hit rates and operator moderation time are unknown. Use measured local results and actual staged traffic for any cost forecast.

## Current release decision

Ready for local review. Production authorization, backup/restore rehearsal, trusted proxy checks, real email delivery and owner acceptance of the privacy/moderation process are outstanding. Live historical provider retention is unavailable without a written grant. No production service was exercised. The public catalog is deliberately limited to the documented source coverage.

Search uses PostgreSQL simple full-text matching on folded terms across venue, city, tour and aliases. An empty query browses the selected year or all years. Short tokens match full tokens, with no arbitrary substring scan. The function uses PostgreSQL normalization and translation without an optional unaccent extension. Cursors include the filter fingerprint, venue date, time and public ID. A changed filter resets pagination. Concurrent catalog corrections can move a row across pages, so refresh to start from the newly reviewed order. An owner total counts eligible attended performances across the full diary before paging. Ineligible historical records remain privately manageable in the unresolved group.

A possible future private ranking could migrate the existing favorite to rank one and retain a state-aware attended relationship for each entry. Unique constraints on (actor, rank) and (actor, show_id) would prevent duplicate positions and performances. Such a change would require a separate migration and consent review.

## Catalog update (2026-12-09)

For the latest reviewed historical batch, offline checks, isolated SQL import and account setup, see [CATALOG-ACCOUNTS-19-22.md](CATALOG-ACCOUNTS-19-22.md). Older coverage numbers above describe the initial catalog.
