# Local test results

Tests ran on 2026-12-08 from the respective Millennium Lights repository roots. The original source was built with its own lockfile. The feature used Node 24.22.3, npm 11.19.1, Vite 6.4.6, PostgreSQL 17, GoTrue v2.177.0, PostgREST v12.2.12 and headless Chromium. The database, HTTP gateway, OTP inbox and website ran on loopback. Browser tests blocked third-party traffic.

## Commands and outcomes

| Working tree | Command | Exit | Observation |
|---|---|---:|---|
| Baseline | `npm ci`, `npm run build` | 0 | Existing Vite and prerender build succeeded |
| Baseline | `npm run typecheck` | 2 | Four existing diagnostics. Missing Node types in scripts/prerender.tsx and missing handling of the error sentinel in LightPanel.tsx |
| Baseline | lint and test | N/A | Neither script existed |
| Feature | `npm ci --cache /tmp/oneko-npm --no-audit --no-fund` | 0 | 153 packages installed, lockfile respected. npm printed an install-script policy notice |
| Feature | `npm run typecheck` | 0 | Original four diagnostics resolved |
| Feature | `npm test` | 0 | 12 passed, 0 failed, 0 skipped, including all 16 allowed analytics event names |
| Feature | `npm run build` | 0 | Flag off, guide and existing sitemap preserved |
| Feature | `VITE_CONCERTS_DIARY=on CONCERTS_INDEX=on npm run build` | 0 | Interactive entry, guide and reviewed detail sitemap generated. Vite flagged a large chunk in the existing map dependency graph |
| Feature | `node --env-file=.concert-test/client.env --import tsx tests/concerts/database.ts --bench` | 0 | 10 integration groups plus two load datasets, all measured scenarios recorded zero errors |
| Feature | `node --env-file=.concert-test/client.env tests/concerts/routes.mjs` | 0 | Real local PostgREST denial and public headers, production function handlers exercised in-process. Original points, OG, light and milestone handlers used synthetic backing responses |
| Feature | `python tests/concerts/browser-edges.py` | 0 | Aliases, 404, keyboard navigation, focus/contrast, reduced motion, literal markup in public text, retry, anchor scroll and two contact deliveries |
| Feature | `CONCERT_SCREENSHOTS=docs/concert-screenshots python tests/concerts/browser.py` | 0 | Real local OTP, persisted diary, consent, favorite, moderation, personal share, future transition, second login, separate account in the same context and original device-preview light workflow |
| Feature | `python tests/concerts/artifacts.py /tmp/oneko-base-dist /tmp/oneko-final-off dist` | 0 | Baseline/disabled/enabled browser asset graphs, 53 new reviewed sitemap URLs, fixture exclusion and guide anchor parity |
| Feature | `node --env-file=.concert-test/client.env node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort` | served | Seven HTTP status checks against the built local preview passed |
| Feature | lint | N/A | No lint script in package.json |

Archive the baseline and disabled builds into the two directories passed to artifacts.py before running the enabled build. Configure flag, data and local services as described in [Operations](concerts-operations.md). The route tests require the built enabled dist and its reviewed catalog. Browser tests run on the dev server with the local fixtures and test analytics receiver. The browser test simulates the original map geocoder, uses the site's device-preview map flow, and captures contact deliveries through the repository handler with a local Deno/Resend transport double. The database regression tests separately exercise original token authorization and Christmas moderation in PostgreSQL. There was no live map provider, real outbound email or production analytics traffic.

## Catalog reconciliation

The loopback dry-run reported 52 creates without writing. Applying the reviewed schedule created 52, replay reported 52 unchanged, and the historical manifest created one. The local fixture import created 11 separate records with one hidden. A transaction containing a conflicting performance and invalid leap date left the catalog unchanged. Rights and regional coverage are recorded in [Operations](concerts-operations.md).

## Measured database workload

Each size adds the indicated synthetic catalog population alongside the acceptance fixtures. The load seeds 10,000 synthetic profiles with five performance rows each and a 300-row owner diary. The hot name list has roughly one third visible. SQL timers include pool checkout, role/claim setup, query execution and commit. Body bytes are the largest serialized response measured. Samples are ten sequential calls per read worker. Each write scenario is one simultaneous batch. These timings describe this local run only.

| Catalog | Operation | Workers | Samples | p50 ms | p95 ms | Max JSON bytes | Committed / changed | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5000 | search | 1 | 10 | 3.89 | 5.33 | 9369 | — | 0 |
| 5000 | names | 1 | 10 | 13.62 | 23.59 | 1410 | — | 0 |
| 5000 | diary | 1 | 10 | 10.57 | 12.07 | 11315 | — | 0 |
| 5000 | search | 5 | 50 | 11.05 | 17.75 | 9369 | — | 0 |
| 5000 | names | 5 | 50 | 48.44 | 172.08 | 1410 | — | 0 |
| 5000 | diary | 5 | 50 | 36.54 | 69.62 | 11315 | — | 0 |
| 5000 | search | 15 | 150 | 46.59 | 133.46 | 9369 | — | 0 |
| 5000 | names | 15 | 150 | 111.02 | 730.72 | 1410 | — | 0 |
| 5000 | same-account | 2 | 2 | 18.8 | 18.8 | — | 1 / 1 | 0 |
| 5000 | same-account | 10 | 10 | 24.02 | 30.94 | — | 1 / 1 | 0 |
| 5000 | different-accounts | 5 | 5 | 7.31 | 10.58 | — | 5 / 5 | 0 |
| 5000 | different-accounts | 15 | 15 | 20.15 | 25.32 | — | 15 / 15 | 0 |
| 20000 | search | 1 | 10 | 4.1 | 5.24 | 9393 | — | 0 |
| 20000 | names | 1 | 10 | 15.04 | 21.88 | 1410 | — | 0 |
| 20000 | diary | 1 | 10 | 17.32 | 18.61 | 11315 | — | 0 |
| 20000 | search | 5 | 50 | 12.07 | 32.84 | 9393 | — | 0 |
| 20000 | names | 5 | 50 | 61.37 | 278.85 | 1410 | — | 0 |
| 20000 | diary | 5 | 50 | 39.83 | 104.46 | 11315 | — | 0 |
| 20000 | search | 15 | 150 | 53.87 | 92.61 | 9393 | — | 0 |
| 20000 | names | 15 | 150 | 166.51 | 670.54 | 1410 | — | 0 |
| 20000 | same-account | 2 | 2 | 5.55 | 5.55 | — | 1 / 1 | 0 |
| 20000 | same-account | 10 | 10 | 21.38 | 28.94 | — | 1 / 1 | 0 |
| 20000 | different-accounts | 5 | 5 | 10.42 | 10.95 | — | 5 / 5 | 0 |
| 20000 | different-accounts | 15 | 15 | 28.27 | 29.65 | — | 15 / 15 | 0 |

The persistent tables in the disposable benchmark database are dropped together with that test database. EXPLAIN ANALYZE BUFFERS includes the representative year-filtered search, public names join and indexed owner lookup. The hot public list performs an eligible count as well as a bounded page read. The recorded maximum concurrent latency makes it the first candidate for staging measurements. The full plans and assertion groups are in [PostgreSQL evidence](concert-evidence/postgres.txt).

The local HTTP workload also measured two initial browse RPC responses totaling 2,818 JSON bytes and three anonymous completed-show detail RPC responses totaling 602 bytes on the seeded data. A signed-in My Shows page uses one owner RPC, with 11,315 serialized bytes observed in the larger diary benchmark. The HTML lookup is separate.

## Cold browser asset measurements

Bytes cover local JavaScript assets requested on each cold page. Request totals include blocked external requests. Light and milestone figures measure the map shell. Their metadata handlers are exercised separately in routes.mjs.

| Build | Path | JS bytes | Gzip bytes | Requests |
| --- | --- | --- | --- | --- |
| baseline | / | 422806 | 138849 | 6 |
| baseline | /light/testlit1 | 422806 | 138849 | 6 |
| baseline | /milestone/100 | 422806 | 138849 | 7 |
| baseline | /christmas/2026 | 249972 | 80711 | 6 |
| baseline | /concerts-and-events | 0 | 0 | 2 |
| disabled | / | 424488 | 139466 | 6 |
| disabled | /light/testlit1 | 424488 | 139466 | 6 |
| disabled | /milestone/100 | 424488 | 139466 | 7 |
| disabled | /christmas/2026 | 251141 | 81162 | 6 |
| disabled | /concerts-and-events | 0 | 0 | 2 |
| enabled | / | 424442 | 139629 | 7 |
| enabled | /light/testlit1 | 424442 | 139629 | 7 |
| enabled | /milestone/100 | 424442 | 139629 | 8 |
| enabled | /christmas/2026 | 251095 | 81332 | 7 |
| enabled | /concerts-and-events | 490815 | 143460 | 6 |

The enabled map requested 780 more gzip bytes than baseline and one additional shared Turnstile chunk. No tested map, light, milestone or Christmas view initiated a concert RPC, auth call or concert entry import. The enabled concert entry loaded no map engine. See the [request graphs](concert-evidence/bundles.txt) and [preview status checks](concert-evidence/preview.txt).

## Scope of verification

Operator approval, approved-source imports, concurrency invariants, visibility revocation and account deletion were exercised on disposable data. Vendor deployment headers were checked against checked-in configuration and production handlers locally. Production SMTP, Vercel execution, operating costs and deployed role grants require owner staging checks. No supplied SQL dump was restored. The local suite used the target's baseline schema and reproduced the broad default privileges identified in the public reference. Original external map tiles, live payment/ticket sites and production email delivery were outside the local test.

The [12 browser screenshots](concert-screenshots/) contain synthetic accounts and a local-data banner. No private production records were used. The [acceptance manifest](concerts-verification.md) lists individual witnesses and limits.

## Repeating the artifact comparison

The following example uses new, empty temporary directories. Run it from the feature repository root. Start the local stack and seed the catalog before running the browser and route suites.

```sh
baseline_dir=$(mktemp -d)
disabled_dir=$(mktemp -d)
git archive main | tar -x -C "$baseline_dir"
(cd "$baseline_dir" && npm ci && npm run build)
VITE_CONCERTS_DIARY=off CONCERTS_INDEX=off npm run build
cp -a dist/. "$disabled_dir/"
VITE_CONCERTS_DIARY=on CONCERTS_INDEX=on npm run build
python tests/concerts/artifacts.py "$baseline_dir/dist" "$disabled_dir" dist
```

The actual final local runner output is preserved in [suite results](concert-evidence/suites.txt).
