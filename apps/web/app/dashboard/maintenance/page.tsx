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

const inputCls = 'rounded border border-black/20 bg-transparent px-2.5 py-1.5 text-sm dark:border-white/25';
const btnCls = 'rounded bg-foreground px-3 py-1.5 text-sm text-background disabled:opacity-50';

export default function MaintenanceDashboardPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [vehicleFilter, setVehicleFilter] = useState<string>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Create form state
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
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Maintenance</h1>
        <p className="opacity-75">Staff or admin role is required to manage maintenance tasks.</p>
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
    <section className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Maintenance & Inspection Tasks</h1>
          <p className="text-sm opacity-75">
            Starting a task sets the vehicle to <code>maintenance</code> in Fleet; completing it sets it back to{' '}
            <code>available</code>.
          </p>
        </div>
        <Link href="/dashboard/fleet-map" className="rounded border border-current px-3 py-1.5 text-sm">
          Open Live Fleet Map
        </Link>
      </div>

      {error && <p className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm">{error}</p>}

      <form onSubmit={handleCreate} className="grid gap-3 rounded border border-black/10 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-white/15">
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
        <button type="button" onClick={() => loadTasks()} className="rounded border border-current px-3 py-1.5 text-sm">
          Refresh
        </button>
      </div>

      <div className="overflow-x-auto rounded border border-black/10 dark:border-white/15">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-black/10 bg-black/5 dark:border-white/15 dark:bg-white/5">
            <tr>
              <th className="p-3">Vehicle</th>
              <th className="p-3">Type</th>
              <th className="p-3">Status</th>
              <th className="p-3">Scheduled</th>
              <th className="p-3">Odometer</th>
              <th className="p-3">Notes</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10 dark:divide-white/15">
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center opacity-70">
                  No maintenance tasks found.
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id}>
                  <td className="p-3 font-mono text-xs">
                    <Link href={`/service-history/${t.vehicleId}`} className="underline">
                      {t.vehicleId}
                    </Link>
                  </td>
                  <td className="p-3 capitalize">{t.type}</td>
                  <td className="p-3">
                    <span className="rounded bg-black/10 px-2 py-0.5 text-xs dark:bg-white/15">{t.status}</span>
                  </td>
                  <td className="p-3">{new Date(t.scheduledFor).toLocaleString()}</td>
                  <td className="p-3">{t.odometerKm !== undefined ? `${t.odometerKm.toLocaleString()} km` : '—'}</td>
                  <td className="p-3 max-w-xs truncate">{t.notes ?? '—'}</td>
                  <td className="p-3 text-right">
                    <div className="flex justify-end gap-2">
                      {t.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runAction(() => api(`/api/maintenance/tasks/${t.id}/start`, { method: 'PATCH' }))}
                          className={btnCls}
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
                          className={btnCls}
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
