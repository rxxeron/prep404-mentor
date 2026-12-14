'use client';

import React, { useState } from 'react';
import { getSupabaseBrowserClient } from '../lib/supabase-client';

interface MentorLoginProps {
  onSignedIn: () => Promise<void>;
}

export const MentorLogin: React.FC<MentorLoginProps> = ({ onSignedIn }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === 'signin') {
        const { error: signErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (signErr) throw signErr;
        await onSignedIn();
      } else {
        const { data, error: upErr } = await supabase.auth.signUp({ email: email.trim(), password });
        if (upErr) throw upErr;
        if (data.session) await onSignedIn();
        else setNotice('Check your email for a confirmation link, then sign in here to submit your mentor application.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] px-4 py-10 text-[#1A1715]">
      <section className="w-full max-w-md space-y-5 rounded-[20px] border border-[#E2DED8] bg-white p-8 shadow-sm">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex flex-col items-center gap-2">
            <img src="/prep404_horizontal_transparent.png" alt="Prep404" className="h-11 w-auto object-contain" />
            <span className="inline-flex items-center rounded-full bg-[#2E1426] px-3 py-1 text-[11px] font-bold text-white">
              Mentor Portal
            </span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Guide students live</h1>
          <p className="text-xs text-[#5C5650]">Sign in to connect to active learner doubt sessions or apply as a verified mentor.</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogle()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#CBC5BD] bg-white px-4 text-sm font-bold text-[#1A1715] transition hover:bg-[#F7F5F2] disabled:opacity-60"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-[#7A736B]">
          <span className="h-px flex-1 bg-[#E2DED8]" />
          <span>or email &amp; password</span>
          <span className="h-px flex-1 bg-[#E2DED8]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-xs font-semibold text-[#5C5650]">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="mentor@example.com" className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Password
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          {notice && <p className="rounded-xl border border-emerald-200 bg-[#EFFCF9] px-3 py-2 text-xs text-[#115E59]">{notice}</p>}

          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white transition hover:bg-[#E85D14] disabled:opacity-60">
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In to Mentor Portal' : 'Create Mentor Account'}
          </button>
        </form>

        <div className="text-center text-xs text-[#5C5650]">
          <button type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setNotice(null); }} className="font-bold text-[#C2410C] hover:underline">
            {mode === 'signin' ? 'Need an account? Sign up' : 'Already registered? Sign in'}
          </button>
        </div>
      </section>
    </main>
  );
};
