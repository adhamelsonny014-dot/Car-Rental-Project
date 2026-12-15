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
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Service History</h1>
          <p className="mt-1 text-sm opacity-75">Vehicle ID: {vehicleId}</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href={`/cars/${vehicleId}`} className="rounded border border-current px-3 py-1.5">
            Car details
          </Link>
          <Link href="/fleet-health" className="rounded border border-current px-3 py-1.5">
            Fleet health
          </Link>
        </div>
      </div>

      {error && (
        <p className="rounded border border-red-500/40 bg-red-500/10 p-4 text-sm">{error}</p>
      )}

      {history && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded border border-black/10 p-4 dark:border-white/15">
              <div className="text-xs uppercase opacity-70">Total Service Records</div>
              <div className="mt-1 text-2xl font-semibold">{history.totalTasks}</div>
            </div>
            <div className="rounded border border-black/10 p-4 dark:border-white/15">
              <div className="text-xs uppercase opacity-70">Last Done Odometer</div>
              <div className="mt-1 text-2xl font-semibold">{history.lastDoneOdometerKm.toLocaleString()} km</div>
            </div>
            <div className="rounded border border-black/10 p-4 dark:border-white/15">
              <div className="text-xs uppercase opacity-70">Last Completed</div>
              <div className="mt-1 text-lg font-semibold">
                {history.lastCompletedAt ? new Date(history.lastCompletedAt).toLocaleString() : 'Never'}
              </div>
            </div>
          </div>

          {history.tasks.length === 0 ? (
            <p className="rounded border border-black/10 p-5 text-sm opacity-75 dark:border-white/15">
              No maintenance or inspection records found for this vehicle.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {history.tasks.map((task) => (
                <article key={task.id} className="rounded border border-black/10 p-5 dark:border-white/15">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-semibold capitalize">{task.type}</span>
                      <span className="rounded bg-black/10 px-2 py-0.5 text-xs font-medium dark:bg-white/15">
                        {task.status}
                      </span>
                    </div>
                    <div className="text-xs opacity-70">
                      Scheduled: {new Date(task.scheduledFor).toLocaleString()}
                      {task.completedAt ? ` · Completed: ${new Date(task.completedAt).toLocaleString()}` : ''}
                    </div>
                  </div>
                  {task.odometerKm !== undefined && (
                    <p className="mt-2 text-sm opacity-80">Odometer: {task.odometerKm.toLocaleString()} km</p>
                  )}
                  {task.notes && <p className="mt-1 text-sm">{task.notes}</p>}
                  {task.checklist?.length > 0 && (
                    <ul className="mt-3 grid gap-1 text-xs sm:grid-cols-2">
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
