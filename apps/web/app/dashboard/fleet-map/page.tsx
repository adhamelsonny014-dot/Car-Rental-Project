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

// Bounding box covering Greater Cairo for the live SVG map
const CAIRO_BOUNDS = { minLat: 29.94, maxLat: 30.14, minLng: 31.14, maxLng: 31.42 };

function projectCairo(lat: number, lng: number) {
  const x = ((lng - CAIRO_BOUNDS.minLng) / (CAIRO_BOUNDS.maxLng - CAIRO_BOUNDS.minLng)) * 100;
  const y = (1 - (lat - CAIRO_BOUNDS.minLat) / (CAIRO_BOUNDS.maxLat - CAIRO_BOUNDS.minLat)) * 100;
  return {
    x: Math.min(96, Math.max(4, x)),
    y: Math.min(96, Math.max(4, y)),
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
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Live Fleet Map</h1>
        <p className="opacity-75">Staff or admin role is required to view live fleet telemetry.</p>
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
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Live Fleet GPS Map (Cairo)</h1>
          <p className="text-sm opacity-75">
            WebSocket status:{' '}
            <span className={wsStatus === 'connected' ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'font-medium text-amber-600'}>
              {wsStatus}
            </span>{' '}
            · {list.length} active vehicle{list.length === 1 ? '' : 's'}
          </p>
        </div>
        <Link href="/dashboard/maintenance" className="rounded border border-current px-3 py-1.5 text-sm">
          Maintenance Tasks
        </Link>
      </div>

      {error && <p className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="relative h-96 overflow-hidden rounded border border-black/15 bg-slate-950 text-white dark:border-white/20">
          {/* Cairo coordinate grid */}
          <svg className="h-full w-full opacity-25" viewBox="0 0 100 100" preserveAspectRatio="none">
            {[20, 40, 60, 80].map((p) => (
              <g key={p}>
                <line x1={p} y1={0} x2={p} y2={100} stroke="currentColor" strokeWidth="0.2" />
                <line x1={0} y1={p} x2={100} y2={p} stroke="currentColor" strokeWidth="0.2" />
              </g>
            ))}
          </svg>
          <div className="pointer-events-none absolute left-3 top-2 text-xs text-white/60">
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
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-xs font-medium shadow transition-all duration-700 ${
                  isTracked ? 'z-20 scale-110 bg-amber-400 text-black ring-4 ring-amber-400/40' : 'z-10 bg-emerald-500 text-black hover:scale-105'
                }`}
                title={`${v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : v.vehicleId} · ${v.speedKmh} km/h`}
              >
                {v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : v.vehicleId.slice(-4)} · {v.speedKmh} km/h
              </button>
            );
          })}

          {list.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-white/60">
              Waiting for telemetry readings… Run the simulator script to stream live coordinates.
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{tracked ? `Tracking ${tracked.vehicleId.slice(-6)}` : 'Live Vehicles'}</h2>
            {tracked && (
              <button
                type="button"
                onClick={() => toggleTrack(tracked.vehicleId)}
                className="rounded border border-current px-2 py-0.5 text-xs"
              >
                Untrack
              </button>
            )}
          </div>

          {tracked && (
            <div className="rounded bg-amber-500/10 p-3 text-xs">
              <div className="font-semibold">
                {tracked.vehicle ? `${tracked.vehicle.make} ${tracked.vehicle.model} (${tracked.vehicle.status})` : tracked.vehicleId}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <span>Lat/Lng: {tracked.lat.toFixed(4)}, {tracked.lng.toFixed(4)}</span>
                <span>Speed: {tracked.speedKmh} km/h</span>
                <span>Fuel: {tracked.fuelPct}%</span>
                <span>Odometer: {tracked.odometerKm.toLocaleString()} km</span>
              </div>
            </div>
          )}

          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {list.map((v) => (
              <div
                key={v.vehicleId}
                className={`flex items-center justify-between rounded border p-2.5 text-xs ${
                  trackedId === v.vehicleId ? 'border-amber-500 bg-amber-500/5' : 'border-black/10 dark:border-white/15'
                }`}
              >
                <div>
                  <div className="font-medium">
                    {v.vehicle ? `${v.vehicle.make} ${v.vehicle.model}` : `Vehicle ${v.vehicleId.slice(-6)}`}
                  </div>
                  <div className="opacity-70">
                    {v.speedKmh} km/h · Fuel {v.fuelPct}% · {v.odometerKm.toLocaleString()} km
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleTrack(v.vehicleId)}
                  className="rounded border border-current px-2 py-1"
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
