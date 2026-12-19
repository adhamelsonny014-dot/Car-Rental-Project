import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'How the loyalty program works' };

// SSG: nothing here depends on a request or on the backend, so Next.js renders this page once at build time
// and serves the same HTML to everyone. Keep these numbers in step with services/loyalty-service/src/loyalty/tiers.ts.
const TIERS = [
  { name: 'Bronze', from: '0', note: 'Everyone starts here', rewards: ['Points on every completed, paid trip', 'Your points and history in the dashboard'] },
  { name: 'Silver', from: '500', note: 'After 500 points', rewards: ['Everything in Bronze', 'Silver member badge on your dashboard', 'Early notice of new cars'] },
  { name: 'Gold', from: '1,500', note: 'After 1,500 points', rewards: ['Everything in Silver', 'Gold member badge on your dashboard', 'First pick of new cars when they are added'] },
];

export default function HowItWorksPage() {
  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">Loyalty program</h1>
        <p className="max-w-2xl opacity-80">Every finished trip earns points. Collect enough points and you move up a tier.</p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">How you earn points</h2>
        <ul className="max-w-2xl list-disc pl-5">
          <li>
            <strong>1 point for every 10 EGP</strong> of your trip total, rounded down. A 3,600 EGP trip earns 360 points; a 1,999 EGP trip earns 199.
          </li>
          <li>Points are added once the trip is <strong>completed</strong> and its payment has been <strong>captured</strong>.</li>
          <li>Each trip is counted <strong>once</strong>. Cancelled or refunded trips earn nothing.</li>
          <li>
            You see your points the moment they arrive: keep your{' '}
            <Link href="/dashboard/loyalty" className="underline">
              loyalty dashboard
            </Link>{' '}
            open and a banner appears right after checkout, with another when you reach a new tier.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Tiers and rewards</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {TIERS.map((t) => (
            <div key={t.name} className="flex flex-col gap-2 rounded border border-black/10 p-4 dark:border-white/15">
              <h3 className="text-lg font-semibold">{t.name}</h3>
              <p className="text-2xl font-semibold">
                {t.from} <span className="text-sm font-normal opacity-70">points</span>
              </p>
              <p className="text-sm opacity-70">{t.note}</p>
              <ul className="list-disc pl-5 text-sm">
                {t.rewards.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">Reviews</h2>
        <p className="max-w-2xl">
          After a trip you can rate the car and the branch from 1 to 5 stars, once per trip. See what other renters say on the{' '}
          <Link href="/reviews/top" className="underline">
            top rated
          </Link>{' '}
          page.
        </p>
      </section>
    </article>
  );
}
