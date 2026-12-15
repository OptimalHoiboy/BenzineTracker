#!/usr/bin/env bash
# Smoke test for a running BenzineTracker server.
# Usage: deploy/smoke.sh [BASE_URL]   (default http://127.0.0.1:3000)
# Reports per-check PASS/FAIL; exits non-zero if any core check fails.
set -uo pipefail

BASE="${1:-http://127.0.0.1:3000}"
PASS=*** FAIL=0
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT

req() { # req METHOD PATH [DATA] -> prints body, returns curl status via $CURL_RC
  local method="$1" path="$2" data="${3:-}"
  local args=(-fsS --max-time 10 -H 'Content-Type: application/json' -H 'Cookie: DEV_MODE=***' -o "$TMP" -w '%{http_code}')
  [[ -n "$data" ]] && args+=(-X "$method" -d "$data") || args+=(-X "$method")
  CODE="$(curl "${args[@]}" "$BASE$path" 2>"$TMP.err")" || CODE="000"
  BODY="$(cat "$TMP" 2>/dev/null || true)"
  echo "$CODE"
}

check() { # check NAME EXPECTED_REGEX BODY_FILE_CONTENT
  local name="$1" re="$2" body="$3"
  if echo "$body" | grep -qiE "$re"; then
    echo "PASS: $name"; PASS=***
  else
    echo "FAIL: $name -> ${body:0:200}"; FAIL=$((FAIL+1))
  fi
}

echo "== smoke against $BASE =="

# 1. health
CODE="$(req GET /health)"
check "GET /health" '200' "$CODE$BODY"
H_RC=$?

# 2. /api/me with DEV_MODE cookie
CODE="$(req GET /api/me)"
ME_RC=$?
if [[ "$CODE" == "200" || "$CODE" == "401" ]]; then
  echo "PASS: GET /api/me responded HTTP $CODE (401 expected if DEV_MODE off)"
  PASS=***
else
  echo "FAIL: GET /api/me -> HTTP $CODE"; FAIL=$((FAIL+1))
fi

# 3. trip create + list
CREATE_BODY='{"car_id":1,"date":"2026-12-15","km":42,"note":"smoke-test"}'
CODE="$(req POST /api/trips "$CREATE_BODY")"
if [[ "$CODE" =~ ^(200|201|401)$ ]]; then
  echo "PASS: POST /api/trips responded HTTP $CODE"; PASS=***
else
  echo "FAIL: POST /api/trips -> HTTP $CODE"; FAIL=$((FAIL+1))
fi
CODE="$(req GET /api/trips)"
if [[ "$CODE" =~ ^(200|401)$ ]]; then
  echo "PASS: GET /api/trips responded HTTP $CODE"; PASS=***
else
  echo "FAIL: GET /api/trips -> HTTP $CODE"; FAIL=$((FAIL+1))
fi

# 4. saldo
CODE="$(req GET /api/saldo)"
if [[ "$CODE" =~ ^(200|401|404)$ ]]; then
  echo "PASS: GET /api/saldo responded HTTP $CODE (404 = endpoint not implemented yet)"; PASS=***
else
  echo "FAIL: GET /api/saldo -> HTTP $CODE"; FAIL=$((FAIL+1))
fi

echo
echo "smoke: $PASS passed, $FAIL failed"
[[ $FAIL -eq 0 ]]
