'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MentorApi, type AiTurn, type SharedText } from '../lib/mentor-api';

const KEEP_TURNS = 11; // the server takes 12, and the last one must be the mentor's
const WAKE_POLL_MS = 5000;

const QUICK_ASKS = [
  { label: 'Explain it to me', ask: 'Explain the learner’s question to me with the full solution.' },
  { label: 'Write a hint', ask: 'Write a short, warm hint for the learner that does not give the answer away.' },
  { label: 'Check my reply', ask: 'Check my reply for mistakes and unclear parts. Keep it short.', needsReply: true },
];

interface AiPanelProps {
  token: string;
  subject: string;
  visible: boolean;
  /** What the mentor picked from the learner's session for the next question. */
  shared: SharedText[];
  onSharedChange: (next: SharedText[]) => void;
  replyDraft: string;
  onUse: (text: string) => void;
}

/** The mentor's private conversation with the AI. It never reads the learner's chat by itself and never writes to it. */
export const AiPanel: React.FC<AiPanelProps> = ({ token, subject, visible, shared, onSharedChange, replyDraft, onUse }) => {
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [awake, setAwake] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const latestShared = useRef(shared);
  useEffect(() => { latestShared.current = shared; }, [shared]);

  // the AI server sleeps when idle and needs about a minute to start: wake it when the session opens, not at the first question
  useEffect(() => {
    if (!visible) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      let up = false;
      try {
        up = (await MentorApi.wakeAi(token)).awake;
        if (stopped) return;
        setAwake(up);
      } catch {
        if (stopped) return;
        setAwake(null);
        return;
      }
      if (!up) timer = setTimeout(() => void check(), WAKE_POLL_MS);
    };
    void check();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [visible, token]);

  useEffect(() => {
    if (!pending) return;
    setSeconds(0);
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [pending]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turns.length, pending]);

  const ask = async (body: string, extra: SharedText[] = []) => {
    const text = body.trim();
    if (!text || pending) return;
    const picked = shared;
    const mine: AiTurn = { role: 'user', body: text, shared: [...picked, ...extra].slice(0, 10) };
    const sent = [...turns, mine];
    setTurns(sent);
    setQuestion('');
    onSharedChange([]);
    setPending(true);
    setError(null);
    try {
      const { reply } = await MentorApi.askAi(token, { subject, turns: [...sent.slice(0, -1).slice(-KEEP_TURNS), mine] });
      setTurns([...sent, { role: 'assistant', body: reply }]);
      setAwake(true);
    } catch (err) {
      setTurns(turns);
      // the mentor may have typed or shared more while waiting: put the failed question back in front of it
      setQuestion((typed) => (typed.trim() ? `${text}\n${typed}` : text));
      onSharedChange([...picked, ...latestShared.current.filter((s) => !picked.includes(s))]);
      setError(err instanceof Error ? err.message : 'The AI could not answer. Try again.');
    } finally {
      setPending(false);
    }
  };

  /** The part of this answer the mentor selected, or the whole answer. */
  const takeFrom = (button: HTMLElement, whole: string) => {
    const answer = button.closest('li')?.querySelector('p');
    const picked = window.getSelection();
    const inside = picked && answer && answer.contains(picked.anchorNode) && answer.contains(picked.focusNode);
    onUse((inside && picked.toString().trim()) || whole);
  };

  return (
    <section
      aria-label="AI assistant"
      hidden={!visible}
      className={`${visible ? 'flex' : 'hidden'} flex-col gap-3 rounded-2xl border border-[#542747]/25 bg-[#FBF7FA] p-4 xl:max-h-[calc(100vh-3rem)]`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[#542747]">AI assistant</h2>
          <p className="text-[11px] text-[#5C5650]">Private to you. The learner never sees this chat.</p>
        </div>
        {awake !== null && (
          <span role="status" className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${awake ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-[#FDBA74] bg-[#FFF4ED] text-[#9A3412]'}`}>
            {awake ? 'Ready' : 'Starting up, about a minute'}
          </span>
        )}
      </div>

      <ol aria-label="Your chat with the AI" className="max-h-96 min-h-24 flex-1 space-y-2.5 overflow-y-auto pr-1 xl:max-h-none">
        {turns.length === 0 && !pending && (
          <li className="py-3 text-xs text-[#5C5650]">
            Use “Share with AI” on a message to show it to the AI, then ask your question. The AI sees only what you share.
          </li>
        )}
        {turns.map((t, idx) => (
          <li key={idx} className={`rounded-2xl px-3.5 py-2.5 text-sm ${t.role === 'user' ? 'ml-6 bg-[#542747] text-white' : 'mr-2 border border-[#E2DED8] bg-white text-[#1A1715]'}`}>
            {t.shared && t.shared.length > 0 && (
              <div className="mb-1 text-[11px] text-[#E5DCE2]">Shared: {t.shared.map((s) => s.label).join(', ')}</div>
            )}
            <p className="whitespace-pre-wrap break-words">{t.body}</p>
            {t.role === 'assistant' && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => takeFrom(e.currentTarget, t.body)}
                title="Select part of the answer first to take only that part"
                className="mt-2 min-h-9 rounded-lg border border-[#0F766E]/40 px-3 text-xs font-bold text-[#115E59] hover:bg-[#EFFCF9]"
              >
                Add to my reply
              </button>
            )}
          </li>
        ))}
        {pending && (
          <li role="status" className="mr-2 rounded-2xl border border-[#E2DED8] bg-white px-3.5 py-2.5 text-sm text-[#5C5650]">
            {awake === false ? 'Starting the AI, then answering' : 'Thinking'}… {seconds}s
          </li>
        )}
      </ol>
      <div ref={end} />

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">{error}</p>}

      {shared.length > 0 && (
        <ul aria-label="Shared with the next question" className="space-y-1.5">
          {shared.map((s, idx) => (
            <li key={idx} className="flex items-center gap-2 rounded-xl border border-[#542747]/20 bg-white py-1 pl-3 pr-1 text-xs">
              <span className="min-w-0 flex-1 truncate"><b>{s.label}:</b> {s.body}</span>
              <button type="button" aria-label={`Stop sharing: ${s.label}`} onClick={() => onSharedChange(shared.filter((_, i) => i !== idx))} className="min-h-8 min-w-8 rounded-lg text-[#5C5650] hover:bg-[#F7F5F2]">✕</button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-1.5">
        {QUICK_ASKS.map((q) => (
          <button
            key={q.label}
            type="button"
            disabled={pending || (q.needsReply ? !replyDraft.trim() : turns.length === 0 && shared.length === 0)}
            onClick={() => void ask(q.ask, q.needsReply ? [{ label: 'My reply', body: replyDraft.trim().slice(0, 4000) }] : [])}
            className="min-h-9 rounded-full border border-[#542747]/30 bg-white px-3 text-xs font-semibold text-[#542747] hover:bg-[#542747]/10 disabled:opacity-50"
          >
            {q.label}
          </button>
        ))}
      </div>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
        <textarea
          rows={2}
          maxLength={4000}
          aria-label="Ask the AI"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask(question);
            }
          }}
          placeholder="Ask the AI anything…"
          className="min-w-0 flex-1 rounded-xl border border-[#E2DED8] bg-white p-2.5 text-sm text-[#1A1715] outline-none focus:border-[#542747]"
        />
        <button type="submit" disabled={pending || !question.trim()} className="min-h-11 rounded-xl bg-[#542747] px-4 text-xs font-bold text-white hover:bg-[#3f1c35] disabled:opacity-50">
          Ask
        </button>
      </form>
    </section>
  );
};
