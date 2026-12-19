import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Coverage guide' };

// SSG: fixed text, no data at request time, so Next.js renders this page once at build and serves the same HTML to everyone.
// The deductibles match claims-service (src/claims/rules.ts: DEDUCTIBLE).
const COVER = [
  { level: 'Basic (included)', code: null, pay: '10,000 EGP', covers: 'Third-party liability required by Egyptian law. Damage to the rental car is yours up to the deductible.' },
  { level: 'CDW', code: 'CDW', pay: '3,000 EGP', covers: 'Collision Damage Waiver: lowers what you pay for damage to the car, theft included.' },
  { level: 'SCDW', code: 'SCDW', pay: '0 EGP', covers: 'Super CDW: full cover, you pay nothing for damage to the car. Replaces CDW (choose one).' },
];

const EXTRAS = [
  { name: 'Child seat', text: 'For children 9-36 kg, fitted and checked before pickup.' },
  { name: 'GPS navigation', text: 'Portable GPS with up-to-date Egypt maps.' },
  { name: 'Additional driver', text: 'A second licensed driver, covered exactly like the main driver.' },
];

const NOT_COVERED = [
  'Traffic fines and speed-camera tickets: always charged in full to the renter.',
  'Damage from driving off-road, under the influence, or by a driver not on the booking.',
  'Lost keys, wrong fuel, and personal belongings left in the car.',
];

export default function CoverageGuidePage() {
  return (
    <article className="flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">Coverage guide</h1>
        <p className="opacity-80">What each insurance option covers, and how much you pay if the car is damaged.</p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Damage cover</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="opacity-70">
              <tr>
                <th className="py-2 pr-4">Option</th>
                <th className="pr-4">Most you pay for damage</th>
                <th>What it covers</th>
              </tr>
            </thead>
            <tbody>
              {COVER.map((c) => (
                <tr key={c.level} className="border-t border-black/10 align-top dark:border-white/15">
                  <td className="py-2 pr-4 font-medium">{c.level}</td>
                  <td className="pr-4">{c.pay}</td>
                  <td>{c.covers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm opacity-70">
          Example: 4,500 EGP of damage costs you 4,500 EGP with basic cover, 3,000 EGP with CDW and nothing with SCDW.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Extras</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {EXTRAS.map((e) => (
            <li key={e.name}>
              <span className="font-medium">{e.name}:</span> {e.text}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Not covered</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {NOT_COVERED.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">If something happens</h2>
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          <li>Make sure everyone is safe and call the police for any accident with another vehicle.</li>
          <li>Take photos of the damage and the scene.</li>
          <li>
            Report it in <Link href="/dashboard/claims" className="underline">your claims</Link>: our adjusters review it and you can follow the status live.
          </li>
        </ol>
      </section>

      <p className="flex gap-4">
        <Link href="/insurance/plans" className="underline">See prices</Link>
        <Link href="/insurance/quote" className="underline">Get a quote</Link>
      </p>
    </article>
  );
}
