import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Vehicle Inspection Checklist' };

// SSG: static 16-point inspection guide rendered once at build time.
const CHECKLIST_SECTIONS = [
  {
    code: '01',
    category: 'Powertrain & Fluids',
    interval: 'Every 10,000 km or before long rentals',
    badge: 'Engine',
    items: [
      'Engine oil level, viscosity, and filter seal',
      'Coolant reservoir level and radiator hoses',
      'Brake fluid moisture and reservoir level',
      'Transmission and power steering fluid check',
    ],
  },
  {
    code: '02',
    category: 'Tires, Brakes & Suspension',
    interval: 'Every turnaround & 10,000 km inspection',
    badge: 'Chassis',
    items: [
      'Tire tread depth (>= 3 mm) and sidewall integrity',
      'Cold tire pressure (including spare tire)',
      'Brake pad thickness and rotor wear',
      'Shock absorbers, alignment, and wheel lug torque',
    ],
  },
  {
    code: '03',
    category: 'Electrical & Safety Equipment',
    interval: 'Every turnaround',
    badge: 'Safety',
    items: [
      'Battery health and alternator charging voltage',
      'Headlights, brake lights, indicators, and hazard lights',
      'Windshield wipers, washer fluid, and horn',
      'First-aid kit, warning triangle, and fire extinguisher',
    ],
  },
  {
    code: '04',
    category: 'Telemetry & Cabin Readiness',
    interval: 'Continuous & pre-dispatch',
    badge: 'Telemetry',
    items: [
      'GPS tracker heartbeat and odometer sync',
      'Fuel sensor calibration and dashboard warning lights',
      'Air conditioning cooling performance',
      'Interior sanitization and seat-belt latch test',
    ],
  },
];

export default function InspectionChecklistPage() {
  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-slate-950 p-6 text-slate-100 shadow-xl ring-1 ring-slate-800 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <span className="inline-block rounded-full bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-400">
            16-Point Safety Standard
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Standard Vehicle Inspection Checklist</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Every vehicle in our fleet goes through this 16-point inspection every 10,000 km or whenever a maintenance
            task is opened.
          </p>
        </div>
        <Link
          href="/fleet-health"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500"
        >
          View Fleet Health
        </Link>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {CHECKLIST_SECTIONS.map((section) => (
          <div
            key={section.category}
            className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/90 p-5 shadow-md transition hover:border-slate-700"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-blue-400">SECTION {section.code}</div>
                <h2 className="mt-0.5 text-xl font-semibold text-white">{section.category}</h2>
                <p className="text-xs text-slate-400">{section.interval}</p>
              </div>
              <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300">
                {section.badge}
              </span>
            </div>
            <ul className="flex flex-col gap-2.5 text-sm text-slate-300">
              {section.items.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-emerald-500/20 text-[10px] font-bold text-emerald-400"
                  >
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
