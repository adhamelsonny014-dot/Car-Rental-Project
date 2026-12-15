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
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Fleet Health & Service Statistics</h1>
          <p className="mt-1 opacity-80">
            Live transparency on fleet maintenance, inspections, and turnaround readiness (revalidated every 120 s).
          </p>
        </div>
        <Link href="/maintenance/inspection-checklist" className="rounded border border-current px-3 py-1.5 text-sm">
          Inspection checklist
        </Link>
      </div>

      {error && (
        <p className="rounded border border-red-500/40 bg-red-500/10 p-4 text-sm">
          Could not load live stats: {error}
        </p>
      )}

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Total Tasks" value={stats.totalTasks} />
            <StatCard label="Scheduled" value={stats.scheduledCount} />
            <StatCard label="In Progress" value={stats.inProgressCount} />
            <StatCard label="Completed" value={stats.doneCount} />
            <StatCard label="Cars in Maintenance" value={stats.vehiclesInMaintenance} />
          </div>

          <div className="rounded border border-black/10 p-5 dark:border-white/15">
            <h2 className="mb-3 text-lg font-semibold">Tasks by Service Type</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {Object.entries(stats.byType).map(([type, count]) => (
                <div key={type} className="rounded bg-black/5 p-3 dark:bg-white/5">
                  <div className="text-xs uppercase opacity-70">{type}</div>
                  <div className="text-2xl font-semibold">{count}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded border border-black/10 p-5 dark:border-white/15">
            <h2 className="mb-3 text-lg font-semibold">Recently Completed Services</h2>
            {stats.recentCompleted.length === 0 ? (
              <p className="text-sm opacity-70">No completed maintenance tasks yet.</p>
            ) : (
              <ul className="divide-y divide-black/10 dark:divide-white/15">
                {stats.recentCompleted.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <span className="font-medium capitalize">{task.type}</span> — Vehicle{' '}
                      <Link href={`/service-history/${task.vehicleId}`} className="underline">
                        {task.vehicleId}
                      </Link>
                      {task.notes ? <span className="opacity-75"> ({task.notes})</span> : null}
                    </div>
                    <div className="opacity-70">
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

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border border-black/10 p-4 dark:border-white/15">
      <div className="text-xs uppercase opacity-70">{label}</div>
      <div className="mt-1 text-3xl font-semibold">{value}</div>
    </div>
  );
}
