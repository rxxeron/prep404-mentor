export type SetPasswordLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'otp'; tokenHash: string; type: 'invite' | 'recovery' | 'magiclink' | 'email' }
  | { kind: 'code'; code: string }
  | { kind: 'error'; reason: string }
  | { kind: 'missing' };

export type SetPasswordAuthLike = {
  setSession: (params: { access_token: string; refresh_token: string }) => Promise<{ data: { session: unknown }; error: { message?: string } | null }>;
  verifyOtp: (params: { token_hash: string; type: 'invite' | 'recovery' | 'magiclink' | 'email' }) => Promise<{ data: { session: unknown }; error: { message?: string } | null }>;
  exchangeCodeForSession: (code: string) => Promise<{ data: { session: unknown }; error: { message?: string } | null }>;
  getSession: () => Promise<{ data: { session: unknown }; error: { message?: string } | null }>;
};

export const EXPIRED_LINK_MESSAGE =
  'This link has expired or has already been used. Ask your admin to send you a new invitation or password reset link.';

const OTP_TYPES = new Set(['invite', 'recovery', 'magiclink', 'email']);

export function parseSetPasswordLink(loc: { search: string; hash: string }): SetPasswordLink {
  const search = new URLSearchParams(loc.search || '');
  const hash = new URLSearchParams((loc.hash || '').replace(/^#/, ''));

  const error = search.get('error') || hash.get('error') || search.get('error_code') || hash.get('error_code');
  if (error) {
    const desc = search.get('error_description') || hash.get('error_description') || error;
    return { kind: 'error', reason: desc };
  }

  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');
  if (accessToken && refreshToken) {
    return { kind: 'tokens', accessToken, refreshToken };
  }

  const tokenHash = search.get('token_hash');
  const rawType = search.get('type') || 'invite';
  if (tokenHash) {
    const type = (OTP_TYPES.has(rawType) ? rawType : 'invite') as 'invite' | 'recovery' | 'magiclink' | 'email';
    return { kind: 'otp', tokenHash, type };
  }

  const code = search.get('code');
  if (code) {
    return { kind: 'code', code };
  }

  return { kind: 'missing' };
}

export async function establishSessionFromLink(
  auth: SetPasswordAuthLike,
  loc: { search: string; hash: string },
  clearUrl: () => void,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsed = parseSetPasswordLink(loc);
  if (parsed.kind === 'error') {
    clearUrl();
    return { ok: false, message: EXPIRED_LINK_MESSAGE };
  }

  if (parsed.kind === 'missing') {
    const existing = await auth.getSession().catch(() => ({ data: { session: null }, error: null }));
    if (existing.data?.session) return { ok: true };
    return { ok: false, message: EXPIRED_LINK_MESSAGE };
  }

  clearUrl();

  try {
    let result: { data: { session: unknown }; error: { message?: string } | null };
    if (parsed.kind === 'tokens') {
      result = await auth.setSession({ access_token: parsed.accessToken, refresh_token: parsed.refreshToken });
    } else if (parsed.kind === 'otp') {
      result = await auth.verifyOtp({ token_hash: parsed.tokenHash, type: parsed.type });
    } else {
      result = await auth.exchangeCodeForSession(parsed.code);
    }

    if (result.error || !result.data?.session) {
      return { ok: false, message: EXPIRED_LINK_MESSAGE };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: EXPIRED_LINK_MESSAGE };
  }
}
