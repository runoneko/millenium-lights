# I Was There acceptance report

**Local delivery, 2026-12-08.** The 150 rows below follow the original master-prompt order. 149 pass locally. One is blocked in part by the reference pack’s restriction on applying its SQL dumps. The feature remains off by default. Local acceptance does not authorize a production release.

The feature branch is `feature/i-was-there`. Its parent is the untouched packed Millennium Lights snapshot on `main` at `8caca6ed90c15cbd81477767a2fbed591e89b2c2`. The catalog has 52 reviewed upcoming performances, one independently verified completed performance and zero licensed historical imports. Eleven additional synthetic performances were used only in local tests. Production OTP delivery, deployed permissions, gateway settings, historical data rights, privacy wording and staffing still need owner review. Read [test results](concert-test-results.md), [operations](concerts-operations.md) and [source review](concerts-reuse.md) for reproduction and release constraints.

Each row links its evidence. DB refers to the integration assertions and benchmark runner, Browser and Edge to real headless Chromium journeys, and Routes to the local HTTP/handler checks. Code inspections complement these executions. OTP callback-specific checks are inapplicable because the product uses numeric codes entered in-page. Production-specific behavior was exercised through local builds and handlers as specified for this delivery.

## Baseline and isolation

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-001 | Locate implementation and donor roots | PASS | Original snapshot commit, archive checksum, branch and reference roots recorded. [Audit](concerts-reuse.md) |
| IWT-002 | Respect repository instructions | PASS | Clean baseline tree and scoped instruction review recorded. No pre-existing target edits. [Audit](concerts-reuse.md) |
| IWT-003 | Build baseline | PASS | Baseline lockfile build passed. Four original type errors reproduced. Baseline had no test or lint script. [Results](concert-test-results.md) |
| IWT-004 | Safe archive inspection | PASS | 607 archive entries checked before extraction. No donor runtime, credentials, dependencies or dump included. [Audit](concerts-reuse.md) |
| IWT-005 | Record dependency and route graph | PASS | Route matrix identifies HTML producers, client entries, auth boundaries, redirects and real 404 behavior. [Ops](concerts-operations.md) |
| IWT-006 | Compare actual SQL with migrations | PASS | Compared public tables, functions and grants. Scoped migration installs over baseline SQL and retains old behavior. [Audit](concerts-reuse.md) · [SQL](../supabase/migrations/2026-12-08_concerts.sql) |
| IWT-007 | Preserve anonymous light ownership | PASS | Device-preview light edited and removed after OTP. Second browser created a light after signing out. SQL separately exercised token checks. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-008 | Identify isolated deploy surface | PASS | Dedicated entry and error boundary. Flag-off guide, map and Christmas bundles were exercised. [Artifacts](../tests/concerts/artifacts.py) · [Routes](../tests/concerts/routes.mjs) |
| IWT-009 | Explicit local environment | PASS | Compose supplies loopback GoTrue, PostgreSQL, PostgREST and Mailpit. Remote target rejection tested. [Ops](concerts-operations.md) · [DB](../tests/concerts/database.ts) |
| IWT-010 | Traceability manifest | PASS | This manifest covers all 150 original headings. The evidence key resolves to code and executable checks. [Results](concert-test-results.md) |

## Donor reuse

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-011 | Auth return-path reuse | PASS | Exact hub/show paths allowed. Protocol-relative, encoded traversal and foreign destinations rejected. [Unit](../tests/concerts/domain.test.ts) · [Auth](../src/concerts/main.tsx) |
| IWT-012 | Event browser reuse | PASS | Filter and event card ideas reimplemented. Exact date, venue and production displayed on local fixtures. [Audit](concerts-reuse.md) · [Views](../src/concerts/Views.tsx) |
| IWT-013 | Personal history reuse | PASS | Group and aggregate by authenticated owner. Finished plans require explicit conversion. [Audit](concerts-reuse.md) · [DB](../tests/concerts/database.ts) |
| IWT-014 | Watchlist reuse | PASS | Future save survived reload and was visible in the same account's second session after conversion. [Audit](concerts-reuse.md) · [Browser](../tests/concerts/browser.py) |
| IWT-015 | Attendance reuse | PASS | Saved the 2001 Test Hall performance in the normal diary with no hosted-event check-in. [Audit](concerts-reuse.md) · [Browser](../tests/concerts/browser.py) |
| IWT-016 | Favorites and ranking reuse | PASS | One actor-keyed favorite row with an attended-state FK. No social ranking. [Audit](concerts-reuse.md) · [DB](../tests/concerts/database.ts) |
| IWT-017 | Authorization patterns | PASS | No viewer argument on owner RPC. Direct other-actor parameter and foreign credentials refused. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Routes](../tests/concerts/routes.mjs) |
| IWT-018 | Reuse security tests, not game semantics | PASS | Concurrent saves, stale undo, moderation revision and absent favorite tested against target relations. [Audit](concerts-reuse.md) · [DB](../tests/concerts/database.ts) |
| IWT-019 | Runtime independence | PASS | Builds and tests run entirely inside this repository with its own lockfile and target-defined services. [Audit](concerts-reuse.md) · [Results](concert-test-results.md) |
| IWT-020 | Reuse ledger | PASS | Per-path decisions cite donor symbols, omitted dependencies and validating tests. Spotbee is conceptual. [Audit](concerts-reuse.md) |

## Navigation and experience

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-021 | Canonical Concerts entry | PASS | Map's real Concerts link reached the hub. Both alias routes retained permanent redirect configuration. [Browser](../tests/concerts/browser.py) · [Routes](../tests/concerts/routes.mjs) |
| IWT-022 | Preserve schedule and anchors | PASS | Baseline guide anchor set preserved. Chromium scrolled the London anchor into view. [Artifacts](../tests/concerts/artifacts.py) · [Edge](../tests/concerts/browser-edges.py) |
| IWT-023 | Stable public detail URL | PASS | Public show IDs persist over reschedule. Actual handler returned 200, 404 hidden and 404 missing. [Routes](../tests/concerts/routes.mjs) · [DB](../tests/concerts/database.ts) |
| IWT-024 | Tab navigation | PASS | Direct tab navigation, back, forward and reload retain permitted query state. [Edge](../tests/concerts/browser-edges.py) · [Views](../src/concerts/Views.tsx) |
| IWT-025 | Exact approved copy | PASS | Rendered self-reported save and going confirmations with the entered name. Unit tests cover entered @. [Browser](../tests/concerts/browser.py) · [Views](../src/concerts/Views.tsx) |
| IWT-026 | Responsive information hierarchy | PASS | 320, 375, 390 and 1280 CSS pixel captures with document overflow assertions. [Shots](concert-screenshots) · [Browser](../tests/concerts/browser.py) |
| IWT-027 | Keyboard and assistive use | PASS | Keyboard activated browse, save, opt-in and favorite. Checked focus ring, reduced-motion CSS and tab text contrast. [Browser](../tests/concerts/browser.py) · [Edge](../tests/concerts/browser-edges.py) |
| IWT-028 | Loading and error states | PASS | Forced offline search showed Retry, retained the query and recovered. Duplicate writes disabled in flight. [Edge](../tests/concerts/browser-edges.py) · [API](../src/concerts/api.ts) |
| IWT-029 | Independent fan-project identity | PASS | Footer identifies the independent project. Public lists label self-reported plans and attendance. PNG includes attribution. [Views](../src/concerts/Views.tsx) · [Share](../src/concerts/Share.tsx) |
| IWT-030 | Feature availability states | PASS | Disabled build retained the original schedule. Direct authenticated write rejected with gate closed. [Artifacts](../tests/concerts/artifacts.py) · [DB](../tests/concerts/database.ts) |

## Performance identity

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-031 | Stable performance identity | PASS | Committed mapping and source composite key stabilize identity. Import replay, move and replacement tested. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-032 | One date is one performance only when established | PASS | Chromium saved adjacent nights plus matinee and evening, generated separate PNG previews and copied the exact distinct show URLs. [Browser](../tests/concerts/browser.py) [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) · [Share](../src/concerts/Share.tsx) |
| IWT-033 | Local calendar date | PASS | DATE is transported as ISO calendar text. UTC−8, UTC+2 and UTC+14 plus invalid leap day tested. [Unit](../tests/concerts/domain.test.ts) · [SQL](../supabase/migrations/2026-12-08_concerts.sql) |
| IWT-034 | Time and timezone uncertainty | PASS | DST fold or gap requires review. Optional time omitted, unknown timezone blocks new plans. [Unit](../tests/concerts/domain.test.ts) · [Catalog](../scripts/concerts-import.ts) |
| IWT-035 | Artist and tour representation | PASS | Reviewed artist bound to source. Tour is optional and outside both identity keys. [Catalog](../scripts/concerts-import.ts) · [Views](../src/concerts/Views.tsx) |
| IWT-036 | Venue and aliases | PASS | Folded aliases find München/Munich without merging two rows at the same venue. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-037 | Verification and publication are distinct | PASS | Only published, verified shows enter public projections. Fixture importer and production detail/index guards tested. [Catalog](../scripts/concerts-import.ts) · [Routes](../tests/concerts/routes.mjs) · [Artifacts](../tests/concerts/artifacts.py) |
| IWT-038 | Source namespace mapping | PASS | Provider plus external ID anchors identity. Imported conflicting IDs and ambiguous dates roll back for review. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-039 | Event status | PASS | Database returns eligible action. Browser transition requires a verified completion and a separate save. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [Browser](../tests/concerts/browser.py) |
| IWT-040 | Reschedule and correction audit | PASS | Reschedule kept the internal identity and previous date. Replacement established a separate public ID and link. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |

## Catalog and provider rights

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-041 | Setlist.fm rights gate | PASS | No written grant supplied. Persistence and live adapter fail closed without permission. Zero setlist.fm records retained. [Catalog](../scripts/concerts-import.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-042 | Provider abstraction | PASS | Injected transport tested pagination, missing fields, stable ID and provider date conversion. [Catalog](../scripts/concerts-import.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-043 | Provider rate and error handling | PASS | Bounded retries, Retry-After, denied credentials, timeout and resume page exercised with transport doubles. [Catalog](../scripts/concerts-import.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-044 | Existing upcoming extraction | PASS | 52 performance dates at 10 stops match the guide. Reviewed date counts and country/year dry-run totals recorded. [Catalog](../scripts/concerts-import.ts) · [Results](concert-test-results.md) |
| IWT-045 | Verify schedule changes | PASS | 2026-12-08 review of the official listing matched 52 city/date pairs. Public source/date stored for every published row. [Catalog](../scripts/concerts-import.ts) · [Ops](concerts-operations.md) |
| IWT-046 | Independently verified history | PASS | Reviewed history contains one sourced 2017 opening night. No broader historical coverage asserted. [Catalog](../scripts/concerts-import.ts) · [Ops](concerts-operations.md) |
| IWT-047 | Dry-run and diff | PASS | Dry-run left no row. Replay returned unchanged. Mixed rejected/conflicting batch rolled back. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-048 | Input schema and limits | PASS | Schema, size, date, identity, source URL and ambiguous-time validations. Row-indexed importer diagnostics. [Catalog](../scripts/concerts-import.ts) · [Unit](../tests/concerts/domain.test.ts) · [DB](../tests/concerts/database.ts) |
| IWT-049 | Synthetic fixture firewall | PASS | Production validator rejects fixture input. Release asset and sitemap scans exclude fixture identities. [Catalog](../scripts/concerts-import.ts) · [Unit](../tests/concerts/domain.test.ts) · [Artifacts](../tests/concerts/artifacts.py) |
| IWT-050 | Coverage and operator handoff | PASS | Separate counts for official schedule, independently reviewed history, licensed history and local synthetic events. [Ops](concerts-operations.md) · [Results](concert-test-results.md) |

## Authentication and privacy

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-051 | Separate account from map identity | PASS | Map network graph had zero concert auth requests. Isolated session key supported reload and second browser. [Auth](../src/concerts/main.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-052 | Passwordless sign-in | PASS | Real local email OTP, invalid code, aged code, cooldown, cancellation and new code exercised. [Auth](../src/concerts/main.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-053 | Pending action model | PASS | Exact pending action carries a nonce, actor and ten-minute expiry. One persisted save after authentication. [Auth](../src/concerts/main.tsx) · [Unit](../tests/concerts/domain.test.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-054 | Callback hardening | PASS | OTP completes on the same form. No callback route. SDK URL detection disabled, return destination fixed locally. [Auth](../src/concerts/main.tsx) · [Unit](../tests/concerts/domain.test.ts) · [Routes](../tests/concerts/routes.mjs) |
| IWT-055 | Display name onboarding | PASS | Silvia, @silvia, duplicate Silvia and Éloïse 🩵 are distinct authenticated actors with text preserved. [Auth](../src/concerts/main.tsx) · [Unit](../tests/concerts/domain.test.ts) · [DB](../tests/concerts/database.ts) |
| IWT-056 | Profile updates and moderation | PASS | Rename throttled and approved name reset to pending after edit. Public count suppressed until new approval. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-057 | Session transitions | PASS | After sign-out, the same Chromium context signed into a second account and showed zero attended shows. A forced expired-token write displayed an error and no success. [Auth](../src/concerts/main.tsx) · [API](../src/concerts/api.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-058 | Cross-device persistence | PASS | Second clean Chromium context completed real OTP and saw exactly two attended shows. [Browser](../tests/concerts/browser.py) |
| IWT-059 | Account deletion and rights | PASS | Deleting the test auth user cascaded through personal rows. Other actor's authorized total remained constant. [Ops](concerts-operations.md) · [DB](../tests/concerts/database.ts) |
| IWT-060 | Auth configuration handoff | PASS | Test-only configuration generated at runtime. Production OTP templates, sender and allowlist need owner validation. [Auth](../src/concerts/main.tsx) · [Ops](concerts-operations.md) |

## Database integrity

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-061 | Additive migrations | BLOCKED | Fresh base and simulated supplied default privileges passed. Exact supplied dump restore was excluded by pack instructions. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Audit](concerts-reuse.md) |
| IWT-062 | Relational key design | PASS | Duplicate attendance rejected directly. Favorite referring to a missing attended relationship rejected by FK. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-063 | State constraints | PASS | Direct DB rejected invalid intent, null visibility and oversized memory. Invalid composite favorite FK rejected. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-064 | One favorite invariant | PASS | State-aware composite FK and one favorite per actor verified under direct inserts, removal and competing sets. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-065 | Deny-by-default access | PASS | Introspection of every private table and direct role tests denied raw privileges. No legacy global grant changes. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-066 | SECURITY DEFINER safety | PASS | Definer functions set empty search path and qualify objects. Anonymous private read and unrelated review denied. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-067 | Least-privilege transport | PASS | PostgREST rejected absent/invalid/foreign credentials and forged body actor. Review requires database authority. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Routes](../tests/concerts/routes.mjs) |
| IWT-068 | Serialize conflicting per-user operations | PASS | Concurrent requests serialized on actor-specific rows, hot-show saves retained independent accounts. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-069 | Minimal public projections | PASS | Public names projection contains entry handle and approved name only. Public total matches eligible visible rows. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-070 | Database test matrix | PASS | Disposable database, role matrix and raw denials ran successfully. See benchmark log for named groups. [DB](../tests/concerts/database.ts) · [Results](concert-test-results.md) |

## API and transport

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-071 | Typed domain contracts | PASS | Typed domain and RPC wrappers validate returned shapes. Target TypeScript check passed. [API](../src/concerts/api.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-072 | Bounded catalog search | PASS | Parameterized full-text, aliases and year filters. Excess page size and mismatched cursors rejected. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Edge](../tests/concerts/browser-edges.py) |
| IWT-073 | Deterministic paging | PASS | Keyset page with date, time and public ID covered both same-date rows once. Filters bind each cursor. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-074 | Exact show fetch | PASS | Public detail lookup uses only valid public ID. Hidden and unknown records share HTTP 404 behavior. [Routes](../tests/concerts/routes.mjs) · [DB](../tests/concerts/database.ts) |
| IWT-075 | Public names read | PASS | One SQL query supplies eligible public count and page. Two private entries did not increase count. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-076 | Public memory read | PASS | Pending, hidden, rejected, edited, removed and deleted memory rows excluded from public reads. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-077 | Private diary read | PASS | Paged owner aggregation handles hundreds of entries and retains safe management of unavailable rows. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-078 | Mutation envelope | PASS | Parallel save returned a single changed result. User-facing code maps business errors, conflicts and retries. [API](../src/concerts/api.ts) · [DB](../tests/concerts/database.ts) |
| IWT-079 | Server transport controls | PASS | Typed SQL arguments, bounded body/lengths and explicit mutation list. HTTP harness checks bad credentials and extra actor. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [Routes](../tests/concerts/routes.mjs) |
| IWT-080 | Stale response and cache safety | PASS | Request identity, abort signals and no-store prevent old data reuse. Network failure/retry checked in Chromium. [API](../src/concerts/api.ts) · [Edge](../tests/concerts/browser-edges.py) · [Auth](../src/concerts/main.tsx) |

## Historical attendance

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-081 | Save eligible historical show | PASS | Saved an exact 2001 performance, reloaded confirmation. Ineligible shows reject new state. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-082 | Owner success area | PASS | Persisted success rendered only after server result. Saving and error states announced; Retry reloads current state. [Views](../src/concerts/Views.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-083 | Idempotent saves | PASS | 2/10 repeated saves produced one committed row and changed flag. Save replay preserved prior consent and favorite. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-084 | Explicit public consent | PASS | Signed-out visitor observed zero public names after a private save. Owner saw their confirmation. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-085 | Public attendance list | PASS | Two private and one eligible public attendee returned count one. Entry handles are separate from profile identity. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-086 | Revocation | PASS | After revocation, fresh anonymous request showed count zero. Owner kept attendance. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-087 | Remove attendance | PASS | Second remove unchanged. Favorite cascaded and memory became a private draft. Unrelated records unaffected. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-088 | Concurrent actions | PASS | Concurrent opt-out/replay and competing remove/favorite finished with valid committed state. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-089 | Moderated names | PASS | Hiding/renaming an opted-in name suppressed public projection while retaining private attendance. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-090 | Regression from auth into map | PASS | Original token ownership, independent new light, report deduplication, Christmas moderation and milestones exercised separately. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |

## Upcoming plans

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-091 | Upcoming list like Spotbee | PASS | Upcoming search exposed adjacent dates as individual performances with source and action. Sale dates excluded. [Views](../src/concerts/Views.tsx) · [Browser](../tests/concerts/browser.py) · [Catalog](../scripts/concerts-import.ts) |
| IWT-092 | Going eligibility | PASS | Only verified eligible future schedule can be saved going. Unknown zone, canceled and postponed fixtures rejected. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-093 | Going confirmation | PASS | Going persisted through reload with owner confirmation. Attended total computed from eligible attended rows only. [Views](../src/concerts/Views.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-094 | Future plan privacy | PASS | Going visibility starts private and can be changed independently. No future booking or ticket claim. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [Browser](../tests/concerts/browser.py) |
| IWT-095 | Undo and re-add plan | PASS | Expected intent on removal prevents a stale going undo from deleting an attended row. Re-add starts private. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-096 | Completed status transition | PASS | Confirmed completion left old going record in owner history. User had to choose I was there. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-097 | Confirm actual attendance | PASS | Concurrent conversion produced one change. Public consent reset and attended total increased once. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-098 | Canceled and postponed plans | PASS | Canceled/postponed status disables new plan. Unavailable saved records retain owner management and removal. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-099 | Reschedule identity | PASS | Stable existing record after verified move, original source retained. Replacement requires independent save. [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-100 | Timezone-aware grouping | PASS | Fixed-clock eligibility, year boundary and DST exercised. Completion always requires catalog confirmation. [Unit](../tests/concerts/domain.test.ts) · [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |

## My Shows and favorite

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-101 | Owner-only personal view | PASS | Signed-out CTA and separate account histories. Other actor cannot request a viewer by ID. [Auth](../src/concerts/main.tsx) · [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-102 | Attended total and sort | PASS | Server aggregates whole authorized set before pagination. Same-date performances distinct by public ID. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-103 | Upcoming and unresolved plans | PASS | Groups separate active plans, eligible attendance and unresolved records. Hidden record safely managed in My Shows. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-104 | Empty and recovery state | PASS | Auth restoration, loading, error, empty diary and empty selected group have separate render branches. [Views](../src/concerts/Views.tsx) · [Edge](../tests/concerts/browser-edges.py) |
| IWT-105 | Favorite picker | PASS | Only eligible attended items offer favorite action. My Shows contains favorite link to exact performance. [Views](../src/concerts/Views.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-106 | Favorite atomic change | PASS | Parallel favorite updates converge through actor lock and single-key row. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-107 | Favorite removal | PASS | Clear-only favorite path and attendance cascade. UI refetches authoritative favorite after mutation. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-108 | Correct stale favorite | PASS | Catalog correction clears stale favorite, retains private self-report and records audit reason. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-109 | Future ranking extensibility | PASS | Rank extension can preserve current attended FK and migrate single favorite to first rank. No leaderboard added. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [Ops](concerts-operations.md) |
| IWT-110 | Diary scale and privacy | PASS | 300 additional owner rows exercised with bounded page bytes. Static HTML and sitemap exclude private data. [DB](../tests/concerts/database.ts) · [Artifacts](../tests/concerts/artifacts.py) |

## Memories and moderation

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-111 | Optional memory composer | PASS | Saving requires no memory. Explicit submit includes public-display explanation and 500-character limit. [Views](../src/concerts/Views.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-112 | Pending by default | PASS | Pending memory visible only to owner until exact operator approval and name eligibility. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-113 | Safe rendering and validation | PASS | Chromium displayed angle-bracket markup in a memory as literal text with no matching DOM element. SQL rejected an oversized body. [Edge](../tests/concerts/browser-edges.py) [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [Views](../src/concerts/Views.tsx) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-114 | Editing resets approval | PASS | Revision-sensitive approval racing with edit never approved changed text. Identical replay unchanged. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-115 | Delete and manage after removal | PASS | Removal retained private draft, re-add kept it private, delete cleared owner and public view. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-116 | Moderation tools | PASS | Approved, rejected and hid exact revisions. Operator-only review requires reason and writes timed audit. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) · [Ops](concerts-operations.md) |
| IWT-117 | Reporting | PASS | Repeated identical report had one effect. Rate budget and operator privilege separate from reporter role. [SQL](../supabase/migrations/2026-12-08_concerts.sql) · [DB](../tests/concerts/database.ts) |
| IWT-118 | Missing show suggestion | PASS | Both actual suggestion forms reached local mail catcher through existing contact handler. No catalog mutation. [Edge](../tests/concerts/browser-edges.py) · [Ops](concerts-operations.md) |
| IWT-119 | Correction workflow | PASS | Correction included exact public ID. Reviewed changes reconciled with source identity using the importer. [Edge](../tests/concerts/browser-edges.py) · [Catalog](../scripts/concerts-import.ts) · [DB](../tests/concerts/database.ts) |
| IWT-120 | Existing moderation regression | PASS | Original token and holiday report/moderation behavior exercised. Contact handler exercised with local substitutes. [DB](../tests/concerts/database.ts) · [Edge](../tests/concerts/browser-edges.py) · [Routes](../tests/concerts/routes.mjs) |

## Sharing, SEO and analytics

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-121 | Owner-controlled share preview | PASS | User opens preview and downloads its generated blob, then closes it. Visibility remains independent. [Share](../src/concerts/Share.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-122 | Browser-side personal PNG | PASS | Canvas uses adaptive text size and Unicode wrapping. Actual personal PNG downloaded on mobile viewport. [Share](../src/concerts/Share.tsx) · [Unit](../tests/concerts/domain.test.ts) · [Browser](../tests/concerts/browser.py) |
| IWT-123 | Share capability fallback | PASS | A simulated native share received a PNG file and clean public URL. Cancel kept the preview intact. Clipboard and real PNG download also passed. [Share](../src/concerts/Share.tsx) · [Browser](../tests/concerts/browser.py) |
| IWT-124 | Generic show OG metadata | PASS | Escaped generic artist/show metadata, canonical and existing image; no per-fan server rendering. [Routes](../tests/concerts/routes.mjs) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-125 | Preserve SEO redirects and index policy | PASS | Redirects, robots, detail status and preview results documented. In-page OTP has no callback. [Routes](../tests/concerts/routes.mjs) · [Edge](../tests/concerts/browser-edges.py) · [Results](concert-test-results.md) |
| IWT-126 | Structured data and sitemap | PASS | 53 reviewed detail URLs when indexing enabled, none with feature off. Structured data escaped for HTML. [Artifacts](../tests/concerts/artifacts.py) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-127 | Privacy-safe Umami events | PASS | Local Umami receiver captures application calls. Before-send strips all concert data and rejects other names. [Analytics](../src/lib/analytics.ts) · [Browser](../tests/concerts/browser.py) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-128 | Analytics URL sanitation | PASS | Sanitizer strips callback data, concert detail IDs and referrers. Existing light ID grouping covered. [Analytics](../src/lib/analytics.ts) · [Unit](../tests/concerts/domain.test.ts) |
| IWT-129 | Analytics transition semantics | PASS | UI emits mutation events only when committed result changed. Replays produce changed=false in actual DB. [Analytics](../src/lib/analytics.ts) · [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-130 | Privacy notice and independence | PASS | In-page privacy notice explains providers, storage, sharing, moderation and separate anonymous light ownership. [Views](../src/concerts/Views.tsx) · [Ops](concerts-operations.md) |

## Performance and operations

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-131 | Map bundle isolation | PASS | Cold map/light/milestone/Christmas loaded zero concert-specific requests. Bundle delta recorded separately. [Artifacts](../tests/concerts/artifacts.py) · [Browser](../tests/concerts/browser.py) |
| IWT-132 | Catalog query efficiency | PASS | Calendar and search indexes, folded tokens and bounded results. Local measurements include actual query plans. [DB](../tests/concerts/database.ts) · [Results](concert-test-results.md) |
| IWT-133 | Personal/public query efficiency | PASS | Page bytes, timings and request budget documented. Public pages use one query for count and page. [DB](../tests/concerts/database.ts) · [API](../src/concerts/api.ts) · [Results](concert-test-results.md) |
| IWT-134 | Cache policy by data class | PASS | Checked no-store on public names and generic show HTML. Revocation observed from a fresh visitor request. [Routes](../tests/concerts/routes.mjs) · [Edge](../tests/concerts/browser-edges.py) · [Browser](../tests/concerts/browser.py) |
| IWT-135 | OG CPU regression | PASS | Repeated OG requests with extraneous parameters normalized to same existing stable redirect. [Routes](../tests/concerts/routes.mjs) · [Share](../src/concerts/Share.tsx) |
| IWT-136 | Request pressure and retry policy | PASS | Fast typing generated at most two search requests. Failure, bounded retry and recovery retained input. [Edge](../tests/concerts/browser-edges.py) · [API](../src/concerts/api.ts) |
| IWT-137 | Local load experiment | PASS | 5k/20k catalog, 50k seeded attendance and independent/same-account write scenarios. Actual p50/p95 and plans saved. [DB](../tests/concerts/database.ts) · [Results](concert-test-results.md) |
| IWT-138 | Migration and rollout gate | PASS | Off build retains guide. SQL gate rejects direct writes and deployment order is documented. [Artifacts](../tests/concerts/artifacts.py) · [DB](../tests/concerts/database.ts) · [Ops](concerts-operations.md) |
| IWT-139 | Reversible rollback | PASS | Local pause preserved existing history. Re-enable is a data-preserving configuration change. [DB](../tests/concerts/database.ts) · [Ops](concerts-operations.md) |
| IWT-140 | Operational observability and cost | PASS | Measured bytes and request counts, optional status/duration buckets and staged capacity assumptions. [Results](concert-test-results.md) · [Routes](../tests/concerts/routes.mjs) · [Ops](concerts-operations.md) |

## Verification and delivery

| ID | Requirement | Status | Local evidence |
|---|---|---|---|
| IWT-141 | Unit tests | PASS | 12 offline unit tests passed using the repository test command. [Unit](../tests/concerts/domain.test.ts) · [Results](concert-test-results.md) |
| IWT-142 | Database integration tests | PASS | Real PostgreSQL role contexts, blocked raw writes and post-transaction invariants checked. [DB](../tests/concerts/database.ts) · [Results](concert-test-results.md) |
| IWT-143 | Concurrency integration tests | PASS | Distinct DB connections for competing saves, visibility, favorite, removal and moderation. [DB](../tests/concerts/database.ts) · [Results](concert-test-results.md) |
| IWT-144 | Local full user journey | PASS | Actual map-to-diary OTP journey, private/public states, memory, favorite, PNG, cross-device return and map editing. [Browser](../tests/concerts/browser.py) · [Shots](concert-screenshots) |
| IWT-145 | Upcoming full journey | PASS | Actual upcoming save, reload, opt-in, completion, explicit conversion and private reset. SQL covers negative states. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) |
| IWT-146 | Regression suite | PASS | Local regression matrix documents real database behavior, browser device-preview flow and transport doubles. [Browser](../tests/concerts/browser.py) · [DB](../tests/concerts/database.ts) · [Edge](../tests/concerts/browser-edges.py) · [Routes](../tests/concerts/routes.mjs) |
| IWT-147 | Build and artifact checks | PASS | Typecheck, unit, production builds and preview exercised. Generated assets and dependencies excluded from Git. [Results](concert-test-results.md) · [Artifacts](../tests/concerts/artifacts.py) |
| IWT-148 | Visual acceptance evidence | PASS | Twelve captures of the actual local synthetic flow, including four hub widths and paired memory states. [Shots](concert-screenshots) · [Browser](../tests/concerts/browser.py) |
| IWT-149 | Operator documentation | PASS | Runbook covers local configuration, rights, importer, auth, moderation, retention, privacy, flags, rollback and budget. [Ops](concerts-operations.md) · [Audit](concerts-reuse.md) |
| IWT-150 | Final handoff and release decision | PASS | Local handoff, Git baseline and feature history, scoped migration, patch, coverage and external release gates documented. [Results](concert-test-results.md) · [Ops](concerts-operations.md) |


## Release decision

Proceed with local owner review. Wider rollout requires fresh data and permission checks, a verified backup and a staging rehearsal of the target grants, OTP delivery and domain configuration. The supplied SQL dumps stayed read-only. Source files and compiled artifacts contain no local session material. The patch can be applied to the baseline commit, and the Git bundle contains both local branches.
