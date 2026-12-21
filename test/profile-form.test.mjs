// Dec 2026: mentors asked for a complete profile (picture, university, phone, ...), and learners now see the
// mentor's name, picture and university. The old page only had a mentor name, institution and bio.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');
const now = new Date().toISOString();
const record = { role: 'mentor', status: 'approved', display_name: 'QA E2E Bot', institution: 'BUET', subjects: [], languages: ['en'], bio: null, applied_at: now, decided_at: now, decision_reason: null };
const props = { token: 't', displayName: 'QA E2E Bot', email: 'qa@example.com', onSignOut: async () => {}, profile: record };
const empty = { displayName: null, email: null, phone: null, whatsapp: null, avatarUrl: null, university: null, subjects: [], dateOfBirth: null, studentId: null, address: null, missing: ['displayName', 'phone', 'avatarUrl'] };
const inbox = { stats: { open: 0, claimed: 0, answered: 0, avg_rating: null, my_claimed: 0, my_rating: null, my_replies: 0 }, items: [] };

/** Opens the profile page; `sent` collects every change it saves. */
async function open(extra = {}, details = empty, hold) {
  const sent = [];
  const ui = await mount(MentorWorkspace, { ...props, ...extra }, async (url, init) => {
    const path = new URL(url, 'http://localhost').pathname;
    if (path === '/api/v2/me/details') {
      if (init?.method !== 'PUT') return answer(details);
      await hold;
      const body = JSON.parse(init.body);
      sent.push([path, body]);
      return answer({ ...empty, ...body, missing: ['avatarUrl'] });
    }
    if (path === '/api/v2/educators/me/mentor') {
      const body = JSON.parse(init.body);
      sent.push([path, body]);
      return answer({ role: 'mentor', status: 'approved', display_name: body.displayName, institution: body.institution, bio: body.bio ?? null });
    }
    return answer(inbox);
  });
  await ui.click(ui.button('Your profile'));
  const field = (label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label))?.querySelector('input, textarea');
  const save = async () => { await ui.submit(ui.host.querySelector('form')); await ui.settle(); };
  return { ui, sent, field, save };
}

test('a mentor fills in a complete profile, starting from the name and university they applied with', async () => {
  const saved = [];
  const { ui, sent, field, save } = await open({ onProfileSaved: (r) => saved.push(r) });
  assert.match(ui.text(), /Still to add: name, mobile number, picture\./);
  assert.equal(field('Name').value, 'QA E2E Bot');
  assert.equal(field('University').value, 'BUET');
  for (const [label, value] of [['Name', ' Rafi Ahmed '], ['Subjects', 'Physics, Math, '], ['Mobile', '01712345678'], ['WhatsApp', '01812345678'], ['Date of birth', '2001-02-03'], ['Student ID', '1905001'], ['Address', 'Dhaka']]) {
    await ui.fill(field(label), value);
  }
  await save();
  assert.deepEqual(sent, [
    ['/api/v2/me/details', { displayName: 'Rafi Ahmed', email: 'qa@example.com', university: 'BUET', subjects: ['Physics', 'Math'], phone: '01712345678', whatsapp: '01812345678', dateOfBirth: '2001-02-03', studentId: '1905001', address: 'Dhaka' }],
    ['/api/v2/educators/me/mentor', { displayName: 'Rafi Ahmed' }],
  ]);
  assert.equal(saved[0].display_name, 'Rafi Ahmed');
  assert.match(ui.text(), /Saved\./);
  assert.match(ui.text(), /Still to add: picture\./);
});

test('the page separates what learners see from what stays private', async () => {
  const { ui } = await open();
  const [shown, hidden] = [...ui.host.querySelectorAll('fieldset')].map((f) => f.textContent);
  assert.match(shown, /Learners see this[\s\S]*Name[\s\S]*University/);
  assert.doesNotMatch(shown, /Mobile|Address|Date of birth|Student ID/);
  assert.match(hidden, /Private to you[\s\S]*Mobile[\s\S]*Address/);
});

test('staff who mentor through their role have a profile too, and clearing a field empties it', async () => {
  const { sent, field, save, ui } = await open({ profile: null }, { ...empty, displayName: 'Mitu', phone: '01712345678', missing: [] });
  await ui.fill(field('Mobile'), '');
  await save();
  assert.equal(sent.length, 1, 'no mentor record to update');
  assert.equal(sent[0][1].phone, null);
  assert.ok(!('displayName' in sent[0][1]), 'a name that was not edited is not sent');
});

test('a profile that did not load shows the reason, not an empty form that would erase it', async () => {
  let down = true;
  const ui = await mount(MentorWorkspace, props, async (url) => {
    if (!url.includes('/me/details')) return answer(inbox);
    return down ? new Response('{"message":"service unavailable"}', { status: 503, headers: { 'content-type': 'application/json' } }) : answer(empty);
  });
  await ui.click(ui.button('Your profile'));
  assert.equal(ui.host.querySelector('form'), null);
  assert.match(ui.host.querySelector('[role=alert]').textContent, /service unavailable/);
  down = false;
  await ui.click(ui.button('Try again'));
  assert.ok(ui.host.querySelector('form'));
});

test('fields are locked while saving, so later typing is not lost', async () => {
  let release;
  const { ui, field, save } = await open({}, empty, new Promise((r) => { release = r; }));
  const about = () => [...ui.host.querySelectorAll('form textarea')].at(-1);
  await save();
  for (const el of [field('Name'), field('Address'), about()]) assert.ok(el.matches(':disabled'));
  release(); await ui.settle();
  for (const el of [field('Name'), field('Address'), about()]) assert.ok(!el.matches(':disabled'));
});

test('only edited fields are sent, so a change made in another window is not undone', async () => {
  const { ui, sent, field, save } = await open({}, { ...empty, displayName: 'QA E2E Bot', university: 'BUET', phone: '+8801712345678', subjects: ['Physics'] });
  await ui.fill(field('Address'), 'Dhaka');
  await save();
  assert.deepEqual(sent, [['/api/v2/me/details', { address: 'Dhaka', email: 'qa@example.com' }]]);
});

test('a refreshed sign-in does not wipe typed text; a different account gets its own profile', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
  delete globalThis.BroadcastChannel; // the sign-in library's channel would keep the test run from ending
  const signIn = (id, email, n) => {
    const jwt = [{ alg: 'HS256' }, { sub: id, n, exp: 4102444800 }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.c2ln';
    const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id, email, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: now } };
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session));
    return session;
  };
  let session = signIn('u1', 'mitu@example.com', 1);
  const { auth } = (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient();
  const { default: Page } = await import('../src/app/page.tsx');
  try {
    const ui = await mount(Page, {}, async (url) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/v2/educators/me') return answer({ roles: [{ ...record, display_name: session.user.id === 'u1' ? 'Mitu Miss' : 'Rafi Sir' }] });
      return answer(path === '/api/v2/me/details' ? empty : inbox);
    });
    const field = (label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label))?.querySelector('input, textarea');
    await ui.click(ui.button('Your profile'));
    await ui.fill(field('Address'), 'Dhaka');
    session = signIn('u1', 'mitu@example.com', 2);
    await auth._notifyAllSubscribers('TOKEN_REFRESHED', session, false); await ui.settle();
    assert.equal(field('Address').value, 'Dhaka');
    session = signIn('u2', 'rafi@example.com', 3);
    await auth._notifyAllSubscribers('SIGNED_IN', session, false); await ui.settle();
    if (!field('Name')) await ui.click(ui.button('Your profile'));
    assert.deepEqual([field('Name').value, field('Address').value, field('Email').value], ['Rafi Sir', '', 'rafi@example.com']);
  } finally {
    await auth.stopAutoRefresh();
    localStorage.clear();
  }
});
