'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MentorApi, type EducatorRoleRecord, type ProfileDetails } from '../lib/mentor-api';

const PHOTO_PX = 320;

/** Crops the picture to a square and shrinks it, so any phone photo is small enough to upload. */
async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t prepare the picture.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PHOTO_PX, PHOTO_PX);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('Could not read that picture.'))), 'image/jpeg', 0.85));
}

const LABELS: Record<string, string> = {
  displayName: 'name', phone: 'mobile number', whatsapp: 'WhatsApp number', university: 'university', subjects: 'subjects',
  dateOfBirth: 'date of birth', studentId: 'student ID', address: 'address', avatarUrl: 'picture', email: 'email',
};
const toForm = (d: ProfileDetails) => ({
  displayName: d.displayName ?? '', university: d.university ?? '', subjects: d.subjects.join(', '), phone: d.phone ?? '',
  whatsapp: d.whatsapp ?? '', dateOfBirth: d.dateOfBirth ?? '', studentId: d.studentId ?? '', address: d.address ?? '',
});
type Form = ReturnType<typeof toForm>;
/** The values that differ from what was loaded. */
const edited = <T extends object>(wanted: T, loaded: object): Partial<T> =>
  Object.fromEntries(Object.entries(wanted).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((loaded as Record<string, unknown>)[k]))) as Partial<T>;
const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export const ProfileForm: React.FC<{
  token: string;
  email: string;
  /** The mentor record, or null for staff who mentor through their role. */
  mentor: EducatorRoleRecord | null;
  onSaved?: (record: Pick<EducatorRoleRecord, 'display_name' | 'institution' | 'bio'>) => void;
}> = ({ token, email, mentor, onSaved }) => {
  const [details, setDetails] = useState<ProfileDetails | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [bio, setBio] = useState(mentor?.bio ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // a save that finishes after sign-out (this page gone) must not change whoever is signed in now
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const mentorName = mentor?.display_name ?? '';
  const mentorUniversity = mentor?.institution ?? '';
  useEffect(() => {
    let stale = false;
    MentorApi.myDetails(token).then((d) => {
      if (stale) return;
      const loaded = toForm(d);
      setDetails(d);
      // mentors gave a name and institution when they applied: start from those
      setForm({ ...loaded, displayName: mentorName || loaded.displayName, university: loaded.university || mentorUniversity });
      setNote(null);
    }).catch((err) => { if (!stale) setNote({ ok: false, text: message(err, 'Could not load your profile.') }); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a saved name or a refreshed sign-in must not reload the form over typed text
  }, [attempt]);

  const heading = (
    <div>
      <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Your profile</h1>
      <p className="text-xs text-[#5C5650]">{email} · {mentor ? `mentor, ${mentor.status}` : 'mentor through staff role'}</p>
    </div>
  );
  if (!form || !details) {
    return (
      <section className="max-w-xl space-y-3">
        {heading}
        {note ? (
          <>
            <p role="alert" className="text-xs text-rose-700">{note.text}</p>
            <button type="button" onClick={() => { setNote(null); setAttempt((n) => n + 1); }} className="min-h-11 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#1A1715]">Try again</button>
          </>
        ) : <p role="status" className="text-xs text-[#5C5650]">Loading…</p>}
      </section>
    );
  }

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const run = async (work: () => Promise<string>, fallback: string) => {
    setBusy(true);
    setNote(null);
    try {
      const text = await work();
      if (mounted.current) setNote({ ok: true, text });
    } catch (err) {
      if (mounted.current) setNote({ ok: false, text: message(err, fallback) });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    // the fields are locked until this finishes, because the saved values are written back
    void run(async () => {
      const orNull = (v: string) => v.trim() || null;
      const name = form.displayName.trim();
      const wanted = {
        displayName: name, university: orNull(form.university), subjects: form.subjects.split(',').map((s) => s.trim()).filter(Boolean),
        phone: orNull(form.phone), whatsapp: orNull(form.whatsapp), dateOfBirth: orNull(form.dateOfBirth), studentId: orNull(form.studentId), address: orNull(form.address),
      };
      // only what was edited, so a change made in another window meanwhile is not undone
      const saved = await MentorApi.saveMyDetails(token, { ...edited(wanted, details), email });
      if (mounted.current) { setDetails(saved); setForm(toForm(saved)); }
      if (mentor) {
        const changes = edited({ displayName: saved.displayName ?? name, institution: saved.university, bio: orNull(bio) }, { ...mentor, displayName: mentor.display_name });
        const r = Object.keys(changes).length ? await MentorApi.updateMyMentorProfile(token, changes) : mentor;
        if (!mounted.current) return 'Saved.';
        setBio(r.bio ?? '');
        onSaved?.({ display_name: r.display_name, institution: r.institution, bio: r.bio });
      }
      return 'Saved.';
    }, 'Could not save.');
  };
  const changePhoto = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      if (!details.displayName) throw new Error('Save your name first, then add a picture.');
      const { avatarUrl } = await MentorApi.saveMyPhoto(token, await squareJpeg(file));
      if (mounted.current) setDetails((d) => d && { ...d, avatarUrl, missing: d.missing.filter((m) => m !== 'avatarUrl') });
      return 'Picture saved.';
    }, 'Could not save the picture.');
  };

  const field = 'mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]';
  const label = 'block text-xs font-semibold text-[#5C5650]';
  const input = (key: keyof Form, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={label}>{text}<input value={form[key]} onChange={set(key)} className={`${field} h-11`} {...props} /></label>
  );
  return (
    <form onSubmit={save} className="max-w-2xl space-y-5" aria-label="Your profile">
      {heading}
      {details.missing.length > 0 && (
        <p className="rounded-xl border border-[#FDBA74] bg-[#FFF4ED] p-3 text-xs text-[#9A3412]">Still to add: {details.missing.map((m) => LABELS[m] ?? m).join(', ')}.</p>
      )}

      <fieldset disabled={busy} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-4">
        <legend className="px-1 text-sm font-bold text-[#1A1715]">Learners see this when you reply</legend>
        <div className="flex items-center gap-4">
          {details.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
            <img src={details.avatarUrl} alt="Your profile picture" className="h-20 w-20 rounded-full object-cover" />
          ) : (
            <div aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-[#542747] text-2xl font-bold text-white">{form.displayName.trim().slice(0, 1).toUpperCase() || '?'}</div>
          )}
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#1A1715] focus-within:border-[#542747] hover:bg-[#F7F5F2]">
            {details.avatarUrl ? 'Change picture' : 'Add a picture'}
            <input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={(e) => { changePhoto(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('displayName', 'Name', { required: true, minLength: 2, maxLength: 60 })}
          {input('university', 'University', { maxLength: 120, placeholder: 'BUET' })}
        </div>
      </fieldset>

      <fieldset disabled={busy} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-4">
        <legend className="px-1 text-sm font-bold text-[#1A1715]">Private to you</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('subjects', 'Subjects, separated by commas', { placeholder: 'Physics, Math' })}
          {input('studentId', 'Student ID', { maxLength: 40 })}
          {input('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', placeholder: '01XXXXXXXXX' })}
          {input('whatsapp', 'WhatsApp number', { type: 'tel', placeholder: '01XXXXXXXXX' })}
          {input('dateOfBirth', 'Date of birth', { type: 'date' })}
          <label className={label}>Email<input readOnly value={details.email ?? email} className={`${field} h-11 text-[#5C5650]`} /></label>
        </div>
        <label className={label}>Address<textarea rows={2} maxLength={300} value={form.address} onChange={set('address')} className={`${field} py-2`} /></label>
      </fieldset>

      {mentor && (
        <label className={label}>
          About you, for Prep404 staff
          <textarea disabled={busy} rows={3} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} className={`${field} py-2`} />
        </label>
      )}
      {note && <p role={note.ok ? 'status' : 'alert'} className={`text-xs ${note.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{note.text}</p>}
      <button type="submit" disabled={busy || form.displayName.trim().length < 2} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#E85D14] disabled:opacity-50">
        {busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
};
