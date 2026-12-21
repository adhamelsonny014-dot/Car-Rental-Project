import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';

export const metadata: Metadata = { title: 'Fleet Health' };

// ISR: revalidates public maintenance statistics every 120 seconds.
export const revalidate = 120;

interface PublicStats {
  totalTasks: number;
  scheduledCount: number;
  inProgressCount: number;
  doneCount: number;
  vehiclesInMaintenance: number;
  byType: { oil: number; tires: number; inspection: number; repair: number };
  recentCompleted: {
    id: string;
    vehicleId: string;
    type: string;
    odometerKm?: number;
    completedAt?: string;
    notes?: string;
  }[];
}

export default async function FleetHealthPage() {
  let stats: PublicStats | null = null;
  let error = '';

  try {
    stats = await api<PublicStats>('/api/maintenance/public/stats', { next: { revalidate: 120 } });
  } catch (e: any) {
    error = e?.message ?? 'Maintenance service is currently unreachable';
  }

  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-white p-6 text-slate-900 shadow-xl ring-1 ring-slate-200 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700">
            Live Fleet Transparency · ISR 120s
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Fleet Health & Service Statistics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time overview of scheduled services, active bay inspections, and completed turnaround checks.
          </p>
        </div>
        <Link
          href="/maintenance/inspection-checklist"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100"
        >
          Inspection Checklist
        </Link>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-700">
          Could not load live stats: {error}
        </p>
      )}

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Total Tasks" value={stats.totalTasks} accent="text-slate-900" />
            <StatCard label="Scheduled" value={stats.scheduledCount} accent="text-blue-700" />
            <StatCard label="In Progress" value={stats.inProgressCount} accent="text-amber-700" />
            <StatCard label="Completed" value={stats.doneCount} accent="text-emerald-700" />
            <StatCard label="In Maintenance" value={stats.vehiclesInMaintenance} accent="text-rose-700" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Tasks by Service Type</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {Object.entries(stats.byType).map(([type, count]) => (
                <div key={type} className="rounded-lg border border-slate-200 bg-white/70 p-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-600">{type}</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{count}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Recently Completed Services</h2>
            {stats.recentCompleted.length === 0 ? (
              <p className="text-sm text-slate-600">No completed maintenance tasks yet.</p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {stats.recentCompleted.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="text-slate-800">
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs font-medium capitalize text-emerald-700">
                        {task.type}
                      </span>{' '}
                      <span className="ml-2 text-slate-600">Vehicle</span>{' '}
                      <Link href={`/service-history/${task.vehicleId}`} className="font-mono text-blue-700 hover:underline">
                        {task.vehicleId}
                      </Link>
                      {task.notes ? <span className="text-slate-600"> · {task.notes}</span> : null}
                    </div>
                    <div className="text-xs text-slate-600">
                      {task.odometerKm !== undefined ? `${task.odometerKm.toLocaleString()} km · ` : ''}
                      {task.completedAt ? new Date(task.completedAt).toLocaleDateString() : ''}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-md">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-600">{label}</div>
      <div className={`mt-1 text-3xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}
