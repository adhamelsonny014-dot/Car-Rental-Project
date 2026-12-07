'use client';

import { useAuth } from '@/components/auth-provider';

export default function DashboardHome() {
  const { user } = useAuth(); // the dashboard layout only renders this once user is loaded
  if (!user) return null;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
      <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="opacity-70">Email</dt>
        <dd>{user.email}</dd>
        <dt className="opacity-70">Role</dt>
        <dd>{user.role}</dd>
      </dl>
      <p className="text-sm opacity-70">Pick a section on the left.</p>
    </section>
  );
}
