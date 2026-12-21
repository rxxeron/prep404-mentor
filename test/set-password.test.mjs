import assert from 'node:assert/strict';
import test from 'node:test';
import { establishSessionFromLink, parseSetPasswordLink } from '../src/lib/set-password.ts';
import { ensureStaffAccessInSync } from '../src/lib/access-sync.ts';

test('parseSetPasswordLink handles hash tokens, token_hash OTP, PKCE code, and errors', () => {
  assert.deepEqual(
    parseSetPasswordLink({ search: '', hash: '#access_token=at&refresh_token=rt' }),
    { kind: 'tokens', accessToken: 'at', refreshToken: 'rt' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?token_hash=th&type=invite', hash: '' }),
    { kind: 'otp', tokenHash: 'th', type: 'invite' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?code=pkce1', hash: '' }),
    { kind: 'code', code: 'pkce1' },
  );
  assert.equal(parseSetPasswordLink({ search: '', hash: '#error=access_denied' }).kind, 'error');
});

test('establishSessionFromLink calls auth and reports expired links with admin guidance', async () => {
  const auth = {
    setSession: async () => ({ data: { session: { ok: 1 } }, error: null }),
    verifyOtp: async () => ({ data: { session: null }, error: { message: 'expired' } }),
    exchangeCodeForSession: async () => ({ data: { session: { ok: 1 } }, error: null }),
    getSession: async () => ({ data: { session: null }, error: null }),
  };

  let cleared = 0;
  const ok = await establishSessionFromLink(auth, { search: '?code=c1', hash: '' }, () => { cleared++; });
  assert.equal(ok.ok, true);
  assert.equal(cleared, 1);

  const expired = await establishSessionFromLink(auth, { search: '?token_hash=old&type=invite', hash: '' }, () => {});
  assert.equal(expired.ok, false);
  assert.match(expired.message, /expired|already been used/i);
  assert.match(expired.message, /admin/i);
});

test('ensureStaffAccessInSync repairs a stale mentor staff sign-in', async () => {
  let meCalls = 0;
  let resynced = false;
  const fakeFetch = async (url, init) => {
    if (String(url).endsWith('/api/v2/staff/me/resync') && init?.method === 'POST') {
      resynced = true;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    meCalls++;
    return new Response(JSON.stringify({ isStaff: true, sessionInSync: meCalls > 1 }), { status: 200 });
  };
  const out = await ensureStaffAccessInSync('https://api.prep404.app', 'old-tok', async () => 'new-tok', fakeFetch);
  assert.equal(resynced, true);
  assert.equal(out.repaired, true);
  assert.equal(out.token, 'new-tok');
});
