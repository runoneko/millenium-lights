#!/usr/bin/env bash
# Regression tests for the IP/HMAC migration on a throw-away local database (never production).
# Usage: tests/security/run.sh   (needs a local PostgreSQL; set PSQL/CREATEDB/DROPDB to override)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="ml_ip_test_$$"; PSQL="${PSQL:-psql}"
${CREATEDB:-createdb} "$DB"; trap '${DROPDB:-dropdb} "$DB"' EXIT
q() { $PSQL -X -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
q -f tests/security/fixture.sql
# 1) without the Vault key the migration must apply nothing
if q -f supabase/migrations/2026-12-10_client_ip_hmac.sql 2>/dev/null; then echo "FAIL: migration ran without Vault key"; exit 1; fi
[ "$(q -At -c "select count(*) from pg_proc where proname = '_client_ip'")" = 0 ] || { echo "FAIL: partial migration"; exit 1; }
echo "ok  migration refuses to run without the Vault key"
# 2) with a key (test-only, random)
q -c "insert into vault.secrets values ('ml_ip_hmac_key', encode(extensions.gen_random_bytes(32), 'hex'))"
q -f supabase/migrations/2026-12-10_client_ip_hmac.sql
q -At -f tests/security/ip_hmac.test.sql 2>&1 >/dev/null | sed -n "s/.*\(NOTICE\|ERROR\):  //p"; echo "ALL IP/HMAC TESTS PASSED"
# 3) rollback restores the previous behaviour
q -f supabase/rollback/2026-12-10_client_ip_hmac_rollback.sql
[ "$(q -At -c "select count(*) from pg_proc where proname in ('_client_ip','_ip_hmac','_valid_ip')")" = 0 ] && echo "ok  rollback removes the new functions"
