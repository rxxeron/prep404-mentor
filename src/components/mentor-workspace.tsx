'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  formatRelativeTime,
  isNoAccess,
  MentorApi,
  MentorApiError,
  type EducatorRoleRecord,
  type MentorMessage,
  type MentorRequestItem,
  type MentorStats,
} from '../lib/mentor-api';
import { ConsoleMobileTabBar } from './console-ui';
import { EmptyState, ErrorState, LoadingRows, NoAccessState } from './console-ui/states';

interface MentorWorkspaceProps {
  token: string;
  displayName: string;
  email: string;
  onSignOut: () => Promise<void>;
  /** Your mentor record; null when you use the portal through a staff role and never applied. */
  profile?: EducatorRoleRecord | null;
  onProfileSaved?: (record: Pick<EducatorRoleRecord, 'display_name' | 'institution' | 'bio'>) => void;
}

const EMPTY_TEXT: Record<string, [string, string]> = {
  open: ['No one is waiting', 'When a learner asks Bhaiya for a human mentor, their question appears here.'],
  mine: ['No sessions taken', 'Sessions you take from the Open inbox appear here until you end them.'],
  answered: ['Nothing answered yet', 'Sessions where a mentor has replied appear here.'],
  closed: ['No closed sessions', 'Ended sessions appear here.'],
  all: ['No sessions yet', 'Every learner question to a mentor appears here.'],
};

const VIEWS = [
  { id: 'open', label: 'Inbox (Open)', status: 'open', mine: false },
  { id: 'mine', label: 'My Sessions', status: 'claimed', mine: true },
  { id: 'answered', label: 'Answered', status: 'answered', mine: false },
  { id: 'closed', label: 'Closed', status: 'closed', mine: false },
  { id: 'all', label: 'All Threads', status: 'all', mine: false },
] as const;
type ViewId = (typeof VIEWS)[number]['id'] | 'profile';

const STATUS_BADGE: Record<MentorRequestItem['status'], string> = {
  open: 'border-[#FDBA74] bg-[#FFF4ED] text-[#C2410C]',
  claimed: 'border-[#99F6E4] bg-[#EFFCF9] text-[#115E59]',
  answered: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  closed: 'border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650]',
};

export const MentorWorkspace: React.FC<MentorWorkspaceProps> = ({
  token,
  displayName,
  email,
  onSignOut,
  profile = null,
  onProfileSaved,
}) => {
  const [viewId, setViewId] = useState<ViewId>('open');
  // what the list shows: never "nothing waiting" or zeros when the list did not load
  const [queue, setQueue] = useState<{ state: 'loading' | 'ready' | 'error' | 'no_access'; message?: string }>({ state: 'loading' });
  const [stale, setStale] = useState<string | null>(null);
  const [requests, setRequests] = useState<MentorRequestItem[]>([]);
  const [stats, setStats] = useState<MentorStats | null>(null);
  const [selected, setSelected] = useState<MentorRequestItem | null>(null);
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [messages, setMessages] = useState<MentorMessage[]>([]);
  const [liveSync, setLiveSync] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState<MentorMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiMode, setAiMode] = useState<'draft' | 'verify' | null>(null);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiVerdict, setAiVerdict] = useState<{ approved: boolean; issues: string[]; improvedReply?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!aiMode) {
      setAiElapsedSec(0);
      return;
    }
    const id = setInterval(() => setAiElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [aiMode]);

  const currentView = VIEWS.find((v) => v.id === viewId) ?? VIEWS[0];

  // queueGen changes only when the queue (view) changes: a slow answer for the same queue still counts.
  // One request per queue at a time, so a poll never starts while the previous one is still waiting.
  const queueGen = useRef(0);
  const inFlight = useRef<number | null>(null);
  const lastLoaded = useRef<Date | null>(null);
  const loadQueue = useCallback(async () => {
    const load = queueGen.current;
    if (inFlight.current === load) return;
    inFlight.current = load;
    try {
      const res = await MentorApi.listRequests(token, { status: currentView.status, mine: currentView.mine });
      if (load !== queueGen.current) return;
      setRequests(res.items);
      setStats(res.stats);
      lastLoaded.current = new Date();
      setQueue({ state: 'ready' });
      setStale(null);
      setSelected((prev) => (prev ? res.items.find((x) => x.id === prev.id) ?? prev : null));
    } catch (err) {
      if (load !== queueGen.current) return;
      const message = err instanceof Error ? err.message : 'Unable to load mentor queue.';
      if (isNoAccess(err)) {
        setQueue({ state: 'no_access', message });
        setRequests([]);
        setStats(null);
        lastLoaded.current = null;
        setStale(null);
        return;
      }
      // a failed refresh keeps the last list but says it is old; a list that never loaded shows the error
      const loadedAt = lastLoaded.current;
      if (loadedAt) setStale(`Couldn’t refresh: ${message}. Showing the list from ${loadedAt.toLocaleTimeString()}.`);
      else setQueue({ state: 'error', message });
    } finally {
      if (inFlight.current === load) inFlight.current = null;
    }
  }, [token, currentView.status, currentView.mine]);

  // a different queue starts from loading, not from the previous queue's list
  useLayoutEffect(() => {
    queueGen.current++;
    setQueue({ state: 'loading' });
    setRequests([]);
    setStale(null);
    lastLoaded.current = null;
  }, [currentView.status, currentView.mine]);

  // only the newest load may change the conversation: an older one can bring back another thread or a copy of a reply
  const newestLoad = useRef(0);
  const loadThread = useCallback(
    async (requestId: string) => {
      const load = ++newestLoad.current;
      try {
        const res = await MentorApi.getMessages(token, requestId);
        if (load !== newestLoad.current) return true;
        setMessages(res.messages);
        setSending(null);
        return true;
      } catch (err) {
        if (load !== newestLoad.current) return true;
        setError(err instanceof Error ? err.message : 'Unable to load session conversation.');
        return false;
      }
    },
    [token],
  );

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!liveSync || busy || queue.state === 'no_access') return;
    const timer = window.setInterval(() => {
      void loadQueue();
      if (selected && selected.status !== 'closed') {
        void loadThread(selected.id);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [liveSync, busy, loadQueue, loadThread, selected, queue.state]);

  const openSession = async (reqItem: MentorRequestItem) => {
    setSelected(reqItem);
    setMobileThreadOpen(true);
    setDraft('');
    setAiVerdict(null);
    setMessages([]);
    setError(null);
    await loadThread(reqItem.id);
  };

  const runAiCoPilot = async (mode: 'draft' | 'verify') => {
    if (!selected) return;
    const learnerMsgs = messages.filter((m) => m.from === 'learner').map((m) => m.body);
    const learnerQuestion =
      learnerMsgs[learnerMsgs.length - 1] ||
      selected.context?.myAttempt ||
      `Help with ${selected.subject} admission question`;
    if (mode === 'verify' && !draft.trim()) return;

    setAiMode(mode);
    setError(null);
    setAiVerdict(null);
    try {
      const res = await MentorApi.aiAssist(token, {
        mode,
        learnerQuestion,
        questionContext: selected.context?.myAttempt || undefined,
        mentorDraftReply: mode === 'verify' ? draft.trim() : undefined,
        subjectName: selected.subject,
      });
      if (mode === 'draft' && res.suggestedReply) {
        setDraft(res.suggestedReply);
      } else if (mode === 'verify') {
        setAiVerdict({
          approved: res.approved !== false,
          issues: res.issues || [],
          improvedReply: res.improvedReply,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Co-Pilot unavailable right now.');
    } finally {
      setAiMode(null);
    }
  };

  const act = async (action: 'claim' | 'reply' | 'close') => {
    if (!selected) return;
    if (action === 'close' && !window.confirm(`End this session? The learner can no longer reply to it, and it can’t be reopened.${draft.trim() ? ' Your unsent reply will be lost.' : ''}`)) return;
    const reply: MentorMessage | null = action === 'reply' ? { from: 'mentor', body: draft.trim(), at: new Date().toISOString() } : null;
    let sent = false;
    setBusy(true);
    setError(null);
    try {
      if (action === 'claim') {
        await MentorApi.claimRequest(token, selected.id);
        setSelected({ ...selected, status: 'claimed' });
      } else if (reply) {
        // show it straight away; the reload below swaps in the saved copy
        newestLoad.current += 1;
        setSending(reply);
        setDraft('');
        await MentorApi.replyToRequest(token, selected.id, reply.body);
        sent = true;
        setSelected({ ...selected, status: 'answered' });
      } else {
        await MentorApi.closeRequest(token, selected.id);
        setSelected({ ...selected, status: 'closed' });
      }
      const [threadLoaded] = await Promise.all([loadThread(selected.id), loadQueue()]);
      if (reply && !threadLoaded) setMessages((prev) => [...prev, reply]);
    } catch (err) {
      if (reply && !sent) setDraft((typed) => [reply.body, typed].filter(Boolean).join('\n\n'));
      setError(err instanceof Error ? err.message : `Failed to ${action} session.`);
    } finally {
      setSending(null);
      setBusy(false);
    }
  };

  const initials = (displayName || email).slice(0, 2).toUpperCase();
  const q = searchQuery.trim().toLowerCase();
  const filteredRequests = q
    ? requests.filter(
        (r) =>
          r.subject.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.context?.myAttempt || '').toLowerCase().includes(q),
      )
    : requests;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F5F2] text-[#1A1715] lg:flex-row">
      {/* Mobile Top Bar (<1024px) */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-[#E2DED8] bg-[#2E1426] px-4 text-white lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          {mobileThreadOpen && selected ? (
            <button
              type="button"
              onClick={() => setMobileThreadOpen(false)}
              className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-bold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              ← Inbox
            </button>
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF7A36] text-xs font-extrabold text-white">P</span>
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">
              {viewId === 'profile' ? 'Your profile' : mobileThreadOpen && selected ? `Subject: ${selected.subject}` : 'Mentor Inbox'}
            </div>
            <div className="truncate text-[10px] text-[#C4B5C0]">{displayName || email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-semibold text-[#E5DCE2] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          Sign out
        </button>
      </header>

      {/* 248px Deep Plum Desktop Sidebar */}
      <aside className="hidden shrink-0 flex-col justify-between bg-[#2E1426] p-5 text-white lg:flex lg:w-[248px]">
        <div className="space-y-6">
          <div className="space-y-1">
            <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
            <div className="truncate text-[11px] font-medium text-[#C4B5C0]">Mentor Portal · mentor.prep404.app</div>
          </div>

          <nav aria-label="Mentor sections" className="flex flex-wrap gap-1.5 lg:flex-col">
            {VIEWS.map((v) => {
              const active = viewId === v.id;
              const badgeCount = queue.state !== 'ready' ? undefined : v.id === 'open' ? stats?.open : v.id === 'mine' ? stats?.my_claimed : v.id === 'answered' ? stats?.answered : undefined;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewId(v.id)}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${active ? 'bg-[#FF7A36] font-bold text-white' : 'text-[#E5DCE2] hover:bg-white/10'}`}
                >
                  <span>{v.label}</span>
                  {badgeCount !== undefined && (
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? 'bg-white text-[#C2410C]' : 'bg-[#432037] text-white'}`}>
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <nav aria-label="You" className="flex flex-col gap-1.5">
            <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#C4B5C0]">You</div>
            <button
              type="button"
              onClick={() => setViewId('profile')}
              className={`flex items-center rounded-xl px-3 py-2.5 text-xs font-semibold transition ${viewId === 'profile' ? 'bg-[#FF7A36] font-bold text-white' : 'text-[#E5DCE2] hover:bg-white/10'}`}
            >
              Your profile
            </button>
          </nav>
        </div>

        <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#3E1D34] p-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF7A36] text-xs font-bold text-white">{initials}</span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{displayName || email}</div>
              <div className="truncate text-[10px] text-[#C4B5C0]">{profile ? 'Verified Mentor' : 'Mentor through staff role'}</div>
            </div>
          </div>
          <button type="button" onClick={() => void onSignOut()} className="w-full rounded-xl border border-white/15 py-2 text-xs font-semibold text-[#E5DCE2] hover:bg-white/10">
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Warm-Cream Workspace */}
      <main className="min-w-0 flex-1 space-y-5 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-6 lg:pb-8">
        {viewId === 'profile' ? (
          <MentorProfile token={token} email={email} profile={profile} onSaved={onProfileSaved} />
        ) : queue.state === 'no_access' ? (
          <NoAccessState
            sectionLabel="The mentor inbox"
            userName={displayName || email}
            roleLabel={profile ? `mentor, ${profile.status}` : 'no mentor access'}
            primaryActionLabel="Try again"
            onPrimaryAction={() => { setQueue({ state: 'loading' }); void loadQueue(); }}
            onSignOut={() => void onSignOut()}
          />
        ) : (<>
        <header className={`flex-wrap items-center justify-between gap-3 ${mobileThreadOpen && selected ? 'hidden lg:flex' : 'flex'}`}>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Mentor inbox</h1>
            <p className="text-xs text-[#5C5650]">Learners who asked for a human after the AI tutor — live session auto-sync enabled.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-3.5 py-2 text-xs font-bold text-[#115E59]">
              <input type="checkbox" checked={liveSync} onChange={(e) => setLiveSync(e.target.checked)} />
              <span>{liveSync ? 'Live Session Auto-Sync (5s)' : 'Auto-Sync Paused'}</span>
            </label>
            <button type="button" onClick={() => void loadQueue()} className="min-h-10 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#1A1715] hover:bg-[#F7F5F2]">
              Refresh
            </button>
          </div>
        </header>

        <dl className={`grid-cols-2 gap-3 sm:grid-cols-4 ${mobileThreadOpen && selected ? 'hidden lg:grid' : 'grid'}`}>
          {[
            ['Waiting', stats?.open, 'Oldest unanswered first', 'text-[#1A1715]'],
            ['In progress', stats?.claimed, 'Claimed by all mentors', 'text-[#C2410C]'],
            ['Your replies', stats?.my_replies ?? '—', 'Sent by you', 'text-[#115E59]'],
            ['Your rating', stats?.my_rating != null ? `${stats.my_rating} ★` : '—', 'Student helpfulness', 'text-[#1A1715]'],
          ].map(([label, val, sub, cls]) => {
            // a number only when it loaded: an error shows "—" and says so, never a 0
            const shown = queue.state === 'ready' && stats ? val : null;
            return (
              <div key={String(label)} className="rounded-2xl border border-[#E2DED8] bg-white px-4 py-3.5" aria-busy={queue.state === 'loading'}>
                <dt className="text-xs text-[#7A736B]">{label}</dt>
                {shown == null ? (
                  queue.state === 'loading'
                    ? <dd className="mt-2 h-6 w-12 animate-pulse rounded bg-[#EFECE6]" aria-label="Loading" />
                    : <dd className="mt-1 font-display text-2xl font-extrabold text-[#7A736B]" aria-label="Not loaded">—</dd>
                ) : (
                  <dd className={`mt-1 font-display text-2xl font-extrabold ${cls}`}>{shown}</dd>
                )}
                <div className={`mt-0.5 text-[11px] ${queue.state === 'error' ? 'font-semibold text-rose-700' : 'text-[#5C5650]'}`}>
                  {queue.state === 'error' ? 'Couldn’t load' : sub}
                </div>
              </div>
            );
          })}
        </dl>

        {stale && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">{stale}</p>}
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</p>}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className={`space-y-3 ${mobileThreadOpen && selected ? 'hidden lg:block' : 'block'}`}>
            <div className="relative">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search threads by topic, status, or student attempt…"
                aria-label="Search mentor threads"
                className="h-11 w-full rounded-xl border border-[#E2DED8] bg-white px-3.5 text-xs text-[#1A1715] placeholder:text-[#7A736B] focus:border-[#542747] focus:outline-none"
              />
            </div>
            {queue.state === 'loading' ? (
              <LoadingRows count={4} />
            ) : queue.state === 'error' ? (
              <ErrorState
                title="The inbox didn’t load"
                description={`${queue.message ?? 'Something went wrong.'} Nothing here means it failed to load, not that no one is waiting.`}
                onRetry={() => { setQueue({ state: 'loading' }); void loadQueue(); }}
              />
            ) : filteredRequests.length === 0 && !q ? (
              <EmptyState title={EMPTY_TEXT[currentView.id][0]} description={EMPTY_TEXT[currentView.id][1]} />
            ) : (
            <ul className="divide-y divide-[#E2DED8] overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
              {filteredRequests.length === 0 && (
                <li className="p-8 text-center text-sm text-[#7A736B]">{`No threads matching "${searchQuery}".`}</li>
              )}
              {filteredRequests.map((r) => {
                const isSel = selected?.id === r.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void openSession(r)}
                      className={`w-full space-y-1.5 p-4 text-left transition ${isSel ? 'bg-[#FFF4ED]' : 'hover:bg-[#F7F5F2]'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                        <span className="text-[11px] text-[#7A736B]">{r.language === 'bn' ? 'বাংলা' : 'English'} · {formatRelativeTime(r.updated_at)}</span>
                      </div>
                      <div className="truncate text-sm text-[#1A1715]"><span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-[#7A736B]">Subject</span><span className="font-bold">{r.subject}</span></div>
                      <div className="text-[11px] text-[#5C5650]">
                        {r.messages} message{r.messages === 1 ? '' : 's'}
                        {r.context?.hintsSeen ? ` · ${r.context.hintsSeen} hints viewed` : ''}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            )}
          </div>

          <section className={`rounded-2xl border border-[#E2DED8] bg-white p-5 ${mobileThreadOpen && selected ? 'block' : 'hidden lg:block'}`}>
            {!selected ? (
              <p className="py-12 text-center text-sm text-[#7A736B]">Select a learner request to inspect context and connect live.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DED8] pb-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A736B]">Subject the learner typed</div>
                    <h2 className="font-display text-lg font-bold text-[#1A1715]">{selected.subject}</h2>
                    <p className="text-xs text-[#7A736B]">
                      Session {selected.id.slice(0, 8)} · Opened {formatRelativeTime(selected.created_at)}
                    </p>
                  </div>
                  {selected.status === 'claimed' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#99F6E4] bg-[#EFFCF9] px-3 py-1 text-xs font-bold text-[#115E59]">
                      <span className="h-2 w-2 rounded-full bg-[#0F766E]" /> Session Connected
                    </span>
                  )}
                </div>

                {selected.context?.myAttempt && (
                  <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4ED] p-3.5 text-xs text-[#1A1715]">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">What the learner tried</div>
                    <p className="whitespace-pre-wrap">{selected.context.myAttempt}</p>
                  </div>
                )}

                <ol className="max-h-96 space-y-2.5 overflow-y-auto pr-1" aria-label="Session messages">
                  {(sending ? [...messages, sending] : messages).map((m, idx) => (
                    <li
                      key={`${m.at}-${idx}`}
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.from === 'mentor' ? 'ml-auto border border-[#FDBA74] bg-[#FFF4ED] text-[#1A1715]' : 'bg-[#F7F5F2] text-[#1A1715]'}`}
                    >
                      <div className="mb-0.5 text-[10px] font-bold text-[#7A736B]">
                        {m.from === 'mentor' ? 'You (Mentor)' : 'Learner'} · {m === sending ? 'Sending…' : formatRelativeTime(m.at)}
                      </div>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </li>
                  ))}
                </ol>

                {selected.status === 'open' ? (
                  <button type="button" disabled={busy} onClick={() => void act('claim')} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#E85D14] disabled:opacity-50">
                    {busy ? 'Connecting…' : 'Connect & Take Session'}
                  </button>
                ) : selected.status !== 'closed' ? (
                  <div className="space-y-2 pt-2">
                    <label htmlFor="session-reply" className="block text-xs font-semibold text-[#5C5650]">
                      Guide them to the next step (phone numbers and personal emails are automatically removed)
                    </label>
                    <textarea
                      id="session-reply"
                      rows={4}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Good start! Walk them through the first step without giving away the key..."
                      className="w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]"
                    />
                    {aiVerdict && (
                      <div className={`rounded-xl border p-3 text-xs ${aiVerdict.approved ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
                        <div className="font-bold">
                          AI Cross-Check: {aiVerdict.approved ? 'Verified Accurate ✓' : 'Suggestions Found'}
                        </div>
                        {aiVerdict.issues.length > 0 && (
                          <ul className="mt-1 list-disc pl-4 space-y-0.5">
                            {aiVerdict.issues.map((issue, idx) => <li key={idx}>{issue}</li>)}
                          </ul>
                        )}
                        {aiVerdict.improvedReply && aiVerdict.improvedReply.trim() && aiVerdict.improvedReply.trim() !== draft.trim() && (
                          <button
                            type="button"
                            onClick={() => { setDraft(aiVerdict.improvedReply || draft); setAiVerdict(null); }}
                            className="mt-2 min-h-9 rounded-lg bg-[#542747] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3f1c35]"
                          >
                            Use AI-improved reply
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || draft.trim().length === 0} onClick={() => void act('reply')} className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-50">
                        Send reply
                      </button>
                      <button type="button" disabled={busy || aiMode !== null} onClick={() => void runAiCoPilot('draft')} className="min-h-11 rounded-xl border border-[#542747]/30 bg-[#542747]/10 px-4 text-xs font-bold text-[#542747] hover:bg-[#542747]/20 disabled:opacity-50">
                        {aiMode === 'draft' ? `Drafting… (${aiElapsedSec}s)` : '✨ AI Draft Hint'}
                      </button>
                      <button type="button" disabled={busy || aiMode !== null || draft.trim().length === 0} onClick={() => void runAiCoPilot('verify')} className="min-h-11 rounded-xl border border-[#FF7A36]/40 bg-[#FF7A36]/10 px-4 text-xs font-bold text-[#B44A10] hover:bg-[#FF7A36]/20 disabled:opacity-50">
                        {aiMode === 'verify' ? `Reviewing… (${aiElapsedSec}s)` : '✓ AI Cross-Check'}
                      </button>
                      <button type="button" disabled={busy} onClick={() => void act('close')} className="min-h-11 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#5C5650] hover:bg-[#F7F5F2] disabled:opacity-50">
                        End session
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#7A736B]">This mentoring session is closed.</p>
                )}
              </div>
            )}
          </section>
        </div>
        </>)}
      </main>

      {!(mobileThreadOpen && selected) && (
        <ConsoleMobileTabBar
          activeId={viewId}
          items={[...VIEWS.map((v) => ({
            id: v.id,
            label: v.label,
            shortLabel: v.id === 'open' ? 'Open' : v.id === 'mine' ? 'Mine' : v.id === 'answered' ? 'Done' : v.id === 'closed' ? 'Closed' : 'All',
            badge: queue.state !== 'ready' ? undefined : v.id === 'open' ? stats?.open : v.id === 'mine' ? stats?.my_claimed : v.id === 'answered' ? stats?.answered : undefined,
          })), { id: 'profile', label: 'Your profile', shortLabel: 'You', badge: undefined }]}
          onSelect={(id) => {
            setViewId(id as ViewId);
            setMobileThreadOpen(false);
          }}
        />
      )}
    </div>
  );
};

/** Your mentor name, institution and bio. Learners see replies as "Mentor"; this name shows here and to Prep404 staff. */
function MentorProfile({ token, email, profile, onSaved }: {
  token: string;
  email: string;
  profile: EducatorRoleRecord | null;
  onSaved?: MentorWorkspaceProps['onProfileSaved'];
}) {
  const [name, setName] = useState(profile?.display_name ?? '');
  const [institution, setInstitution] = useState(profile?.institution ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // a save that finishes after sign-out (this page gone) must not change whoever is signed in now
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  if (!profile) {
    return (
      <section className="max-w-xl space-y-3">
        <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Your profile</h1>
        <EmptyState
          title="No mentor profile"
          description={`You open the mentor portal through your staff role (${email}), so there is no mentor name to edit. Your staff name is set in admin.`}
        />
      </section>
    );
  }
  const trimmed = name.trim();
  const changed = trimmed !== profile.display_name || institution.trim() !== (profile.institution ?? '') || bio.trim() !== (profile.bio ?? '');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNote(null);
    try {
      const r = await MentorApi.updateMyMentorProfile(token, { displayName: trimmed, institution: institution.trim() || null, bio: bio.trim() || null });
      if (!mounted.current) return;
      onSaved?.({ display_name: r.display_name, institution: r.institution, bio: r.bio });
      setNote({ ok: true, text: 'Saved.' });
    } catch (err) {
      setNote({ ok: false, text: err instanceof MentorApiError || err instanceof Error ? err.message : 'Could not save.' });
    } finally {
      setSaving(false);
    }
  };
  const field = 'mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]';
  return (
    <form onSubmit={save} className="max-w-xl space-y-4" aria-label="Your profile">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Your profile</h1>
        <p className="text-xs text-[#5C5650]">{email} · mentor, {profile.status}</p>
      </div>
      <label className="block text-xs font-semibold text-[#5C5650]">
        Mentor name
        <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={`${field} h-11`} />
        <span className="mt-1 block font-normal text-[#7A736B]">Shown on the mentor site and to Prep404 staff. Learners see your replies as “Mentor”.</span>
      </label>
      <label className="block text-xs font-semibold text-[#5C5650]">
        Institution
        <input maxLength={120} value={institution} onChange={(e) => setInstitution(e.target.value)} className={`${field} h-11`} />
      </label>
      <label className="block text-xs font-semibold text-[#5C5650]">
        About you
        <textarea rows={4} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} className={`${field} py-2`} />
      </label>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`text-xs ${note.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{note.text}</p>}
      <button type="submit" disabled={saving || !changed || trimmed.length < 2} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#E85D14] disabled:opacity-50">
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
