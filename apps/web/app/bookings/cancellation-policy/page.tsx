import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Cancellation policy' };

// SSG: static rental rules and cancellation policy with no runtime data fetching.
const RULES = [
  {
    stage: 'Pending',
    summary: 'Free cancellation any time before payment is captured.',
    detail: 'The vehicle reservation is released immediately so other customers can book it.',
  },
  {
    stage: 'Confirmed or Ready',
    summary: 'Free cancellation with an automatic full refund.',
    detail: 'Cancelling a paid booking releases the vehicle and triggers a refund request to Payments.',
  },
  {
    stage: 'Active',
    summary: 'Cannot be cancelled once the trip has started.',
    detail: 'Please return the vehicle to your branch so staff can mark the trip completed.',
  },
  {
    stage: 'Completed',
    summary: 'Trip finished and loyalty points awarded.',
    detail: 'Completed bookings are final and cannot be cancelled.',
  },
];

export default function CancellationPolicyPage() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Rental rules &amp; cancellation policy</h1>
        <p className="mt-2 max-w-2xl opacity-80">
          All prices are calculated in whole Egyptian Pounds (EGP), including Friday/Saturday weekend rates, seasonal
          multipliers, and promo coupons.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {RULES.map((rule) => (
          <div key={rule.stage} className="flex flex-col gap-2 rounded border border-black/10 p-4 dark:border-white/15">
            <h2 className="text-lg font-semibold">{rule.stage}</h2>
            <p className="font-medium">{rule.summary}</p>
            <p className="text-sm opacity-75">{rule.detail}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/search" className="rounded bg-foreground px-4 py-2 text-background">
          Search available cars
        </Link>
        <Link href="/deals" className="rounded border border-black/20 px-4 py-2 dark:border-white/25">
          View active deals
        </Link>
      </div>
    </section>
  );
}
