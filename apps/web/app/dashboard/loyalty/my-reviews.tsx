'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, apiPage } from '@/lib/api';
import { Stars } from '@/app/reviews/stars';
import { dateLabel, type Review } from '@/app/reviews/review-types';

/** Customer side of Reviews: write a review for a finished trip, and see the ones already written. */
export function MyReviews() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [bookingId, setBookingId] = useState('');
  const [carRating, setCarRating] = useState(5);
  const [branchRating, setBranchRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const fetchMine = () => apiPage<Review>('/api/reviews/mine?limit=50').then((r) => r.data);
  useEffect(() => {
    fetchMine().then(setReviews, () => {}); // if this fails the form below still works
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api('/api/reviews', { method: 'POST', body: { bookingId: bookingId.trim(), carRating, branchRating, comment } });
      setMessage({ ok: true, text: 'Thank you! Your review is published.' });
      setBookingId('');
      setComment('');
      setReviews(await fetchMine());
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not save the review' });
    } finally {
      setBusy(false);
    }
  }

  const select = 'rounded border border-black/20 bg-transparent px-3 py-2 dark:border-white/25';
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">Reviews</h2>

      <form onSubmit={submit} className="flex max-w-xl flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15">
        <h3 className="font-medium">Review a finished trip</h3>
        <label className="flex flex-col gap-1 text-sm">
          Booking id
          <input value={bookingId} onChange={(e) => setBookingId(e.target.value)} required pattern="[0-9a-fA-F]{24}" title="the 24-character id of a completed booking" placeholder="6750f0c2a1b2c3d4e5f60718" className={select} />
        </label>
        <div className="flex gap-4">
          <label className="flex flex-col gap-1 text-sm">
            Car
            <select value={carRating} onChange={(e) => setCarRating(Number(e.target.value))} className={select}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} ★</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Branch
            <select value={branchRating} onChange={(e) => setBranchRating(Number(e.target.value))} className={select}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} ★</option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Comment (optional)
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} className={select} />
        </label>
        <button disabled={busy} className="self-start rounded bg-foreground px-4 py-2 text-background disabled:opacity-50">
          {busy ? 'Saving…' : 'Send review'}
        </button>
        {message && (
          <p role="status" className={message.ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>
            {message.text}
          </p>
        )}
      </form>

      {reviews.length > 0 && (
        <ul className="flex max-w-xl flex-col gap-2">
          {reviews.map((r) => (
            <li key={r.id} className="rounded border border-black/10 p-3 text-sm dark:border-white/15">
              <div className="flex flex-wrap gap-x-4">
                <span>Car <Stars value={r.carRating} /></span>
                <span>Branch <Stars value={r.branchRating} /></span>
                <span className="opacity-60">{dateLabel(r.createdAt)}</span>
              </div>
              {r.comment && <p className="mt-1">{r.comment}</p>}
              <Link href={`/reviews/cars/${r.vehicleId}`} className="mt-1 inline-block underline">
                See the car&apos;s reviews
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
