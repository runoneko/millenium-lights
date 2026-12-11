# Fan identity: experimental integration on polish 09

**Status: implementation for review, not production-ready or deployed.** This patch assumes the original Codex migration and all polish patches through 09 have already been applied to the checkout. The existing concert database, light creation/edit/removal, map, schedules and original attendance RPCs are not replaced. Do not copy the full `supabase/supabase.sql` or rerun the original concert migration in production.

## Design

- A guest explicitly starts a diary and receives a persistent Supabase anonymous auth session (existing `ml_concert_session`). Existing per-light keys in `ml_mine` continue to work unchanged. The anti-duplicate `ml_device` identifier is NOT used as a login credential, nor is it sent to Auth.
- A guest can choose a display name; the existing light's name can be suggested. Link email in My Shows via `updateUser` and verify on the same browser. The auth UUID must stay the same. A returning fan starts a magic-link sign-in on the target browser before creating a guest there. Existing OTP templates can be used as fallback if they contain a code.
- Linking an existing light is an explicit action in My Shows, authorized using its private editing key in a POST body and the current authenticated session. There is one account link per light. No key is saved in the new tables. A linked light is visible in the account across devices, but legacy edit/remove keys are NOT transferred across devices. Clearing browser data before linking a verified email makes the guest diary potentially unrecoverable.
- Profiles and attendance are private by default. A public profile requires opt-in and an approved display name. Only individually public, verified, completed attended shows appear; upcoming plans, private shows, favorite of a private show, all memories, email, auth IDs, device hashes and tokens are excluded. Linked published lightsticks appear in the public profile and receive a View fan profile link. The user can unlink or hide a profile without deleting the light. Profile lookups are lazy and run only when an individual light card is opened. Public IDs are random UUIDs independent of auth IDs.
- Existing-email conflicts are deliberately blocked, not automatically merged. No existing guest is silently overwritten by logging into a different account. Automatic merging of two independently populated diaries is NOT implemented. A safe, verified merge/recovery workflow and guest account deletion workflow require further review before public launch. The existing operator contact-based account deletion process is not sufficient by itself for guests without email; decide how the guest proves ownership, or implement an authenticated deletion RPC before public launch.

## Deployment order (test environment first)

1. Take a backup. Use a disposable/local database or isolated Supabase project first. The lights and concerts must use the SAME Supabase database for the light FK/proof. Do not enable the identity flag on the live site yet. Verify the current production schema against the supplied migration; in particular `public.lights(id,token_hash,status)` and `concert.profiles`, `concert.attendance`, `concert.settings` must exist. Check grants for `authenticated` (anonymous Auth sessions use that role too). The additive migration creates a FK referencing existing lights and an attendance index; it has a 3s lock timeout and transaction. If a lock times out, retry in a quiet period rather than removing the safety timeout.
2. Apply only `supabase/migrations/2026-12-09_fan_identity.sql`. It creates three tables in `concert` and five RPC functions in `public`. Both `concert.identity_settings.enabled` and the existing `concert.settings.writes` must be true before new links or opt-ins are allowed. Public readers are off by default. Keep the `concert` schema unexposed in Supabase API settings.
3. In Authentication, enable anonymous sign-ins and manual linking. Enable server-side CAPTCHA (Turnstile) for Auth and configure its secret. Ensure `VITE_TURNSTILE_SITE_KEY` matches the Auth CAPTCHA setup and allows your test and production hosts; the existing light CAPTCHA still uses its existing configuration. The production guest flow refuses to start without a CAPTCHA token. Review anonymous sign-in rate limits and abuse controls before enabling. An anonymous auth account may count against Supabase Auth usage; no new paid service is required by this patch, but usage is not necessarily free.
4. Check Email provider, verified email and SMTP delivery. Configure Site URL and narrowly scoped allowed Redirect URLs for the exact test host and, only later, the production host: `https://YOUR-HOST/i-was-there?tab=my-shows` and `https://YOUR-HOST/concerts-and-events/show/**` (use Supabase's supported glob rules, do not wildcard the entire host). Magic Link and Change Email templates should contain `{{ .ConfirmationURL }}`; optional `{{ .Token }}` supports the code fallback. Do not disable email verification. Keep secure email change settings as appropriate for the project. PKCE requires that the browser requesting the link also opens it; when moving to another device, request the link from that device. If opened in a different browser or an expired link is used, request a fresh link. No access or refresh token should be passed through application URLs.
5. Copy the patch's source files into the experimental checkout. Set `VITE_FAN_IDENTITY=on` (and keep `VITE_CONCERTS_DIARY=on`), then redeploy the preview. Keep Production `VITE_FAN_IDENTITY=off` until audit. The frontend flag must be set at build time.
6. Only in the isolated test database, once the migration has succeeded, execute:

```sql
select * from concert.identity_settings;
select * from concert.settings;
-- Test environment only:
update concert.settings set writes=true where singleton;
update concert.identity_settings set enabled=true where singleton;
select public.concert_identity_ready();
```

If running on shared production Supabase, enabling these settings affects ALL deployments connected to it. Do not treat a Vercel Preview deployment as database isolation. No production changes have been performed by this patch.

## Verify before beta

Run in the actual checkout with dependencies installed: `npm run typecheck`, `npm test`, `npm run build` with feature both on and off, `node --test tests/concerts/fan-identity-client.cjs`, and the existing local database integration suite `npm run test:concert-db` with its local-only `CONCERT_DATABASE_URL`. The integration suite creates/drops a disposable DB, not the live one. It now applies the additive migration and exercises private profile, proof and cross-account link rejection, public attendance selection, approval, hidden light, opt-out and deletion. The supplied client tests use a mocked Auth and fetch, not real Supabase.

Test on two real browsers/devices with a dedicated test email and light: start without email, save an eligible show, reload, link email, confirm the original auth UUID and attendance, sign in from browser B, verify same history, publish profile with approved name, individually opt-in a past show, link the test light, open its card, hide profile and verify the link and direct profile disappear, unlink, remove test light, check existing lightstick behavior, and ensure the future/private shows never appear. Also test a duplicate email, wrong key, blocked storage, expired callback, network interruption, and anonymous signup abuse. Confirm existing OTP accounts still work, and that no legacy table becomes accessible to authenticated users. Do not test these writes on real fans' records.

## Emergency stop / rollback

To hide public profiles and stop new links, use `update concert.identity_settings set enabled=false where singleton;`. To stop new diary writes, use the existing `update concert.settings set writes=false where singleton;`. These commands retain data. Visibility withdrawals and unlinking remain possible through the identity RPC even while writes are paused. Prefer leaving the frontend available to existing guests so they can link email and recover their account. If the frontend flag must be switched off, warn existing guests not to clear storage or sign out; keep the auth provider and data until recovery has been arranged. Do not drop tables, delete anonymous users, or turn off Auth in an attempt to roll back. Review cleanup/retention with users' recovery needs in mind.

## Verification performed in this workspace

74 TS/TSX files were transpiled with TypeScript syntax diagnostics: no syntax errors. Eight mocked client tests passed. No full typecheck, real application build, browser-to-Supabase authentication, SMTP, or PostgreSQL integration test was run here: project npm packages and a local PostgreSQL server are unavailable. The SQL migration and the new UI are experimental until those checks pass. No database or production deployment was touched.
