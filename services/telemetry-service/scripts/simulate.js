/**
 * Telemetry Simulator (Member 4)
 * Moves 5 cars along routes in Cairo and posts a reading every 2 seconds to:
 *   POST /internal/telemetry/readings
 *
 * Usage:
 *   node services/telemetry-service/scripts/simulate.js
 *   node services/telemetry-service/scripts/simulate.js --threshold   # pushes car 1 past 10,000 km
 */
const fs = require('fs');
const path = require('path');

function loadRootEnv() {
  const envPath = path.resolve(__dirname, '../../../.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadRootEnv();

const TELEMETRY_URL = process.env.TELEMETRY_SERVICE_URL ?? 'http://localhost:3009';
const FLEET_URL = process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002';
const INTERNAL_SECRET = process.env.INTERNAL_SECRET ?? '';
const PUSH_THRESHOLD = process.argv.includes('--threshold');

if (!INTERNAL_SECRET) {
  console.error('INTERNAL_SECRET is missing. Set it in .env or environment.');
  process.exit(1);
}

const CAIRO_ROUTES = [
  // Tahrir -> Zamalek -> Mohandessin
  [
    [30.0444, 31.2357],
    [30.0522, 31.2248],
    [30.0609, 31.2197],
    [30.0561, 31.2001],
    [30.0480, 31.2120],
  ],
  // Downtown -> Garden City -> Maadi
  [
    [30.0365, 31.2319],
    [30.0156, 31.2297],
    [29.9921, 31.2361],
    [29.9602, 31.2569],
    [29.9780, 31.2480],
  ],
  // Ramses -> Abbassia -> Nasr City
  [
    [30.0626, 31.2497],
    [30.0725, 31.2810],
    [30.0660, 31.3200],
    [30.0511, 31.3656],
    [30.0600, 31.3400],
  ],
  // Heliopolis -> Korba -> Airport Road
  [
    [30.0910, 31.3220],
    [30.0875, 31.3350],
    [30.1050, 31.3650],
    [30.1180, 31.3950],
    [30.1020, 31.3500],
  ],
  // Giza -> Dokki -> Pyramids Rd
  [
    [30.0131, 31.2089],
    [30.0385, 31.2122],
    [30.0210, 31.1850],
    [29.9950, 31.1600],
    [30.0060, 31.1900],
  ],
];

const FALLBACK_IDS = [
  '65f000000000000000000001',
  '65f000000000000000000002',
  '65f000000000000000000003',
  '65f000000000000000000004',
  '65f000000000000000000005',
];

async function resolveVehicleIds() {
  try {
    const res = await fetch(`${FLEET_URL}/vehicles?limit=5`, {
      headers: { 'x-internal-secret': INTERNAL_SECRET },
      signal: AbortSignal.timeout(3000),
    });
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    if (list.length > 0) {
      return Array.from({ length: 5 }, (_, i) => list[i]?.id ?? FALLBACK_IDS[i]);
    }
  } catch {
    // Fleet offline; use deterministic ObjectIds
  }
  return FALLBACK_IDS;
}

async function main() {
  const vehicleIds = await resolveVehicleIds();
  const cars = vehicleIds.map((vehicleId, idx) => ({
    vehicleId,
    route: CAIRO_ROUTES[idx % CAIRO_ROUTES.length],
    step: 0,
    fuelPct: 85 - idx * 5,
    odometerKm: idx === 0 && PUSH_THRESHOLD ? 10250 : 4200 + idx * 900,
  }));

  console.log(`Simulating ${cars.length} Cairo vehicles -> ${TELEMETRY_URL}/internal/telemetry/readings`);
  console.log('Vehicle IDs:', vehicleIds.join(', '));
  if (PUSH_THRESHOLD) console.log('Threshold mode enabled: car #1 starts above 10,000 km.');

  const tick = async () => {
    for (const car of cars) {
      const [lat, lng] = car.route[car.step % car.route.length];
      const jitterLat = lat + (Math.random() - 0.5) * 0.0015;
      const jitterLng = lng + (Math.random() - 0.5) * 0.0015;
      const speedKmh = Math.round(32 + Math.random() * 48);
      car.fuelPct = Math.max(10, Number((car.fuelPct - 0.08).toFixed(1)));
      car.odometerKm = Number((car.odometerKm + 0.4).toFixed(1));
      car.step += 1;

      try {
        const res = await fetch(`${TELEMETRY_URL}/internal/telemetry/readings`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-internal-secret': INTERNAL_SECRET,
          },
          body: JSON.stringify({
            vehicleId: car.vehicleId,
            lat: Number(jitterLat.toFixed(6)),
            lng: Number(jitterLng.toFixed(6)),
            speedKmh,
            fuelPct: car.fuelPct,
            odometerKm: car.odometerKm,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          console.error(`[${car.vehicleId}] HTTP ${res.status}:`, json);
        } else if (json?.data?.inspectionTriggered) {
          console.log(`[${car.vehicleId}] 10,000 km threshold crossed -> auto-inspection triggered!`);
        }
      } catch (err) {
        console.error(`[${car.vehicleId}] Error:`, err.message);
      }
    }
  };

  await tick();
  setInterval(tick, 2000);
}

main();
