'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MentorApplication } from '../components/mentor-application';
import { MentorLogin } from '../components/mentor-login';
import { MentorWorkspace } from '../components/mentor-workspace';
import { ErrorState } from '../components/console-ui/states';
import { ensureStaffAccessInSync } from '../lib/access-sync';
import {
  MentorApi,
  resolveMentorTabs,
  sessionHasMentorStaffRole,
  type EducatorRoleRecord,
  type StaffAccessProfile,
} from '../lib/mentor-api';
import { getSupabaseBrowserClient } from '../lib/supabase-client';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/+$/, '');

export default function MentorHomePage() {
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string>('');
  /** The last account loaded here; kept after a sign-out so the next person's sign-in is noticed. */
  const account = useRef<string | null>(null);
  /** Counts loads: a result that arrives after a newer load, or a sign-out, is dropped. */
  const loadId = useRef(0);
  const [isStaffMentor, setIsStaffMentor] = useState(false);
  const [mentorRecord, setMentorRecord] = useState<EducatorRoleRecord | null>(null);
  const [staffAccess, setStaffAccess] = useState<StaffAccessProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncSession = useCallback(async () => {
    const load = ++loadId.current;
    const stale = () => load !== loadId.current;
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      let { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        let fresh = session;
        const out = await ensureStaffAccessInSync(API_BASE, session.access_token, async () => {
          const { data } = await supabase.auth.refreshSession();
          if (data.session) fresh = data.session;
          return data.session?.access_token ?? null;
        });
        if (out.repaired) session = fresh;
        else if (out.error && !stale()) setError(out.error);
      }
      if (stale()) return;
      if (!session?.access_token) {
        setToken(null);
        setMentorRecord(null);
        setStaffAccess(null);
        setIsStaffMentor(false);
        return;
      }
      account.current = session.user.id;
      setToken(session.access_token);
      setEmail(session.user.email || '');
      const staffOk = sessionHasMentorStaffRole(session);
      setIsStaffMentor(staffOk);
      const [{ roles }, access] = await Promise.all([
        MentorApi.getMyEducatorRoles(session.access_token),
        MentorApi.getMyStaffAccess(session.access_token),
      ]);
      if (stale()) return;
      setMentorRecord(roles.find((r) => r.role === 'mentor') ?? null);
      setStaffAccess(access);
    } catch (err) {
      if (!stale()) setError(err instanceof Error ? err.message : 'Unable to load mentor session.');
    } finally {
      if (!stale()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncSession();
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        const id = session?.user.id ?? null;
        if (id && account.current && id !== account.current) {
          // someone else signed in from another tab: load their workspace (outside this callback, which holds the auth lock)
          setTimeout(() => void syncSession(), 0);
          return;
        }
        if (id) {
          account.current = id;
        } else {
          loadId.current++;
          setLoading(false);
        }
        setToken(session?.access_token ?? null);
      });
      return () => subscription.unsubscribe();
    } catch {
      return undefined;
    }
  }, [syncSession]);

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
    setToken(null);
    setMentorRecord(null);
    setStaffAccess(null);
    setIsStaffMentor(false);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] text-[#5C5650]">
        <div className="text-sm font-medium">Loading Prep404 Mentor Portal…</div>
      </main>
    );
  }

  if (error && !token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] p-4 text-rose-700">
        <p role="alert">{error}</p>
      </main>
    );
  }

  if (!token) return <MentorLogin onSignedIn={syncSession} />;

  // the mentor record didn't load: say so, rather than showing the access screen as if they have none
  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] p-4">
        <div className="w-full max-w-md">
          <ErrorState title="Your mentor access didn’t load" description={error} onRetry={() => void syncSession()} />
        </div>
      </main>
    );
  }

  const allowedTabs = resolveMentorTabs({
    isApprovedMentor: mentorRecord?.status === 'approved',
    isLegacyStaffMentor: isStaffMentor,
    staffAccess,
  });

  if (allowedTabs.length > 0) {
    return (
      <MentorWorkspace
        token={token}
        displayName={mentorRecord?.display_name || email}
        email={email}
        onSignOut={handleSignOut}
        profile={mentorRecord}
        onProfileSaved={(r) => setMentorRecord((prev) => (prev ? { ...prev, ...r } : prev))}
        allowedTabs={allowedTabs}
      />
    );
  }

  return (
    <MentorApplication
      token={token}
      email={email}
      record={mentorRecord}
      onUpdated={syncSession}
      onSignOut={handleSignOut}
    />
  );
}
