'use client';

import React, { useState } from 'react';
import { MentorApi, type EducatorRoleRecord } from '../lib/mentor-api';

interface MentorApplicationProps {
  token: string;
  email: string;
  record: EducatorRoleRecord | null;
  onUpdated: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const MentorApplication: React.FC<MentorApplicationProps> = ({
  token,
  email,
  record,
  onUpdated,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(record?.display_name || '');
  const [institution, setInstitution] = useState(record?.institution || '');
  const [subjectsRaw, setSubjectsRaw] = useState(record?.subjects.join(', ') || 'Physics, Higher Math');
  const [bn, setBn] = useState(record ? record.languages.includes('bn') : true);
  const [en, setEn] = useState(record ? record.languages.includes('en') : true);
  const [bio, setBio] = useState(record?.bio || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canApply = !record || record.status === 'rejected';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const subjects = subjectsRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
      const languages: Array<'bn' | 'en'> = [];
      if (bn) languages.push('bn');
      if (en) languages.push('en');
      if (languages.length === 0) throw new Error('Select at least one mentoring language.');
      await MentorApi.applyAsMentor(token, {
        displayName: displayName.trim(),
        institution: institution.trim() || undefined,
        subjects,
        languages,
        bio: bio.trim() || undefined,
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit mentor application.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-[#1A1715]">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <img src="/prep404_horizontal_transparent.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Mentor verification</h1>
          <p className="text-xs text-[#5C5650]">Signed in as {email}</p>
        </div>
        <button type="button" onClick={() => void onSignOut()} className="min-h-10 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#5C5650] hover:bg-[#F7F5F2]">
          Sign out
        </button>
      </div>

      {record && record.status === 'pending' && (
        <section className="space-y-3 rounded-[20px] border border-[#FDBA74] bg-[#FFF4ED] p-6">
          <h2 className="text-base font-bold text-[#C2410C]">Application pending review</h2>
          <p className="text-sm text-[#1A1715]">
            Your mentor application for <strong>{record.display_name}</strong> is awaiting Prep404 review.
            Once approved, refresh this page to enter the live mentor queue.
          </p>
          <button type="button" onClick={() => void onUpdated()} className="min-h-10 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14]">
            Check approval status
          </button>
        </section>
      )}

      {record && record.status === 'suspended' && (
        <section className="space-y-2 rounded-[20px] border border-rose-200 bg-rose-50 p-6">
          <h2 className="text-base font-bold text-rose-700">Mentor access suspended</h2>
          <p className="text-sm text-rose-900">{record.decision_reason || 'Contact Prep404 support for review details.'}</p>
        </section>
      )}

      {canApply && (
        <form onSubmit={submit} className="space-y-4 rounded-[20px] border border-[#E2DED8] bg-white p-6 shadow-xs">
          {record?.status === 'rejected' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              Previous application was not approved: {record.decision_reason || 'Update your profile and resubmit.'}
            </div>
          )}

          <div>
            <h2 className="font-display text-lg font-bold text-[#1A1715]">Apply as a Human Mentor</h2>
            <p className="text-xs text-[#5C5650]">Approved mentors answer learners 1-on-1 without needing full admin access.</p>
          </div>

          <label className="block text-xs font-semibold text-[#5C5650]">
            Display Name
            <input required minLength={2} maxLength={80} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Tasnim Rahman (BUET CSE)" className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          <label className="block text-xs font-semibold text-[#5C5650]">
            University / Institution
            <input maxLength={120} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="BUET / DMC / DU" className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          <label className="block text-xs font-semibold text-[#5C5650]">
            Subjects (comma-separated)
            <input value={subjectsRaw} onChange={(e) => setSubjectsRaw(e.target.value)} placeholder="Physics, Chemistry, Higher Math" className="mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          <fieldset className="space-y-1">
            <legend className="text-xs font-semibold text-[#5C5650]">Mentoring Languages</legend>
            <div className="flex gap-4 pt-1 text-sm text-[#1A1715]">
              <label className="flex items-center gap-2"><input type="checkbox" checked={bn} onChange={(e) => setBn(e.target.checked)} /> বাংলা</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={en} onChange={(e) => setEn(e.target.checked)} /> English</label>
            </div>
          </fieldset>

          <label className="block text-xs font-semibold text-[#5C5650]">
            Mentoring Bio &amp; Background
            <textarea rows={3} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Share admission experience and subjects you mentor best..." className="mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

          <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#E85D14] disabled:opacity-60">
            {busy ? 'Submitting…' : 'Submit Mentor Application'}
          </button>
        </form>
      )}
    </main>
  );
};
