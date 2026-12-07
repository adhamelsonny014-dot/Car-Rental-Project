// Starts the platform locally:  npm run dev                         (gateway, auth and every service folder found)
//                               npm run dev -- gateway auth fleet   (only some)
// Each service gets its PORT, its own database (MONGODB_DB=<name>_db) and SERVICE_NAME.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
process.loadEnvFile('.env');

// name -> [workspace folder, port]. Ports from docs/contracts.md.
const PORTS = {
  gateway: 8080, auth: 3001, fleet: 3002, branches: 3003, booking: 3004, pricing: 3005, payments: 3006,
  invoices: 3007, maintenance: 3008, telemetry: 3009, insurance: 3010, claims: 3011, reviews: 3012, loyalty: 3013,
  web: Number(process.env.WEB_PORT ?? 3000), // the Next.js website (apps/web)
};
const folder = (name) => (name === 'gateway' ? 'services/api-gateway' : name === 'web' ? 'apps/web' : `services/${name}-service`);
const available = Object.keys(PORTS).filter((n) => fs.existsSync(folder(n)));
const wanted = process.argv.slice(2);
for (const n of wanted) if (!available.includes(n)) console.warn(`[dev] no folder ${folder(n)}: skipped`);
const chosen = wanted.length ? available.filter((n) => wanted.includes(n)) : available;
const COLORS = [31, 32, 33, 34, 35, 36, 91, 92, 93, 94, 95, 96, 37, 90];

spawnSync('npm', ['run', 'build', '-w', 'packages/common'], { stdio: 'inherit', shell: true });

chosen.forEach((name, i) => {
  const env = { ...process.env, PORT: String(PORTS[name]), SERVICE_NAME: `${name}-service`, MONGODB_DB: `${name}_db` };
  const tag = `\x1b[${COLORS[i % COLORS.length]}m[${name}]\x1b[0m `;
  const child = spawn('npm', ['run', 'start:dev', '-w', folder(name)], { env, shell: true });
  const out = (stream) => (d) => stream.write(d.toString().replace(/^(?=.)/gm, tag));
  child.stdout.on('data', out(process.stdout));
  child.stderr.on('data', out(process.stderr));
  child.on('exit', (code) => console.log(`${tag}exited (${code})`));
});
