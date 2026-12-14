'use client';

import { useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '../../../lib/supabase-client';

export default function MentorAuthCallbackPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.has('error')) {
        throw new Error('Google sign-in was cancelled or could not be completed.');
      }
      const code = params.get('code');
      if (!code) throw new Error('Missing sign-in authorization code.');
      const supabase = getSupabaseBrowserClient();
      const { data, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
      if (exErr) throw exErr;
      if (!data.session?.access_token) throw new Error('Verified session was not returned.');
      window.location.replace('/');
    })().catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Sign-in failed.');
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1F2937] p-7 text-center shadow-2xl">
        {error ? (
          <>
            <h1 className="text-lg font-bold text-white">Mentor sign-in incomplete</h1>
            <p role="alert" className="mt-2 text-sm text-rose-200">{error}</p>
            <a href="/" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white">
              Back to Mentor Portal
            </a>
          </>
        ) : (
          <div role="status" aria-live="polite">
            <span className="mx-auto block h-6 w-6 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36]" />
            <h1 className="mt-4 text-lg font-semibold text-white">Connecting mentor session</h1>
            <p className="mt-2 text-sm text-slate-400">Verifying your Prep404 account…</p>
          </div>
        )}
      </section>
    </main>
  );
}
