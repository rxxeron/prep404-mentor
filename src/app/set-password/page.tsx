'use client';

import { FormEvent, useEffect, useState } from 'react';
import { establishSessionFromLink } from '../../lib/set-password';
import { getSupabaseBrowserClient } from '../../lib/supabase-client';

let initPromise: Promise<{ ok: true } | { ok: false; message: string }> | null = null;

function initLinkSession(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (initPromise) return initPromise;
  const supabase = getSupabaseBrowserClient();
  const clearUrl = () => {
    if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };
  const promise = establishSessionFromLink(supabase.auth, window.location, clearUrl);
  initPromise = promise;
  return promise;
}

export default function SetPasswordPage() {
  const [status, setStatus] = useState<'verifying' | 'ready' | 'invalid'>('verifying');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void initLinkSession().then((res) => {
      if (!active) return;
      if (res.ok) {
        setStatus('ready');
      } else {
        setLinkError(res.message);
        setStatus('invalid');
      }
    });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', window.location.pathname);
        window.location.replace('/');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save your new password. Ask your admin for a new link.');
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] px-4 py-10 text-[#1A1715]">
      <section className="w-full max-w-md space-y-5 rounded-[20px] border border-[#E2DED8] bg-white p-8 shadow-sm">
        <div className="space-y-2 text-center">
          <img src="/prep404_horizontal_transparent.png" alt="Prep404" className="mx-auto h-10 w-auto object-contain" />
          <span className="inline-flex items-center rounded-full bg-[#2E1426] px-3 py-1 text-[11px] font-bold text-white">
            Mentor Portal
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Set your password</h1>
        </div>

        {status === 'verifying' && (
          <div role="status" aria-live="polite" className="py-6 text-center text-sm text-[#5C5650]">
            Verifying your link…
          </div>
        )}

        {status === 'invalid' && (
          <div className="space-y-4 text-center">
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {linkError}
            </p>
            <a
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#E85D14]"
            >
              Return to Mentor sign-in
            </a>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs leading-relaxed text-[#5C5650]">
              Choose a password for your Prep404 account. You will open the Mentor Portal right after saving.
            </p>
            <label className="block text-xs font-semibold text-[#5C5650]">
              New password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#5C5650]">
              Confirm password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]"
              />
            </label>
            {formError && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-12 w-full rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white transition hover:bg-[#E85D14] disabled:opacity-60"
            >
              {saving ? 'Saving password…' : 'Save password and open Mentor Portal'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
