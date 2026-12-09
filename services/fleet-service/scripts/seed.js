// Demo data for Member 1: 3 branches and 8 cars, created through the gateway as the admin from .env.
// Run with the platform up:  npm run seed -w services/fleet-service
// Safe to run twice: it skips anything that already exists (same branch name / same plate).
const path = require('path');
process.loadEnvFile(path.join(__dirname, '../../../.env'));
const G = process.env.GATEWAY_URL ?? 'http://localhost:8080';

const BRANCHES = [
  { name: 'Cairo Downtown', city: 'Cairo', address: '12 Talaat Harb St.', location: { lat: 30.0459, lng: 31.2399 }, capacity: 10, openingHours: 'Daily 08:00-22:00' },
  { name: 'Cairo Airport', city: 'Cairo', address: 'Terminal 3 arrivals hall', location: { lat: 30.1219, lng: 31.4056 }, capacity: 15, openingHours: '24 hours' },
  { name: 'Alexandria Corniche', city: 'Alexandria', address: '401 El Geish Rd.', location: { lat: 31.2156, lng: 29.9553 }, capacity: 3, openingHours: 'Daily 09:00-21:00' },
];
// [branch index, make, model, year, category, plate, seats, transmission, fuel, dailyRate]
const CARS = [
  [0, 'Hyundai', 'i10', 2023, 'economy', 'CAI 1001', 4, 'manual', 'petrol', 900],
  [0, 'Toyota', 'Corolla', 2024, 'compact', 'CAI 1002', 5, 'automatic', 'petrol', 1400],
  [0, 'Toyota', 'RAV4', 2023, 'suv', 'CAI 1003', 5, 'automatic', 'hybrid', 2600],
  [1, 'Kia', 'Picanto', 2022, 'economy', 'APT 2001', 4, 'automatic', 'petrol', 850],
  [1, 'Mercedes', 'E-Class', 2024, 'luxury', 'APT 2002', 5, 'automatic', 'petrol', 6500],
  [1, 'Toyota', 'HiAce', 2022, 'van', 'APT 2003', 12, 'manual', 'diesel', 3200],
  [2, 'Hyundai', 'Elantra', 2023, 'compact', 'ALX 3001', 5, 'automatic', 'petrol', 1300],
  [2, 'Nissan', 'X-Trail', 2022, 'suv', 'ALX 3002', 7, 'automatic', 'petrol', 2400],
];

async function call(method, url, token, body) {
  const res = await fetch(G + url, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw Object.assign(new Error(json.error?.message ?? res.statusText), { status: res.status });
  return json.data;
}

(async () => {
  const { accessToken: t } = await call('POST', '/api/auth/login', null, { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  const existing = await call('GET', '/api/branches?limit=100');
  const ids = [];
  for (const b of BRANCHES) {
    const found = existing.find((x) => x.name === b.name);
    ids.push(found ? found.id : (await call('POST', '/api/branches', t, b)).id);
    console.log(found ? 'exists ' : 'created', 'branch', b.name);
  }
  for (const [bi, make, model, year, category, plate, seats, transmission, fuel, dailyRate] of CARS) {
    try {
      await call('POST', '/api/vehicles', t, { make, model, year, category, plate, seats, transmission, fuel, dailyRate, branchId: ids[bi] });
      console.log('created car  ', plate, make, model);
    } catch (e) {
      if (e.status !== 409) throw e;
      console.log('skipped car  ', plate, `(${e.message})`);
    }
  }
})().catch((e) => {
  console.error('Seed failed:', e.message, '(is npm run dev running?)');
  process.exit(1);
});
