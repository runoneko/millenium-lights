# Millennium Lights Experimental: roadmap 11–18

This is a source-only candidate for an isolated Experimental preview, not a production-ready release. The prior compilation fixes are included. No database or live deployment was changed. Do not turn on the feature flags in production merely because the build succeeds.

## Implementation

- 11–13: retain corrected navigation, venue page and digital ticket detail.
- 14: Map / Shows / My Shows. Past and upcoming use the existing independent catalogue URLs and RPC modes. Both retain their own filters and cursors. The country selector uses the existing `p_country` parameter; the text query searches city, venue and tour. No new tour-specific endpoint or separate tour dropdown.
- 15: the redesigned My Shows is wired into the main workspace and its stylesheet is imported. It includes a personal header, attended count, favorite, year headings, upcoming and unresolved groups, per-group page restoration, collapsed record management and account/privacy controls. An existing private draft can be edited without publishing it. Creating a brand-new private draft directly on an attended show would require a separately reviewed database change: the current `draft` RPC only updates existing drafts.
- 16: public profile contains only the server's public projection, with ticket cards, favorite, public totals, linked lightstick cards, sharing and profile-aware return links. Restores profile pagination. A light's owner can open the account panel from the map. No private identity or light edit keys are included in profile links.
- 17: login sending and verification, anonymous account creation, email linking, callback exchange and sign-out use a shared app-level browser lock; a per-tab identifier guards active PKCE flow state. Unexpected callbacks cannot overwrite a different active request. Callback parameters are validated and stripped before analytics. An expired request can be reset from its original tab; another tab must wait for expiry if the original tab is closed. Browsers without Web Locks only have in-tab serialization, not guaranteed cross-tab exclusion. Existing guest/session ownership checks are retained. The verified email and the UUID must remain attached to the original account when linking. No automatic account merging.
- 18: lazy-load Atlas only on the map route; keep existing dynamic MapLibre import. Request 50 catalog rows per Atlas/venue page (previously 25) and detect a repeated cursor. Venue requests use the server's existing country parameter. No changes to the main map or OG service. `npm test` now executes all unit and mocked component/client suites. Frontend-only typecheck available separately.

## Verification in this environment

- Production build with diary and identity flags off: passed.
- Production build with `VITE_CONCERTS_DIARY=on VITE_FAN_IDENTITY=on`: passed, including prerender.
- 46 automated tests passed (12 domain + 34 mocked client/component tests).
- Frontend-only TypeScript check passed using the available local Node type definitions. Full check is blocked by missing `pg` / `@types/pg`; these are already declared in the manifest and lockfile. A clean `npm ci` was not verified here because dependency installation is unavailable.
- Chromium policy blocks local page navigation (`ERR_BLOCKED_BY_ADMINISTRATOR`). The new `tests/concerts/beta-browser-mock.py` suite is included for a local run with Playwright and Chromium; it has not completed here. Older browser suites had their changed navigation selectors updated, but were not rerun.
- No real Supabase Auth, SMTP, PostgreSQL integration, real-device or visual check was completed. No load test of the public catalogue was run. Existing large MapLibre and Mapbox chunk warnings remain; do not treat these as errors.

## Verify in Experimental before beta

1. Install on the normal development machine with `npm ci`. Run `npm test`, `npm run typecheck`, and `npm run build`. For the enabled build: `VITE_CONCERTS_DIARY=on VITE_FAN_IDENTITY=on npm run build`.
2. Optional synthetic browser checks: `python3 -m pip install playwright` then install Chromium or configure the executable on your system and run `python3 tests/concerts/beta-browser-mock.py`. This script uses local ports 5187 and 5587, synthetic fixtures, no real credentials. It intentionally blocks nonlocal browser requests.
3. Follow `FAN-IDENTITY-DEPLOYMENT.md` using an isolated Supabase database and auth provider. Use the existing migrations in order, not a full SQL dump. Check anonymous sign-in, Turnstile, redirect allowlists, email templates, OTP, linking the original UUID, duplicate emails, two tabs and two devices, and stale/expired/failed callbacks. Verify privacy changes from a fresh signed-out browser and after unlinking/removing a test light. Run `npm run test:concert-db` using only the disposable local database described in `concerts-operations.md`.
4. Check 320/390/768/1440 px, keyboard focus, map loading, dark/light modes, all previous navigation destinations, profile pagination, private drafts, and existing Millennium Lights / Christmas / OG / sharing flows.
5. Resolve anonymous account deletion before public launch: current contact-based verification is not sufficient for email-less users. Do not delete Auth users based on their display name or light ID. Add a verified guest deletion workflow in a separate reviewed migration or operator procedure. No new destructive SQL is included.
6. Leave feature flags and database writes off in production until real authentication, browser, deletion and load tests are done. Vercel Preview does not isolate a shared Supabase database.
