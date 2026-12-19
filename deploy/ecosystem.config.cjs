// pm2 alternative to the systemd unit (deploy/benzine.service).
// Use EITHER systemd OR pm2, never both. Systemd is the primary, tested path.
//
// Install:  npm i -g pm2 && pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'benzine',
      cwd: '/opt/benzinetracker/server',
      // Node >= 23.6 runs TypeScript natively — no build step for the backend.
      script: 'src/index.ts',
      // pm2 does not source .env; load it via Node's --env-file (same flag as
      // the systemd unit). Full env lives in server/.env (chmod 600).
      node_args: '--env-file-if-exists=.env',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      max_memory_restart: '300M',
      autorestart: true,
    },
  ],
};