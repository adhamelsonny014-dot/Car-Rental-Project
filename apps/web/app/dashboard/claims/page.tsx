'use client';

/**
 * Member 5 dashboard (CSR): customers report damage and follow their claims live; staff file fines, review and decide.
 * Client-side because it is private, per-user and changes on every click (no SEO, no caching).
 *
 * Real-time method: HTTP SHORT POLLING. While the open claim is submitted or under_review, the page calls
 * GET /api/claims/:id/status every 10 s (a tiny { status, updatedAt }); when it changes, the full claim is reloaded.
 * Polling stops at approved, rejected or charged.
 */
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, apiPage } from '@/lib/api';
import { FINAL_STATUSES, STATUS_LABEL, egp, type Claim, type ClaimStatus } from '../../insurance/insurance-types';

const POLL_MS = 10_000;
const input = 'rounded border border-black/20 bg-transparent px-3 py-2 dark:border-white/25';
const button = 'rounded bg-foreground px-3 py-1.5 text-background disabled:opacity-60';
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export default function ClaimsDashboard() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';
  const [claims, setClaims] = useState<Claim[]>([]);
  const [filter, setFilter] = useState<ClaimStatus | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(
    () =>
      apiPage<Claim>(`/api/claims?limit=50${filter ? `&status=${filter}` : ''}`).then(
        (r) => setClaims(r.data),
        (e) => setError(errMsg(e)),
      ),
    [filter],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  const opened = (c: Claim) => {
    setOpenId(c.id);
    reload();
  };

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{isStaff ? 'Claims & fines' : 'My claims'}</h1>
      {error && <Alert>{error}</Alert>}

      {isStaff ? <FineForm onCreated={opened} /> : <ReportForm onCreated={opened} />}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">{isStaff ? 'All claims' : 'My claims'} ({claims.length})</h2>
          <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as ClaimStatus | '')} className={input}>
            <option value="">Any status</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        {claims.length === 0 ? (
          <p className="opacity-70">No claims yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="opacity-70">
                <tr>
                  <th className="py-2 pr-3">Filed</th>
                  <th className="pr-3">Type</th>
                  <th className="pr-3">Booking</th>
                  <th className="pr-3">Amount</th>
                  <th className="pr-3">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {claims.map((c) => (
                  <tr key={c.id} className="border-t border-black/10 dark:border-white/15">
                    <td className="py-2 pr-3">{new Date(c.createdAt).toLocaleString()}</td>
                    <td className="pr-3">{c.type === 'damage' ? 'Damage' : `Fine (${c.fineReason})`}</td>
                    <td className="pr-3 font-mono text-xs">{c.bookingId}</td>
                    <td className="pr-3">{c.amount ? egp(c.amount) : '-'}</td>
                    <td className="pr-3"><StatusBadge status={c.status} /></td>
                    <td>
                      <button className="underline" onClick={() => setOpenId(c.id)}>Open</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {openId && <ClaimDetail key={openId} id={openId} isStaff={isStaff} onChanged={reload} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** One claim, kept up to date by short polling until it reaches a final status. Staff see the review actions. */
function ClaimDetail({ id, isStaff, onChanged, onClose }: { id: string; isStaff: boolean; onChanged: () => void; onClose: () => void }) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [polls, setPolls] = useState(0);

  const load = useCallback(() => api<Claim>(`/api/claims/${id}`).then(setClaim, (e) => setError(errMsg(e))), [id]);

  useEffect(() => {
    load();
  }, [load]);

  // The short-polling loop. Re-armed whenever the claim changes; not armed at all once the status is final.
  const status = claim?.status;
  const updatedAt = claim?.updatedAt;
  useEffect(() => {
    if (!status || FINAL_STATUSES.includes(status)) return;
    const timer = setInterval(async () => {
      try {
        const s = await api<{ status: ClaimStatus; updatedAt: string }>(`/api/claims/${id}/status`);
        setLastCheck(new Date());
        setPolls((n) => n + 1);
        if (s.status !== status || s.updatedAt !== updatedAt) {
          await load(); // something changed: fetch the full claim once
          onChanged();
        }
      } catch {
        // a missed poll is fine: the next one comes in 10 s
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id, status, updatedAt, load, onChanged]);

  const act = async (path: string, body?: object) => {
    setBusy(true);
    setError('');
    try {
      setClaim(await api<Claim>(`/api/claims/${id}/${path}`, { method: 'PATCH', body }));
      onChanged();
    } catch (e) {
      setError(errMsg(e));
      await load(); // e.g. approved but the charge failed: show the real state
    } finally {
      setBusy(false);
    }
  };

  if (!claim) return error ? <Alert>{error}</Alert> : <p className="opacity-70">Loading claim…</p>;
  const live = !FINAL_STATUSES.includes(claim.status);

  return (
    <section className="flex flex-col gap-4 rounded border border-black/10 p-4 dark:border-white/15">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">{claim.type === 'damage' ? 'Damage report' : `Traffic fine: ${claim.fineReason}`}</h2>
        <StatusBadge status={claim.status} />
        <button className="ml-auto text-sm underline" onClick={onClose}>Close</button>
      </div>

      <p role="status" aria-live="polite" className="text-sm opacity-70">
        {live
          ? `Live: checking every ${POLL_MS / 1000} s${lastCheck ? ` (last check ${lastCheck.toLocaleTimeString()}, ${polls} so far)` : ''}.`
          : 'Final status: no more checks.'}
      </p>

      <StatusSteps claim={claim} />

      <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="opacity-70">Booking</dt>
        <dd className="font-mono text-xs">{claim.bookingId}</dd>
        <dt className="opacity-70">Description</dt>
        <dd className="whitespace-pre-wrap">{claim.description}</dd>
        {claim.type === 'damage' && (
          <>
            <dt className="opacity-70">Your deductible</dt>
            <dd>{egp(claim.deductible)} (the most you pay)</dd>
          </>
        )}
        {claim.amount > 0 && (
          <>
            <dt className="opacity-70">{claim.type === 'damage' ? 'Assessed damage' : 'Fine'}</dt>
            <dd>{egp(claim.amount)}</dd>
          </>
        )}
        {claim.chargedAmount !== undefined && (
          <>
            <dt className="opacity-70">Charged</dt>
            <dd>{egp(claim.chargedAmount)}</dd>
          </>
        )}
        {claim.decisionNote && (
          <>
            <dt className="opacity-70">Adjuster note</dt>
            <dd>{claim.decisionNote}</dd>
          </>
        )}
      </dl>

      {claim.photoUrls.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {claim.photoUrls.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element -- customer-provided photo URLs from any host
            <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="Claim photo" className="h-24 w-32 rounded object-cover" /></a>
          ))}
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      {isStaff && <StaffActions claim={claim} busy={busy} act={act} />}
    </section>
  );
}

function StaffActions({ claim, busy, act }: { claim: Claim; busy: boolean; act: (path: string, body?: object) => Promise<void> }) {
  const [amount, setAmount] = useState(claim.type === 'traffic_fine' ? String(claim.amount) : '');
  const [note, setNote] = useState('');

  if (claim.status === 'submitted') {
    return <button className={`${button} self-start`} disabled={busy} onClick={() => act('review')}>Start review</button>;
  }
  if (claim.status === 'approved') {
    return <button className={`${button} self-start`} disabled={busy} onClick={() => act('charge')}>Retry charge</button>;
  }
  if (claim.status !== 'under_review') return null;

  const decide = (decision: 'approved' | 'rejected') =>
    act('decision', { decision, ...(amount !== '' && { amount: Number(amount) }), ...(note && { note }) });

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        {claim.type === 'damage' ? 'Assessed damage (EGP)' : 'Fine (EGP)'}
        <input type="number" min={0} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} w-40`} />
      </label>
      <label className="flex flex-1 flex-col gap-1 text-sm">
        Note
        <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={input} />
      </label>
      <button className={button} disabled={busy || (claim.type === 'damage' && amount === '')} onClick={() => decide('approved')}>Approve & charge</button>
      <button className="rounded border border-current px-3 py-1.5 disabled:opacity-60" disabled={busy} onClick={() => decide('rejected')}>Reject</button>
    </div>
  );
}

function ReportForm({ onCreated }: { onCreated: (c: Claim) => void }) {
  const [bookingId, setBookingId] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const photoUrls = photos.split('\n').map((s) => s.trim()).filter(Boolean);
      const c = await api<Claim>('/api/claims', { method: 'POST', body: { bookingId: bookingId.trim(), description, photoUrls } });
      setBookingId('');
      setDescription('');
      setPhotos('');
      onCreated(c);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-3">
      <h2 className="text-xl font-semibold">Report damage</h2>
      <label className="flex flex-col gap-1 text-sm">
        Booking id
        <input required pattern="[0-9a-fA-F]{24}" title="24-character booking id" value={bookingId} onChange={(e) => setBookingId(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        What happened?
        <textarea required minLength={10} maxLength={2000} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Photo links <span className="opacity-60">(optional, one per line)</span>
        <textarea rows={2} value={photos} onChange={(e) => setPhotos(e.target.value)} className={input} />
      </label>
      {error && <Alert>{error}</Alert>}
      <button disabled={busy} className={`${button} self-start`}>{busy ? 'Sending…' : 'Submit claim'}</button>
    </form>
  );
}

function FineForm({ onCreated }: { onCreated: (c: Claim) => void }) {
  const [form, setForm] = useState({ bookingId: '', reason: 'speeding', amount: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const c = await api<Claim>('/api/claims/fines', {
        method: 'POST',
        body: { bookingId: form.bookingId.trim(), reason: form.reason.trim(), amount: Number(form.amount), description: form.description },
      });
      setForm({ bookingId: '', reason: 'speeding', amount: '', description: '' });
      onCreated(c);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">File a traffic fine</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Booking id
          <input required pattern="[0-9a-fA-F]{24}" value={form.bookingId} onChange={set('bookingId')} className={`${input} w-64`} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Reason
          <input required pattern="[a-z0-9_\-]{2,30}" title="lower-case code, e.g. speeding" value={form.reason} onChange={set('reason')} className={`${input} w-36`} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Amount (EGP)
          <input required type="number" min={1} step={1} value={form.amount} onChange={set('amount')} className={`${input} w-32`} />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Details
          <input required minLength={5} value={form.description} onChange={set('description')} className={input} />
        </label>
        <button disabled={busy} className={button}>{busy ? 'Filing…' : 'File fine'}</button>
      </div>
      {error && <Alert>{error}</Alert>}
    </form>
  );
}

const STEPS: ClaimStatus[] = ['submitted', 'under_review', 'approved', 'charged'];

/** submitted -> under_review -> approved -> charged (or rejected), with the time of each step from history. */
function StatusSteps({ claim }: { claim: Claim }) {
  const steps = claim.status === 'rejected' ? (['submitted', 'under_review', 'rejected'] as ClaimStatus[]) : STEPS;
  const at = (s: ClaimStatus) => claim.history.find((h) => h.status === s)?.at;
  return (
    <ol className="flex flex-wrap gap-2 text-sm">
      {steps.map((s) => {
        const time = at(s);
        return (
          <li key={s} className={`rounded px-3 py-1 ${time ? 'bg-foreground text-background' : 'border border-black/15 opacity-60 dark:border-white/20'}`}>
            {STATUS_LABEL[s]}
            {time && <span className="ml-2 opacity-80">{new Date(time).toLocaleTimeString()}</span>}
          </li>
        );
      })}
    </ol>
  );
}

const BADGE: Record<ClaimStatus, string> = {
  submitted: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  under_review: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300',
  approved: 'bg-green-500/15 text-green-700 dark:text-green-300',
  rejected: 'bg-red-500/15 text-red-700 dark:text-red-300',
  charged: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
};

function StatusBadge({ status }: { status: ClaimStatus }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${BADGE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function Alert({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{children}</p>;
}
