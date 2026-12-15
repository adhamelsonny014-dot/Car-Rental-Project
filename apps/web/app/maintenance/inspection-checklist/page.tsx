import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Vehicle Inspection Checklist' };

// SSG: static guide rendered once at build time with zero runtime requests.
const CHECKLIST_SECTIONS = [
  {
    category: 'Powertrain & Fluids',
    interval: 'Every 10,000 km or before long rentals',
    items: [
      'Engine oil level, viscosity, and filter seal',
      'Coolant reservoir level and radiator hoses',
      'Brake fluid moisture and reservoir level',
      'Transmission and power steering fluid check',
    ],
  },
  {
    category: 'Tires, Brakes & Suspension',
    interval: 'Every turnaround & 10,000 km inspection',
    items: [
      'Tire tread depth (>= 3 mm) and sidewall integrity',
      'Cold tire pressure (including spare tire)',
      'Brake pad thickness and rotor wear',
      'Shock absorbers, alignment, and wheel lug torque',
    ],
  },
  {
    category: 'Electrical & Safety Equipment',
    interval: 'Every turnaround',
    items: [
      'Battery health and alternator charging voltage',
      'Headlights, brake lights, indicators, and hazard lights',
      'Windshield wipers, washer fluid, and horn',
      'First-aid kit, warning triangle, and fire extinguisher',
    ],
  },
  {
    category: 'Telemetry & Cabin Readiness',
    interval: 'Continuous & pre-dispatch',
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
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Standard Vehicle Inspection Checklist</h1>
          <p className="mt-1 max-w-2xl opacity-80">
            Every vehicle in our fleet goes through this 16-point inspection every 10,000 km or whenever a maintenance
            task is opened.
          </p>
        </div>
        <Link href="/fleet-health" className="rounded border border-current px-3 py-1.5 text-sm hover:bg-black/5 dark:hover:bg-white/10">
          View fleet health
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CHECKLIST_SECTIONS.map((section) => (
          <div key={section.category} className="flex flex-col gap-3 rounded border border-black/10 p-5 dark:border-white/15">
            <div>
              <h2 className="text-xl font-semibold">{section.category}</h2>
              <p className="text-xs opacity-70">{section.interval}</p>
            </div>
            <ul className="flex flex-col gap-2 text-sm">
              {section.items.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border border-current text-center text-xs leading-4">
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
