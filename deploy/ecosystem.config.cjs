// pm2 alternative to the systemd unit (deploy/benzine.service).
// Use EITHER systemd OR pm2, never both.
//
// Install:  npm i -g pm2 && pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'benzine',
      cwd: '/home/soft/BenzineTracker/server',
      script: 'server.js',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        // Full env lives in server/.env (chmod 600). pm2 does not source it,
        // so either load it via dotenv in server.js or mirror keys here.
      },
      max_memory_restart: '300M',
      autorestart: true,
    },
  ],
};
