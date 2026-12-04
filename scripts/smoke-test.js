// End-to-end check of the gateway + auth. Start them first (npm run dev -- gateway auth), then: npm run smoke
// Uses 4 of the 10 login/signup attempts per minute the gateway allows.
process.loadEnvFile('.env');
const GW = process.env.GATEWAY_URL ?? 'http://localhost:8080';
let failed = 0;

async function call(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${GW}/api${path}`, {
    method,
    headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }), ...headers },
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, data: json?.data };
}
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${JSON.stringify(detail)?.slice(0, 300)}`}`);
  if (!ok) failed++;
}

(async () => {
  let r = await call('/auth/health');
  check('gateway reaches auth-service', r.status === 200 && r.data?.database === 'up', r.json);

  const email = `smoke+${Date.now()}@carrental.test`;
  r = await call('/auth/signup', { method: 'POST', body: { email, password: 'Passw0rd!', name: 'Smoke Test', role: 'admin' } });
  check('signup refuses extra fields such as role (400)', r.status === 400, r.json);
  r = await call('/auth/signup', { method: 'POST', body: { email, password: 'Passw0rd!', name: 'Smoke Test' } });
  check('signup creates a customer and returns tokens', r.status === 201 && r.data?.user?.role === 'customer' && !!r.data.accessToken, r.json);
  check('password hash is never returned', r.data && !('passwordHash' in r.data.user), r.json);

  r = await call('/auth/login', { method: 'POST', body: { email: email.toUpperCase(), password: 'Passw0rd!' } });
  check('login (email is case-insensitive)', r.status === 200, r.json);
  const first = r.data ?? {};

  r = await call('/auth/me');
  check('no token -> 401', r.status === 401, r.json);
  r = await call('/auth/me', { token: first.accessToken, headers: { 'x-user-id': '000000000000000000000000' } });
  check('me through the gateway (spoofed x-user-id ignored)', r.data?.email === email, r.json);

  r = await call('/auth/refresh', { method: 'POST', body: { refreshToken: first.refreshToken } });
  check('refresh rotates the tokens', r.status === 200 && r.data?.refreshToken !== first.refreshToken, r.json);
  const second = r.data ?? {};
  r = await call('/auth/refresh', { method: 'POST', body: { refreshToken: first.refreshToken } });
  check('reusing an old refresh token -> 401', r.status === 401, r.json);
  r = await call('/auth/refresh', { method: 'POST', body: { refreshToken: second.refreshToken } });
  check('...and it logs that user out everywhere', r.status === 401, r.json);

  r = await call('/users', { token: first.accessToken });
  check('customer on admin route -> 403', r.status === 403, r.json);
  r = await call('/auth/login', { method: 'POST', body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
  check('seeded admin can log in', r.data?.user?.role === 'admin', r.json);
  const admin = r.data?.accessToken;
  r = await call(`/users?search=${encodeURIComponent('smoke+')}`, { token: admin });
  check('admin lists users', r.status === 200 && r.json?.meta?.total >= 1, r.json);

  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('Smoke test crashed (are gateway and auth running?):', e.message);
  process.exit(1);
});
