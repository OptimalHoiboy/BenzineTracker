#!/usr/bin/env bash
# Backup the SQLite DB to /home/soft/backups/, keep last 14.
# Cron: 0 3 * * * /home/soft/BenzineTracker/deploy/backup.sh >> /home/soft/backups/backup.log 2>&1
set -euo pipefail

DB_DIR="${DB_DIR:-/home/soft/BenzineTracker/server}"
BACKUP_DIR="${BACKUP_DIR:-/home/soft/backups}"
KEEP=14

mkdir -p "$BACKUP_DIR"
TS="$(date -u +%Y%m%d-%H%M%S)"

# Find the sqlite DB (first *.db / *.sqlite in the server dir)
DB="$(ls -1 "$DB_DIR"/*.db "$DB_DIR"/*.sqlite 2>/dev/null | head -1 || true)"
if [[ -z "$DB" ]]; then
  echo "[$TS] no SQLite DB found in $DB_DIR — nothing to back up" >&2
  exit 0
fi

# Prefer sqlite3 .backup for consistency; fall back to cp
if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$DB" ".backup '$BACKUP_DIR/benzine-$TS.db'"
else
  cp "$DB" "$BACKUP_DIR/benzine-$TS.db"
fi

echo "[$TS] backed up $DB -> $BACKUP_DIR/benzine-$TS.db ($(du -h "$BACKUP_DIR/benzine-$TS.db" | cut -f1))"

# Prune: keep newest $KEEP
cd "$BACKUP_DIR"
ls -1t benzine-*.db 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
  rm -f -- "$f"
  echo "[$TS] pruned $f"
done
