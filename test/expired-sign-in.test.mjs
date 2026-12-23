// The queue reloads every 5 seconds, also in a hidden tab, where the library doesn't renew the sign-in. After an hour
// in the background the list was emptied and said "no access", and an open conversation kept an error.
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { answer, mount } from './helpers/render.mjs';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://signin.test';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'public';
delete globalThis.BroadcastChannel;                                   // would keep the test process open

const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');
const seconds = Math.floor(Date.now() / 1000);
const signIn = (session_id, exp) => `h.${Buffer.from(JSON.stringify({ sub: 'mentor', session_id, exp })).toString('base64url')}.s`;
const ranOut = signIn('s1', seconds - 300);
const renewed = signIn('s1', seconds + 3600);
const now = new Date().toISOString();
const item = { id: 'req-12345678', subject: 'Torque', status: 'claimed', question_id: null, language: 'bn', context: {}, mentor_id: 'm', messages: 1, created_at: now, updated_at: now };
const stats = { open: 3, claimed: 7, answered: 42, avg_rating: 2.5, my_claimed: 1, my_rating: 4.5, my_replies: 6 };
const props = (token) => ({ token, displayName: 'Mentor One', email: 'm@example.com', onSignOut: async () => {} });

let sent, renewals, next;
beforeEach(() => {
  sent = []; renewals = 0; next = renewed;
  localStorage.setItem('sb-signin-auth-token', JSON.stringify({
    access_token: ranOut, refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, expires_at: seconds - 300, user: { id: 'mentor' },
  }));
});
async function api(url, init) {
  if (url.includes('/auth/v1/token')) {
    renewals++;
    return answer({ access_token: next, refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, expires_at: seconds + 3600, user: { id: 'mentor' } });
  }
  const token = new Headers(init?.headers).get('authorization')?.slice(7);
  if (url.endsWith('/wake')) return answer({ awake: true });
  sent.push(token);
  if (token !== renewed) return new Response('{"message":"unauthorized"}', { status: 401 });
  return url.endsWith('/messages') ? answer({ messages: [{ from: 'learner', body: 'Why?', at: now }] }) : answer({ stats, items: [item] });
}

test('a sign-in that has run out is renewed before the queue and a conversation load', async () => {
  const ui = await mount(MentorWorkspace, props(ranOut), api);
  await ui.click(ui.button('Torque'));
  assert.match(ui.host.querySelector('ol').textContent, /Why\?/);
  assert.equal(ui.host.querySelector('[role=alert]'), null);
  assert.equal(renewals, 1);
  assert.deepEqual([...new Set(sent)], [renewed]);
});

test('a request is never sent with the sign-in of someone who signed in from another tab', async () => {
  next = signIn('s2', seconds + 3600);
  localStorage.setItem('sb-signin-auth-token', JSON.stringify({
    access_token: next, refresh_token: 'r3', token_type: 'bearer', expires_in: 3600, expires_at: seconds + 3600, user: { id: 'someone else' },
  }));
  const ui = await mount(MentorWorkspace, props(ranOut), api);
  assert.deepEqual([...new Set(sent)], [ranOut]);
  assert.equal(ui.button('Torque'), undefined);
});

test('a sign-in that still holds is sent as it is', async () => {
  const ui = await mount(MentorWorkspace, props(renewed), api);
  assert.ok(ui.button('Torque'));
  assert.equal(renewals, 0);
  assert.deepEqual([...new Set(sent)], [renewed]);
});
