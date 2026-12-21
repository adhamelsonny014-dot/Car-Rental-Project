'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from './auth-provider';

/** Login and signup share this form. After success it goes to ?next= (same site only) or /dashboard. */
export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const [name, email, password] = ['name', 'email', 'password'].map((k) => String(f.get(k) ?? ''));
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password);
      const next = new URLSearchParams(window.location.search).get('next') ?? '';
      router.push(next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(false);
    }
  }

  const input = 'w-full rounded-lg border border-line bg-surface px-3 py-2';
  return (
    <form onSubmit={onSubmit} className="mx-auto mt-6 flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">{mode === 'login' ? 'Log in' : 'Create an account'}</h1>
      {mode === 'signup' && (
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input name="name" required minLength={2} maxLength={100} autoComplete="name" className={input} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input name="email" type="email" required autoComplete="email" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={mode === 'signup' ? 8 : undefined}
          maxLength={72}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          className={input}
        />
        {mode === 'signup' && <span className="text-muted">At least 8 characters.</span>}
      </label>
      {error && (
        <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <button disabled={busy} className="rounded-lg bg-accent px-4 py-2.5 font-medium text-white hover:opacity-90">
        {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
      </button>
      <p className="text-sm">
        {mode === 'login' ? (
          <>No account? <Link href="/signup" className="font-medium text-accent-text hover:underline">Sign up</Link></>
        ) : (
          <>Already registered? <Link href="/login" className="font-medium text-accent-text hover:underline">Log in</Link></>
        )}
      </p>
    </form>
  );
}
