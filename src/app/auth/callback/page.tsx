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
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] px-4 text-[#1A1715]">
      <section className="w-full max-w-md rounded-[20px] border border-[#E2DED8] bg-white p-7 text-center shadow-sm">
        {error ? (
          <>
            <h1 className="font-display text-lg font-bold text-[#1A1715]">Mentor sign-in incomplete</h1>
            <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>
            <a href="/" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white">
              Back to Mentor Portal
            </a>
          </>
        ) : (
          <div role="status" aria-live="polite">
            <span className="mx-auto block h-6 w-6 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36]" />
            <h1 className="mt-4 font-display text-lg font-semibold text-[#1A1715]">Connecting mentor session</h1>
            <p className="mt-2 text-sm text-[#5C5650]">Verifying your Prep404 account…</p>
          </div>
        )}
      </section>
    </main>
  );
}
