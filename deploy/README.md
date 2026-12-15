# BenzineTracker — Ops Runbook

Fuel-cost splitting app for two household users / two cars.
Stack: Express + better-sqlite3 (backend `server/`), React/Vite (frontend `client/`),
Authentik OIDC (auth.kaisystems.nl). Production VM: **10.50.3.37** (user `soft`).
Repo: `git@github.com:OptimalHoiboy/BenzineTracker.git` (private, branch `main`).

## Layout of deploy/

| File | Purpose |
|---|---|
| `benzine.service` | systemd unit (primary way to run the app) |
| `ecosystem.config.cjs` | pm2 alternative (use either systemd OR pm2) |
| `deploy.sh` | idempotent deploy: pull → npm ci → migrate/seed → build client → backup → restart |
| `backup.sh` | SQLite backup to `/home/soft/backups/`, keeps 14 |
| `.env.example` | env template — copy to `server/.env`, chmod 600, never commit real values |
| `nginx-benzine.conf` | reverse proxy benzine.kaisystems.nl → 127.0.0.1:3000 |
| `smoke.sh` | curl-based smoke test against a running server |
| `../docs/api-admin.md` | admin API contract (audit, persons, token, export) |

## Environment variables (server/.env on the VM, chmod 600)

| Var | Example | Notes |
|---|---|---|
| `PORT` | `3000` | Express listen port |
| `DB_PATH` | `./data/benzine.sqlite` | SQLite file |
| `AUTHENTIK_CLIENT_ID` | — | from Authentik, share out-of-band |
| `AUTHENTIK_CLIENT_SECRET` | — | secret; never in git/chat |
| `AUTHENTIK_ISSUER` | `https://auth.kaisystems.nl` | OIDC issuer |
| `SESSION_SECRET` | `openssl rand -hex 32` | session cookie signing |
| `DEV_MODE` | `false` | `true` enables cookie bypass **dev only** |
| `ADMIN_GROUP` | `benzine-admins` | Authentik group granting admin |

Redirect URI to register in Authentik: `https://benzine.kaisystems.nl/api/auth/callback`.

## First-time VM setup (one-off)

```bash
ssh soft@10.50.3.37
# node v26 (nvm) + git + libatomic1 already installed; symlinks /usr/local/bin/{node,npm,npx}
git clone git@github.com:OptimalHoiboy/BenzineTracker.git ~/BenzineTracker   # needs deploy key access
cd ~/BenzineTracker
cp deploy/.env.example server/.env && chmod 600 server/.env   # fill real secrets
# install systemd unit:
sudo cp deploy/benzine.service /etc/systemd/system/benzine.service
sudo systemctl daemon-reload && sudo systemctl enable --now benzine
# backups cron:
crontab -e   # add: 0 3 * * * /home/soft/BenzineTracker/deploy/backup.sh >> /home/soft/backups/backup.log 2>&1
# nginx (Phase 4 / DNS ready):
sudo cp deploy/nginx-benzine.conf /etc/nginx/sites-available/benzine
sudo ln -s ../sites-available/benzine /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
```

## Everyday deploy

```bash
ssh soft@10.50.3.37
cd ~/BenzineTracker && git pull
deploy/deploy.sh            # idempotent; safe to re-run
deploy/smoke.sh             # verify
```

`deploy.sh` does: `git fetch/reset --hard origin/main` → `npm ci` in server/ →
migrate+seed (if scripts exist) → build client (if present) → DB backup →
systemctl restart (or pm2 restart). It never overwrites an existing `server/.env`.

## Backup / restore

- Backup: `deploy/backup.sh` → `/home/soft/backups/benzine-<UTCts>.db`, keeps last 14.
  Cron line: `0 3 * * * /home/soft/BenzineTracker/deploy/backup.sh >> /home/soft/backups/backup.log 2>&1`
- Restore: `sudo systemctl stop benzine && cp /home/soft/backups/benzine-<ts>.db <DB_PATH> && sudo systemctl start benzine`

## Rollback

```bash
cd ~/BenzineTracker
git log --oneline            # pick last good commit
git reset --hard <commit>
deploy/deploy.sh --no-restart && sudo systemctl restart benzine
```
DB is not versioned with git — restore from backup if a migration broke data.

## Troubleshooting

- `systemctl status benzine -l` / `journalctl -u benzine -f`
- Node missing in non-interactive SSH: refresh `/usr/local/bin` symlinks to nvm node.
- GitHub push from VM: `GIT_SSH_COMMAND="ssh -i ~/.ssh/github_deploy -o IdentitiesOnly=yes" git push origin main`
- `ssh -T git@github.com` says Permission denied — normal for deploy keys; test with `git ls-remote`.
