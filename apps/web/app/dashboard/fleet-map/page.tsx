'use client';

/**
 * Member 4 CSR Dashboard: Live Fleet GPS Map over bidirectional WebSockets (Socket.IO).
 */
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, GATEWAY } from '@/lib/api';
import { getFreshAccessToken } from '@/lib/auth';
import { connectTelemetrySocket, type TelemetrySocket } from './socket-client';

interface VehicleTelemetry {
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  fuelPct: number;
  odometerKm: number;
  at: string;
  vehicle?: {
    make: string;
    model: string;
    category: string;
    status: string;
  } | null;
}

const CAIRO_BOUNDS = { minLat: 29.94, maxLat: 30.14, minLng: 31.14, maxLng: 31.42 };
const CAIRO_LANDMARKS = [
  { name: 'Zamalek', lat: 30.0609, lng: 31.2197 },
  { name: 'Tahrir', lat: 30.0444, lng: 31.2357 },
  { name: 'Heliopolis', lat: 30.091, lng: 31.322 },
  { name: 'Nasr City', lat: 30.0511, lng: 31.3656 },
  { name: 'Maadi', lat: 29.9602, lng: 31.2569 },
  { name: 'Giza', lat: 30.0131, lng: 31.2089 },
];

function projectCairo(lat: number, lng: number) {
  const x = ((lng - CAIRO_BOUNDS.minLng) / (CAIRO_BOUNDS.maxLng - CAIRO_BOUNDS.minLng)) * 100;
  const y = (1 - (lat - CAIRO_BOUNDS.minLat) / (CAIRO_BOUNDS.maxLat - CAIRO_BOUNDS.minLat)) * 100;
  return {
    x: Math.min(95, Math.max(5, x)),
    y: Math.min(95, Math.max(5, y)),
  };
}

export default function FleetMapDashboardPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  const [vehicles, setVehicles] = useState<Record<string, VehicleTelemetry>>({});
  const [trackedId, setTrackedId] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [error, setError] = useState('');
  const socketRef = useRef<TelemetrySocket | null>(null);

  useEffect(() => {
    if (!isStaff) return;
    let active = true;

    api<VehicleTelemetry[]>('/api/telemetry/vehicles')
      .then((list) => {
        if (!active) return;
        const map: Record<string, VehicleTelemetry> = {};
        for (const item of list) map[item.vehicleId] = item;
        setVehicles(map);
      })
      .catch((e) => setError(e?.message ?? 'Failed to load initial telemetry'));

    getFreshAccessToken().then((token) => {
      if (!active || !token) return;
      socketRef.current = connectTelemetrySocket(GATEWAY, token, {
        onConnect: () => {
          setWsStatus('connected');
          setError('');
        },
        onDisconnect: () => setWsStatus('disconnected'),
        onError: (msg) => setError(msg),
        onPosition: (pos) => {
          setVehicles((prev) => ({
            ...prev,
            [pos.vehicleId]: {
              ...(prev[pos.vehicleId] ?? {}),
              ...pos,
            },
          }));
        },
      });
    });

    return () => {
      active = false;
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [isStaff]);

  const list = useMemo(() => Object.values(vehicles).sort((a, b) => a.vehicleId.localeCompare(b.vehicleId)), [vehicles]);
  const tracked = trackedId ? vehicles[trackedId] : null;

  if (!isStaff) {
    return (
      <section className="rounded-2xl bg-slate-950 p-6 text-slate-100 ring-1 ring-slate-800">
        <h1 className="text-2xl font-bold">Live Fleet Map</h1>
        <p className="mt-2 text-sm text-slate-400">Staff or admin role is required to view live fleet telemetry.</p>
      </section>
    );
  }

  const toggleTrack = (id: string) => {
    if (trackedId === id) {
      socketRef.current?.emit('untrack');
      setTrackedId(null);
    } else {
      socketRef.current?.emit('track', { vehicleId: id });
      setTrackedId(id);
    }
  };

  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-slate-950 p-6 text-slate-100 shadow-xl ring-1 ring-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                wsStatus === 'connected' ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              WebSocket {wsStatus} · {list.length} active vehicle{list.length === 1 ? '' : 's'}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">Live Fleet GPS Telemetry (Cairo)</h1>
        </div>
        <Link
          href="/dashboard/maintenance"
          className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-500"
        >
          Maintenance Tasks
        </Link>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="relative h-[420px] overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 shadow-inner">
          <svg className="h-full w-full opacity-20" viewBox="0 0 100 100" preserveAspectRatio="none">
            {[20, 40, 60, 80].map((p) => (
              <g key={p}>
                <line x1={p} y1={0} x2={p} y2={100} stroke="#64748b" strokeWidth="0.25" />
                <line x1={0} y1={p} x2={100} y2={p} stroke="#64748b" strokeWidth="0.25" />
              </g>
            ))}
          </svg>

          {CAIRO_LANDMARKS.map((lm) => {
            const { x, y } = projectCairo(lm.lat, lm.lng);
            return (
              <div
                key={lm.name}
                style={{ left: `${x}%`, top: `${y}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-medium uppercase tracking-wider text-slate-600"
              >
                • {lm.name}
              </div>
            );
          })}

          <div className="pointer-events-none absolute left-3 top-2.5 rounded bg-slate-900/80 px-2 py-1 text-[11px] text-slate-400">
            Cairo Metro Grid (29.94°N–30.14°N, 31.14°E–31.42°E)
          </div>

          {list.map((v) => {
            const { x, y } = projectCairo(v.lat, v.lng);
            const isTracked = trackedId === v.vehicleId;
            return (
              <button
                key={v.vehicleId}
                type="button"
                onClick={() => toggleTrack(v.vehicleId)}
                style={{ left: `${x}%`, top: `${y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-xs font-semibold shadow-lg transition-all duration-700 ${
                  isTracked
                    ? 'z-20 scale-110 bg-amber-400 text-black ring-4 ring-amber-400/40'
                    : 'z-10 bg-emerald-500 text-black hover:scale-105'
                }`}
                title={`${v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : v.vehicleId} · ${v.speedKmh} km/h`}
              >
                {v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : v.vehicleId.slice(-4)} · {v.speedKmh} km/h
              </button>
            );
          })}

          {list.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
              Waiting for telemetry readings… Run the simulator script to stream live coordinates.
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white">
              {tracked ? `Tracking ···${tracked.vehicleId.slice(-6)}` : 'Live Vehicles'}
            </h2>
            {tracked && (
              <button
                type="button"
                onClick={() => toggleTrack(tracked.vehicleId)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                Untrack
              </button>
            )}
          </div>

          {tracked && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
              <div className="font-semibold text-amber-300">
                {tracked.vehicle
                  ? `${tracked.vehicle.make} ${tracked.vehicle.model} (${tracked.vehicle.status})`
                  : tracked.vehicleId}
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1 text-slate-300">
                <span>
                  Coords: {tracked.lat.toFixed(4)}, {tracked.lng.toFixed(4)}
                </span>
                <span>Speed: {tracked.speedKmh} km/h</span>
                <span>Fuel: {tracked.fuelPct}%</span>
                <span>Odometer: {tracked.odometerKm.toLocaleString()} km</span>
              </div>
            </div>
          )}

          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
            {list.map((v) => (
              <div
                key={v.vehicleId}
                className={`flex items-center justify-between rounded-lg border p-3 text-xs transition ${
                  trackedId === v.vehicleId
                    ? 'border-amber-500/60 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="font-semibold text-white">
                    {v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : `Vehicle ···${v.vehicleId.slice(-6)}`}
                  </div>
                  <div className="mt-0.5 text-slate-400">
                    {v.speedKmh} km/h · Fuel {v.fuelPct}% · {v.odometerKm.toLocaleString()} km
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleTrack(v.vehicleId)}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
                >
                  {trackedId === v.vehicleId ? 'Untrack' : 'Track'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
