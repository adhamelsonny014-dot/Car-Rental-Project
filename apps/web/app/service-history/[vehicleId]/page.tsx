import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';

export const metadata: Metadata = { title: 'Vehicle Service History' };

// SSR: always fetch fresh maintenance history for the vehicle on every request.
export const dynamic = 'force-dynamic';

interface ServiceTask {
  id: string;
  vehicleId: string;
  type: 'oil' | 'tires' | 'inspection' | 'repair';
  status: 'scheduled' | 'in_progress' | 'done';
  scheduledFor: string;
  checklist: { item: string; ok: boolean }[];
  notes?: string;
  odometerKm?: number;
  completedAt?: string;
}

interface VehicleHistory {
  vehicleId: string;
  totalTasks: number;
  lastDoneOdometerKm: number;
  lastCompletedAt: string | null;
  tasks: ServiceTask[];
}

const STATUS_STYLE: Record<ServiceTask['status'], string> = {
  scheduled: 'bg-blue-500/15 text-blue-400',
  in_progress: 'bg-amber-500/15 text-amber-400',
  done: 'bg-emerald-500/15 text-emerald-400',
};

export default async function ServiceHistoryPage({ params }: { params: Promise<{ vehicleId: string }> }) {
  const { vehicleId } = await params;
  let history: VehicleHistory | null = null;
  let error = '';

  try {
    history = await api<VehicleHistory>(`/api/maintenance/public/vehicles/${vehicleId}/history`, { cache: 'no-store' });
  } catch (e: any) {
    error = e?.message ?? 'Could not load vehicle service history';
  }

  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-slate-950 p-6 text-slate-100 shadow-xl ring-1 ring-slate-800 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <span className="inline-block rounded-full bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-400">
            Live Service Log · SSR
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Vehicle Service History</h1>
          <p className="mt-1 font-mono text-xs text-slate-400">Vehicle ID: {vehicleId}</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link
            href={`/cars/${vehicleId}`}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 font-medium text-slate-200 hover:bg-slate-800"
          >
            Car Details
          </Link>
          <Link
            href="/fleet-health"
            className="rounded-lg bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-500"
          >
            Fleet Health
          </Link>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
      )}

      {history && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="text-xs uppercase tracking-wider text-slate-400">Total Service Records</div>
              <div className="mt-1 text-3xl font-bold text-white">{history.totalTasks}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="text-xs uppercase tracking-wider text-slate-400">Last Done Odometer</div>
              <div className="mt-1 text-3xl font-bold text-blue-400">
                {history.lastDoneOdometerKm.toLocaleString()} <span className="text-base font-normal text-slate-400">km</span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="text-xs uppercase tracking-wider text-slate-400">Last Completed</div>
              <div className="mt-1 text-lg font-semibold text-emerald-400">
                {history.lastCompletedAt ? new Date(history.lastCompletedAt).toLocaleString() : 'Never'}
              </div>
            </div>
          </div>

          {history.tasks.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 text-sm text-slate-400">
              No maintenance or inspection records found for this vehicle.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {history.tasks.map((task) => (
                <article key={task.id} className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-semibold capitalize text-white">{task.type}</span>
                      <span className={`rounded-md px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[task.status]}`}>
                        {task.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Scheduled: {new Date(task.scheduledFor).toLocaleString()}
                      {task.completedAt ? ` · Completed: ${new Date(task.completedAt).toLocaleString()}` : ''}
                    </div>
                  </div>
                  {task.odometerKm !== undefined && (
                    <p className="mt-2 text-sm text-slate-300">Odometer: {task.odometerKm.toLocaleString()} km</p>
                  )}
                  {task.notes && <p className="mt-1 text-sm text-slate-400">{task.notes}</p>}
                  {task.checklist?.length > 0 && (
                    <ul className="mt-3 grid gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
                      {task.checklist.map((c, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <span>{c.ok ? '✅' : '⬜'}</span>
                          <span>{c.item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
