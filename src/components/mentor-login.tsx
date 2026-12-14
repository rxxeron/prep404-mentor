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
    <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 py-10 text-slate-100">
      <section className="w-full max-w-md space-y-5 rounded-3xl border border-white/10 bg-[#1F2937] p-8 shadow-2xl">
        <div className="space-y-1.5 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-3 py-1 text-xs font-bold text-[#FF7A36]">
            Prep404 Mentor Portal
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white">Guide students live</h1>
          <p className="text-xs text-slate-400">Sign in to connect to active learner doubt sessions or apply as a verified Prep404 mentor.</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogle()}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white px-4 text-sm font-bold text-slate-900 transition hover:bg-slate-100 disabled:opacity-60"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-white/10" />
          <span>or email &amp; password</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-300">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mentor@example.com"
              className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-300">
            Password
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]"
            />
          </label>

          {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
          {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-60"
          >
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In to Mentor Portal' : 'Create Mentor Account'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400">
          <button
            type="button"
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setNotice(null); }}
            className="font-semibold text-[#FF7A36] hover:underline"
          >
            {mode === 'signin' ? 'Need an account? Sign up' : 'Already registered? Sign in'}
          </button>
        </div>
      </section>
    </main>
  );
};
