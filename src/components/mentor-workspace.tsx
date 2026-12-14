'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  formatRelativeTime,
  MentorApi,
  type MentorMessage,
  type MentorRequestItem,
  type MentorStats,
} from '../lib/mentor-api';

interface MentorWorkspaceProps {
  token: string;
  displayName: string;
  email: string;
  onSignOut: () => Promise<void>;
}

const VIEWS = [
  { id: 'open', label: 'Open Queue', status: 'open', mine: false },
  { id: 'mine', label: 'My Active Sessions', status: 'claimed', mine: true },
  { id: 'answered', label: 'Answered', status: 'answered', mine: false },
  { id: 'closed', label: 'Closed', status: 'closed', mine: false },
  { id: 'all', label: 'All', status: 'all', mine: false },
] as const;

const STATUS_BADGE: Record<MentorRequestItem['status'], string> = {
  open: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  claimed: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  answered: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  closed: 'border-white/10 bg-white/[0.04] text-slate-300',
};

export const MentorWorkspace: React.FC<MentorWorkspaceProps> = ({
  token,
  displayName,
  email,
  onSignOut,
}) => {
  const [viewId, setViewId] = useState<(typeof VIEWS)[number]['id']>('open');
  const [requests, setRequests] = useState<MentorRequestItem[]>([]);
  const [stats, setStats] = useState<MentorStats | null>(null);
  const [selected, setSelected] = useState<MentorRequestItem | null>(null);
  const [messages, setMessages] = useState<MentorMessage[]>([]);
  const [liveSync, setLiveSync] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentView = VIEWS.find((v) => v.id === viewId) ?? VIEWS[0];

  const loadQueue = useCallback(async () => {
    try {
      const res = await MentorApi.listRequests(token, { status: currentView.status, mine: currentView.mine });
      setRequests(res.items);
      setStats(res.stats);
      setSelected((prev) => (prev ? res.items.find((x) => x.id === prev.id) ?? prev : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load mentor queue.');
    }
  }, [token, currentView.status, currentView.mine]);

  const loadThread = useCallback(
    async (requestId: string) => {
      try {
        const res = await MentorApi.getMessages(token, requestId);
        setMessages(res.messages);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load session conversation.');
      }
    },
    [token],
  );

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!liveSync) return;
    const timer = window.setInterval(() => {
      void loadQueue();
      if (selected && selected.status !== 'closed') {
        void loadThread(selected.id);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [liveSync, loadQueue, loadThread, selected]);

  const openSession = async (reqItem: MentorRequestItem) => {
    setSelected(reqItem);
    setDraft('');
    setMessages([]);
    setError(null);
    await loadThread(reqItem.id);
  };

  const act = async (action: 'claim' | 'reply' | 'close') => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      if (action === 'claim') {
        await MentorApi.claimRequest(token, selected.id);
        setSelected({ ...selected, status: 'claimed' });
      } else if (action === 'reply') {
        await MentorApi.replyToRequest(token, selected.id, draft.trim());
        setDraft('');
        setSelected({ ...selected, status: 'answered' });
      } else {
        await MentorApi.closeRequest(token, selected.id);
        setSelected({ ...selected, status: 'closed' });
      }
      await loadQueue();
      await loadThread(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} session.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-white/10 bg-[#111827]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#FF7A36] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">Mentor Portal</span>
              <span className="text-xs text-slate-400">mentor.prep404.app</span>
            </div>
            <h1 className="mt-1 font-display text-xl font-extrabold text-white">Welcome, {displayName || email}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200">
              <input type="checkbox" checked={liveSync} onChange={(e) => setLiveSync(e.target.checked)} />
              <span>{liveSync ? 'Live Session Auto-Sync (5s)' : 'Auto-Sync Paused'}</span>
            </label>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-300 hover:bg-white/5"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        {stats && (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Waiting Learners', stats.open],
              ['Active Sessions', stats.claimed],
              ['Answered', stats.answered],
              ['Average Rating', stats.avg_rating != null ? `${stats.avg_rating} ★` : '—'],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-white/[0.08] bg-[#1F2937] px-4 py-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                <dd className="mt-1 text-xl font-extrabold text-white">{val}</dd>
              </div>
            ))}
          </dl>
        )}

        <div role="tablist" aria-label="Session queues" className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={viewId === v.id}
              onClick={() => setViewId(v.id)}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${viewId === v.id ? 'bg-[#FF7A36] text-white' : 'border border-white/10 bg-[#1F2937] text-slate-300 hover:bg-white/5'}`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{error}</p>}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
            {requests.length === 0 && (
              <li className="p-8 text-center text-sm text-slate-400">No learner sessions in this queue.</li>
            )}
            {requests.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => void openSession(r)}
                  className={`w-full space-y-1.5 p-4 text-left transition hover:bg-white/[0.04] ${selected?.id === r.id ? 'bg-white/[0.07]' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                    <span className="text-[11px] text-slate-400">{r.language === 'bn' ? 'বাংলা' : 'English'} · {formatRelativeTime(r.updated_at)}</span>
                  </div>
                  <div className="truncate text-sm font-bold text-white">{r.subject}</div>
                  <div className="text-[11px] text-slate-400">
                    {r.messages} message{r.messages === 1 ? '' : 's'}
                    {r.context?.hintsSeen ? ` · ${r.context.hintsSeen} hints viewed` : ''}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <section className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
            {!selected ? (
              <p className="py-12 text-center text-sm text-slate-400">Select a learner request to inspect context and connect live.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-white">{selected.subject}</h2>
                    <p className="text-xs text-slate-400">
                      Session {selected.id.slice(0, 8)} · Opened {formatRelativeTime(selected.created_at)}
                    </p>
                  </div>
                  {selected.status === 'claimed' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" /> Session Connected
                    </span>
                  )}
                </div>

                {selected.context?.myAttempt && (
                  <div className="rounded-xl border border-white/[0.07] bg-[#111827] p-3 text-xs text-slate-200">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">What the learner tried</div>
                    <p className="whitespace-pre-wrap">{selected.context.myAttempt}</p>
                  </div>
                )}

                <ol className="max-h-96 space-y-2.5 overflow-y-auto pr-1" aria-label="Session messages">
                  {messages.map((m, idx) => (
                    <li
                      key={`${m.at}-${idx}`}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${m.from === 'mentor' ? 'ml-auto bg-[#FF7A36]/20 text-white' : 'bg-white/[0.06] text-slate-100'}`}
                    >
                      <div className="mb-0.5 text-[10px] font-semibold text-slate-400">
                        {m.from === 'mentor' ? 'You (Mentor)' : 'Learner'} · {formatRelativeTime(m.at)}
                      </div>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </li>
                  ))}
                </ol>

                {selected.status === 'open' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act('claim')}
                    className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50"
                  >
                    {busy ? 'Connecting…' : 'Connect & Take Session'}
                  </button>
                ) : selected.status !== 'closed' ? (
                  <div className="space-y-2 pt-2">
                    <label htmlFor="session-reply" className="block text-xs font-semibold text-slate-300">
                      Reply to learner (student safety filter automatically removes phone numbers &amp; emails)
                    </label>
                    <textarea
                      id="session-reply"
                      rows={4}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Walk them through the first concept step by step..."
                      className="w-full rounded-xl border border-white/10 bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy || draft.trim().length === 0}
                        onClick={() => void act('reply')}
                        className="min-h-11 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Send Reply
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act('close')}
                        className="min-h-11 rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                      >
                        End Session
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">This mentoring session is closed.</p>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
