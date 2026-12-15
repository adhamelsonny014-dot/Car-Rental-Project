'use client';

/**
 * Member 4 CSR Dashboard: Staff maintenance & inspection task management.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, apiPage } from '@/lib/api';

type TaskType = 'oil' | 'tires' | 'inspection' | 'repair';
type TaskStatus = 'scheduled' | 'in_progress' | 'done';

interface MaintenanceTask {
  id: string;
  vehicleId: string;
  type: TaskType;
  status: TaskStatus;
  scheduledFor: string;
  checklist: { item: string; ok: boolean }[];
  notes?: string;
  odometerKm?: number;
  completedAt?: string;
}

const inputCls =
  'rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none';
const btnCls =
  'rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-50';

const STATUS_BADGE: Record<TaskStatus, string> = {
  scheduled: 'bg-blue-500/15 text-blue-400',
  in_progress: 'bg-amber-500/15 text-amber-400',
  done: 'bg-emerald-500/15 text-emerald-400',
};

export default function MaintenanceDashboardPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [vehicleFilter, setVehicleFilter] = useState<string>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [vehicleId, setVehicleId] = useState('');
  const [type, setType] = useState<TaskType>('inspection');
  const [scheduledFor, setScheduledFor] = useState(() => new Date().toISOString().slice(0, 16));
  const [odometerKm, setOdometerKm] = useState('');
  const [notes, setNotes] = useState('');

  const loadTasks = useCallback(async () => {
    if (!isStaff) return;
    const params = new URLSearchParams({ limit: '50' });
    if (statusFilter) params.set('status', statusFilter);
    if (vehicleFilter.trim()) params.set('vehicleId', vehicleFilter.trim());
    const res = await apiPage<MaintenanceTask>(`/api/maintenance/tasks?${params.toString()}`);
    setTasks(res.data);
  }, [isStaff, statusFilter, vehicleFilter]);

  useEffect(() => {
    loadTasks().catch((e) => setError(e.message));
  }, [loadTasks]);

  if (!isStaff) {
    return (
      <section className="rounded-2xl bg-slate-950 p-6 text-slate-100 ring-1 ring-slate-800">
        <h1 className="text-2xl font-bold">Maintenance</h1>
        <p className="mt-2 text-sm text-slate-400">Staff or admin role is required to manage maintenance tasks.</p>
      </section>
    );
  }

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await loadTasks();
    } catch (e: any) {
      setError(e?.message ?? 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() =>
      api('/api/maintenance/tasks', {
        method: 'POST',
        body: {
          vehicleId: vehicleId.trim(),
          type,
          scheduledFor: new Date(scheduledFor).toISOString(),
          ...(odometerKm ? { odometerKm: Number(odometerKm) } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      }),
    );
  };

  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-slate-950 p-6 text-slate-100 shadow-xl ring-1 ring-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white">Maintenance & Inspection Control</h1>
          <p className="mt-1 text-sm text-slate-400">
            Starting a task sets the vehicle to <code className="text-amber-400">maintenance</code> in Fleet; completing
            it sets it back to <code className="text-emerald-400">available</code>.
          </p>
        </div>
        <Link
          href="/dashboard/fleet-map"
          className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
        >
          Open Live Fleet Map
        </Link>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
      )}

      <form
        onSubmit={handleCreate}
        className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          className={inputCls}
          placeholder="Vehicle ObjectId"
          value={vehicleId}
          onChange={(e) => setVehicleId(e.target.value)}
          required
        />
        <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as TaskType)}>
          <option value="inspection">inspection</option>
          <option value="oil">oil</option>
          <option value="tires">tires</option>
          <option value="repair">repair</option>
        </select>
        <input
          className={inputCls}
          type="datetime-local"
          value={scheduledFor}
          onChange={(e) => setScheduledFor(e.target.value)}
          required
        />
        <input
          className={inputCls}
          type="number"
          min={0}
          placeholder="Odometer (km)"
          value={odometerKm}
          onChange={(e) => setOdometerKm(e.target.value)}
        />
        <div className="flex gap-2">
          <input
            className={`${inputCls} min-w-0 flex-1`}
            placeholder="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button type="submit" disabled={busy} className={btnCls}>
            Schedule
          </button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="scheduled">scheduled</option>
          <option value="in_progress">in_progress</option>
          <option value="done">done</option>
        </select>
        <input
          className={inputCls}
          placeholder="Filter by vehicleId"
          value={vehicleFilter}
          onChange={(e) => setVehicleFilter(e.target.value)}
        />
        <button
          type="button"
          onClick={() => loadTasks()}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800"
        >
          Refresh
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/90">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="p-3.5">Vehicle</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Scheduled</th>
              <th className="p-3.5">Odometer</th>
              <th className="p-3.5">Notes</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400">
                  No maintenance tasks found.
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id} className="transition hover:bg-slate-800/50">
                  <td className="p-3.5 font-mono text-xs">
                    <Link href={`/service-history/${t.vehicleId}`} className="text-blue-400 hover:underline">
                      {t.vehicleId}
                    </Link>
                  </td>
                  <td className="p-3.5 capitalize text-slate-200">{t.type}</td>
                  <td className="p-3.5">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[t.status]}`}>
                      {t.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-300">{new Date(t.scheduledFor).toLocaleString()}</td>
                  <td className="p-3.5 text-slate-300">
                    {t.odometerKm !== undefined ? `${t.odometerKm.toLocaleString()} km` : '—'}
                  </td>
                  <td className="max-w-xs truncate p-3.5 text-slate-400">{t.notes ?? '—'}</td>
                  <td className="p-3.5 text-right">
                    <div className="flex justify-end gap-2">
                      {t.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runAction(() => api(`/api/maintenance/tasks/${t.id}/start`, { method: 'PATCH' }))}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
                        >
                          Start
                        </button>
                      )}
                      {t.status === 'in_progress' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(() => api(`/api/maintenance/tasks/${t.id}/complete`, { method: 'PATCH', body: {} }))
                          }
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
