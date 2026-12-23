import type { Session } from '@supabase/supabase-js';

export type EducatorStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface EducatorRoleRecord {
  role: 'teacher' | 'mentor';
  status: EducatorStatus;
  display_name: string;
  institution: string | null;
  subjects: string[];
  languages: Array<'bn' | 'en'>;
  bio: string | null;
  applied_at: string;
  decided_at: string | null;
  decision_reason: string | null;
}

export interface MentorRequestItem {
  id: string;
  subject: string;
  status: 'open' | 'claimed' | 'answered' | 'closed';
  question_id: string | null;
  language: 'bn' | 'en';
  context: { myAttempt?: string | null; hintsSeen?: number };
  mentor_id: string | null;
  /** Asked by this account: another mentor has to take it. */
  own?: boolean;
  messages: number;
  created_at: string;
  updated_at: string;
}

export interface MentorMessage {
  from: 'learner' | 'mentor';
  body: string;
  at: string;
}

export interface ProfileDetails {
  displayName: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  avatarUrl: string | null;
  university: string | null;
  subjects: string[];
  dateOfBirth: string | null;
  studentId: string | null;
  address: string | null;
  /** Fields still empty. */
  missing: string[];
}

/** A piece of the learner's session the mentor chose to show the AI. */
export interface SharedText {
  label: string;
  body: string;
}

export interface AiTurn {
  role: 'user' | 'assistant';
  body: string;
  shared?: SharedText[];
}

export interface MentorStats {
  open: number;
  claimed: number;
  answered: number;
  avg_rating: number | null;
  my_claimed?: number;
  /** Sessions this mentor still holds, answered ones included. */
  my_active?: number;
  my_rating?: number | null;
  my_replies?: number;
}

export const MENTOR_TAB_IDS = ['open', 'mine', 'answered', 'closed', 'all'] as const;
export type MentorTabId = (typeof MENTOR_TAB_IDS)[number];

export interface PortalAccess {
  admin?: string[];
  staff?: string[];
  mentor?: string[];
}

export interface StaffAccessProfile {
  userId: string;
  isStaff: boolean;
  role: string | null;
  isActive: boolean;
  access?: PortalAccess | null;
}

export function resolveMentorTabs(input: {
  isApprovedMentor: boolean;
  isLegacyStaffMentor: boolean;
  staffAccess: Pick<StaffAccessProfile, 'isStaff' | 'isActive' | 'role' | 'access'> | null;
}): MentorTabId[] {
  const { isApprovedMentor, isLegacyStaffMentor, staffAccess } = input;
  const activeStaff = Boolean(staffAccess?.isStaff && staffAccess.isActive !== false);
  if (activeStaff && staffAccess?.role === 'super_admin') {
    return [...MENTOR_TAB_IDS];
  }
  if (activeStaff && staffAccess?.access != null) {
    const allowed = new Set(Array.isArray(staffAccess.access.mentor) ? staffAccess.access.mentor : []);
    return MENTOR_TAB_IDS.filter((id) => allowed.has(id));
  }
  if (isLegacyStaffMentor || isApprovedMentor) {
    return [...MENTOR_TAB_IDS];
  }
  return [];
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/+$/, '');
const MENTOR_STAFF_ROLES = new Set(['question_setter', 'reviewer', 'content_lead', 'admin', 'super_admin']);

export function sessionHasMentorStaffRole(session: Session | null): boolean {
  const role = session?.user?.app_metadata?.prep404_staff_role;
  return typeof role === 'string' && MENTOR_STAFF_ROLES.has(role);
}

export function buildMentorRequestsQuery(opts: { status?: string; mine?: boolean }): string {
  const qs = new URLSearchParams();
  if (opts.status && opts.status !== 'all') qs.set('status', opts.status);
  if (opts.mine) qs.set('mine', 'true');
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const mins = Math.max(1, Math.round((nowMs - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`;
  return `${Math.round(mins / 1440)}d ago`;
}

/** A failed request, with the HTTP status so a page can tell "not allowed" (401/403) from "didn't load". */
export class MentorApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.name = 'MentorApiError'; this.status = status; }
}
export const isNoAccess = (err: unknown) => err instanceof MentorApiError && (err.status === 401 || err.status === 403);

function claims(token: string): { exp?: number; session_id?: string } | null {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

/**
 * The sign-in to send. The library doesn't renew it in a hidden tab or while the computer sleeps, so one that has
 * run out is renewed here. Only within the same session: someone else may have signed in from another tab.
 */
async function currentToken(token: string): Promise<string> {
  const old = claims(token);
  if (!old?.exp || !old.session_id || old.exp * 1000 > Date.now()) return token;
  try {
    const { getSupabaseBrowserClient } = await import('./supabase-client');
    const { data } = await getSupabaseBrowserClient().auth.getSession();
    const next = data.session?.access_token;
    return next && claims(next)?.session_id === old.session_id ? next : token;
  } catch {
    return token;
  }
}

async function reqJson<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${await currentToken(token)}` };
  if (init?.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new MentorApiError(err.message || err.error || `Request failed (${res.status})`, res.status);
  }
  return res.json() as Promise<T>;
}

export const MentorApi = {
  getMyStaffAccess: async (token: string): Promise<StaffAccessProfile | null> => {
    try {
      return await reqJson<StaffAccessProfile>(token, '/api/v2/staff/me');
    } catch {
      return null;
    }
  },

  getMyEducatorRoles: (token: string) =>
    reqJson<{ roles: EducatorRoleRecord[] }>(token, '/api/v2/educators/me'),

  applyAsMentor: (
    token: string,
    payload: { displayName: string; institution?: string; subjects: string[]; languages: Array<'bn' | 'en'>; bio?: string },
  ) =>
    reqJson<{ role: 'mentor'; status: EducatorStatus }>(token, '/api/v2/educators/apply', {
      method: 'POST',
      body: JSON.stringify({ role: 'mentor', ...payload }),
    }),

  /** Your full profile. Learners see only the name, picture and university. */
  myDetails: (token: string) => reqJson<ProfileDetails>(token, '/api/v2/me/details'),

  /** Changes only the fields sent; null empties one. */
  saveMyDetails: (token: string, changes: Partial<Omit<ProfileDetails, 'avatarUrl' | 'missing'>>) =>
    reqJson<ProfileDetails>(token, '/api/v2/me/details', { method: 'PUT', body: JSON.stringify(changes) }),

  saveMyPhoto: (token: string, jpeg: Blob) =>
    reqJson<{ avatarUrl: string }>(token, '/api/v2/me/avatar', { method: 'PUT', body: jpeg, headers: { 'Content-Type': 'image/jpeg' } }),

  /** Your own mentor name, institution and bio, as given when applying. */
  updateMyMentorProfile: (token: string, payload: { displayName?: string; institution?: string | null; bio?: string | null }) =>
    reqJson<Pick<EducatorRoleRecord, 'role' | 'status' | 'display_name' | 'institution' | 'bio'>>(token, '/api/v2/educators/me/mentor', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listRequests: (token: string, opts: { status?: string; mine?: boolean } = {}) =>
    reqJson<{ stats: MentorStats; items: MentorRequestItem[] }>(
      token,
      `/api/v2/management/mentor/requests${buildMentorRequestsQuery(opts)}`,
    ),

  getMessages: (token: string, requestId: string) =>
    reqJson<{ messages: MentorMessage[] }>(token, `/api/v2/management/mentor/requests/${encodeURIComponent(requestId)}/messages`),

  claimRequest: (token: string, requestId: string) =>
    reqJson<{ status: string }>(token, `/api/v2/management/mentor/requests/${encodeURIComponent(requestId)}/claim`, {
      method: 'POST',
      body: '{}',
    }),

  replyToRequest: (token: string, requestId: string, body: string) =>
    reqJson<{ status: string }>(token, `/api/v2/management/mentor/requests/${encodeURIComponent(requestId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  closeRequest: (token: string, requestId: string) =>
    reqJson<{ status: string }>(token, `/api/v2/management/mentor/requests/${encodeURIComponent(requestId)}/close`, {
      method: 'POST',
      body: '{}',
    }),

  /** Starts the AI server if it is asleep, and says whether it is ready to answer. */
  wakeAi: (token: string) =>
    reqJson<{ awake: boolean }>(token, '/api/v2/ai/mentor-chat/wake', { method: 'POST', body: '{}' }),

  /** The mentor's own chat with the AI. Only what is in `turns` reaches the model. */
  askAi: (token: string, payload: { subject: string; turns: AiTurn[] }) =>
    reqJson<{ reply: string }>(token, '/api/v2/ai/mentor-chat', { method: 'POST', body: JSON.stringify(payload) }),
};
