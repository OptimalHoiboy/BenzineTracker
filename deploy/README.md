# BenzineTracker — Ops Runbook

Fuel-cost splitting app for two household users / two cars.
Stack: Express + better-sqlite3 (backend `server/`), React/Vite (frontend at the repo root),
Authentik OIDC (auth.example.com).
Repo: your private GitHub repository (branch `main`).

## Layout of deploy/

| File | Purpose |
|---|---|
| `benzine.service` | systemd unit (primary way to run the app) |
| `ecosystem.config.cjs` | pm2 alternative — runs `server/src/index.ts` (use either systemd OR pm2) |
| `deploy.sh` | idempotent deploy: pull → npm ci → migrate/seed → build client → restart |
| `../server/.env.example` | env template — copy to `server/.env`, chmod 600, never commit real values |
| `smoke.sh` | curl-based smoke test against a running server |
| `../docs/api-admin.md` | admin API contract (audit, persons, token, export) |

## Environment variables (server/.env on the VM, chmod 600)

| Var | Example | Notes |
|---|---|---|
| `PORT` | `3000` | Express listen port |
| `DB_PATH` | `./data/benzine.db` | SQLite file (default `data/benzine.db`) |
| `AUTHENTIK_CLIENT_ID` | — | from Authentik, share out-of-band |
| `AUTHENTIK_CLIENT_SECRET` | — | secret; never in git/chat |
| `AUTHENTIK_ISSUER` | `https://auth.example.com` | OIDC issuer |
| `SESSION_SECRET` | `openssl rand -hex 32` | session cookie signing |
| `DEV_MODE` | `false` | `true` enables cookie bypass **dev only** |
| `ADMIN_GROUP` | `benzine-admins` | Authentik group granting admin rights |
| `APP_BASE_URL` | `https://benzine.example.com` | external app origin; redirect URI = `${APP_BASE_URL}/callback` |
| `APP_TIMEZONE` | `Europe/Amsterdam` | IANA zone for "today" defaults and date labels |
| `AUTH_FORM_ACTION_ORIGIN` | — | extra CSP form-action origin (default: issuer origin) |

Redirect URI to register in Authentik: `https://benzine.example.com/callback` —
exactly, without any `/api/auth` prefix (a suffix causes a Redirect URI Error).

## First-time VM setup (one-off)

```bash
ssh youruser@your-server
# node v26 (nvm) + git + libatomic1 already installed; symlinks /usr/local/bin/{node,npm,npx}
git clone <your-repo-url> ~/BenzineTracker   # needs deploy key access
cd ~/BenzineTracker
cp server/.env.example server/.env && chmod 600 server/.env   # fill real secrets
# install systemd unit:
sudo cp deploy/benzine.service /etc/systemd/system/benzine.service
sudo systemctl daemon-reload && sudo systemctl enable --now benzine
```

## Everyday deploy

```bash
ssh youruser@your-server
cd ~/BenzineTracker && git pull
deploy/deploy.sh            # idempotent; safe to re-run
deploy/smoke.sh             # verify
```

`deploy.sh` does: `git fetch/reset --hard origin/main` → `npm ci` in server/ →
migrate+seed (if scripts exist) → build client (if present) →
systemctl restart (or pm2 restart). It never overwrites an existing `server/.env`.


## Rollback

```bash
cd ~/BenzineTracker
git log --oneline            # pick last good commit
git reset --hard <commit>
deploy/deploy.sh --no-restart && sudo systemctl restart benzine
```
DB is not versioned with git — VM-level backups (Proxmox) are the restore path.

## Troubleshooting

- `systemctl status benzine -l` / `journalctl -u benzine -f`
- Node missing in non-interactive SSH: refresh `/usr/local/bin` symlinks to nvm node.
- GitHub push from VM: `GIT_SSH_COMMAND="ssh -i ~/.ssh/github_deploy -o IdentitiesOnly=yes" git push origin main`
- `ssh -T git@github.com` says Permission denied — normal for deploy keys; test with `git ls-remote`.
