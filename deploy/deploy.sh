#!/usr/bin/env bash
# BenzineTracker deploy script — idempotent, safe to re-run.
# Usage: deploy/deploy.sh [--no-restart]
set -euo pipefail

REPO_DIR="${REPO_DIR:-/home/soft/BenzineTracker}"
SERVER_DIR="$REPO_DIR/server"
ENV_FILE="$SERVER_DIR/.env"
BACKUP_DIR="/home/soft/backups"
SERVICE="benzine.service"
BRANCH="${BRANCH:-main}"

log() { printf '\n=== %s ===\n' "$*"; }

# 1. Update code
log "git pull ($BRANCH)"
git -C "$REPO_DIR" fetch origin "$BRANCH"
git -C "$REPO_DIR" checkout "$BRANCH"
git -C "$REPO_DIR" reset --hard "origin/$BRANCH"

# 2. Ensure .env exists (never overwrite an existing one)
if [[ ! -f "$ENV_FILE" ]]; then
  if [[ -f "$REPO_DIR/deploy/.env.example" ]]; then
    log "creating $ENV_FILE from template — EDIT IT WITH REAL SECRETS, chmod 600"
    cp "$REPO_DIR/deploy/.env.example" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
  else
    echo "WARNING: no deploy/.env.example template found; create $ENV_FILE manually" >&2
  fi
fi
[[ -f "$ENV_FILE" ]] && chmod 600 "$ENV_FILE"

# 3. Install dependencies (npm ci = clean, reproducible)
log "npm ci in server/"
cd "$SERVER_DIR"
npm ci --omit=dev 2>/dev/null || npm ci

# 4. Migrations / seed (only if the server exposes these scripts)
if node -e "const p=require('./package.json'); process.exit(p.scripts && (p.scripts.migrate||p.scripts['db:migrate']) ? 0 : 1)" 2>/dev/null; then
  log "running migrations"
  npm run migrate --if-present || npm run db:migrate
else
  log "no migrate script; skipping (schema likely created by server on boot)"
fi
if node -e "const p=require('./package.json'); process.exit(p.scripts && (p.scripts.seed||p.scripts['db:seed']) ? 0 : 1)" 2>/dev/null; then
  log "running seed"
  npm run seed --if-present || npm run db:seed
else
  log "no seed script; skipping"
fi

# 5. Build frontend if present (static dist served by express or nginx)
if [[ -d "$REPO_DIR/client" && -f "$REPO_DIR/client/package.json" ]]; then
  log "building client"
  cd "$REPO_DIR/client"
  npm ci
  npm run build
fi

# 6. Backup DB before restarting (best effort)
if [[ -x "$REPO_DIR/deploy/backup.sh" ]]; then
  log "pre-deploy backup"
  "$REPO_DIR/deploy/backup.sh" || echo "WARNING: backup failed" >&2
fi

# 7. Restart service
if [[ "${1:-}" != "--no-restart" ]]; then
  log "restarting $SERVICE"
  if systemctl list-unit-files "$SERVICE" --no-legend --quiet 2>/dev/null; then
    sudo systemctl daemon-reload
    sudo systemctl restart "$SERVICE"
    sudo systemctl is-active --quiet "$SERVICE" && echo "$SERVICE active" || { echo "$SERVICE FAILED"; sudo systemctl status "$SERVICE" --no-pager -l; exit 1; }
  elif command -v pm2 >/dev/null 2>&1 && pm2 describe benzine >/dev/null 2>&1; then
    pm2 restart benzine
    echo "pm2 restarted benzine"
  else
    echo "WARNING: neither systemd unit nor pm2 process 'benzine' found — start manually" >&2
  fi
fi

log "deploy done at $(date -u +%FT%TZ) commit $(git -C "$REPO_DIR" rev-parse --short HEAD)"
