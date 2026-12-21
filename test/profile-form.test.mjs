// Dec 2026: mentors asked for a complete profile (picture, university, phone, ...), and learners now see the
// mentor's name, picture and university. The old page only had a mentor name, institution and bio.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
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
      return answer({ ...details, ...body, missing: ['avatarUrl'] });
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

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
delete globalThis.BroadcastChannel; // the sign-in library's channel and refresh timer would keep the test run from ending
after(async () => { await (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient().auth.stopAutoRefresh(); });
const names = { u1: 'Mitu Miss', u2: 'Rafi Sir', u3: 'Tania Apa' };

/** The whole site, signed in as u1; `notify` is what another tab's sign-in does. `hold[id]` delays that person's record. */
async function openSite(hold = {}) {
  const store = (id, n) => {
    const jwt = [{ alg: 'HS256' }, { sub: id, n, exp: 4102444800 }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.c2ln';
    const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id, email: `${id}@example.com`, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: now } };
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session));
    return session;
  };
  store('u1', 1);
  const { auth } = (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient();
  const { default: Page } = await import('../src/app/page.tsx');
  const ui = await mount(Page, {}, async (url, init) => {
    const path = new URL(url, 'http://localhost').pathname;
    if (path === '/api/v2/educators/me') {
      const id = JSON.parse(Buffer.from(new Headers(init.headers).get('authorization').split('.')[1], 'base64url')).sub;
      await hold[id];
      return answer({ roles: [{ ...record, display_name: names[id] }] });
    }
    return answer(path === '/api/v2/me/details' ? empty : inbox);
  });
  const field = (label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label))?.querySelector('input, textarea');
  const notify = async (event, id, n) => {
    if (!id) localStorage.removeItem('sb-example-auth-token');
    await auth._notifyAllSubscribers(event, id ? store(id, n) : null, false);
    await ui.settle();
  };
  const profile = async () => { if (!field('Name')) await ui.click(ui.button('Your profile')); };
  return { ui, field, notify, profile };
}

test('a refreshed sign-in does not wipe typed text; a different account gets its own profile', async () => {
  const { ui, field, notify, profile } = await openSite();
  await profile();
  await ui.fill(field('Address'), 'Dhaka');
  await notify('TOKEN_REFRESHED', 'u1', 2);
  assert.equal(field('Address').value, 'Dhaka');
  await notify('SIGNED_IN', 'u2', 3);
  await profile();
  assert.deepEqual([field('Name').value, field('Address').value, field('Email').value], ['Rafi Sir', '', 'u2@example.com']);
});

test('after a sign-out in another tab, the next person gets their own workspace', async () => {
  const { field, notify, profile } = await openSite();
  await notify('SIGNED_OUT');
  await notify('SIGNED_IN', 'u2', 2);
  await profile();
  assert.deepEqual([field('Name').value, field('Email').value], ['Rafi Sir', 'u2@example.com']);
});

test('a slow load for the previous person does not replace the current one', async () => {
  let release;
  const { ui, field, notify, profile } = await openSite({ u2: new Promise((r) => { release = r; }) });
  await notify('SIGNED_IN', 'u2', 2);
  await notify('SIGNED_IN', 'u3', 3);
  release();
  await ui.settle();
  await profile();
  assert.deepEqual([field('Name').value, field('Email').value], ['Tania Apa', 'u3@example.com']);
});

test('a name or bio changed in another window is kept by the next save', async () => {
  const sent = [];
  let server = { ...empty, displayName: 'Mitu', missing: [] };
  let mentor = { ...record, display_name: 'Mitu', institution: null };
  const { createElement, useState } = await import('react');
  const { ProfileForm } = await import('../src/components/profile-form.tsx');
  const Host = () => { const [m, setM] = useState(mentor); return createElement(ProfileForm, { token: 't', email: 'qa@example.com', mentor: m, onSaved: (r) => setM((p) => ({ ...p, ...r })) }); };
  const ui = await mount(Host, {}, async (url, init) => {
    const body = init?.body && JSON.parse(init.body);
    if (body) sent.push(body);
    if (url.includes('/me/details')) { server = { ...server, ...body }; return answer(server); }
    mentor = { ...mentor, ...(body.displayName && { display_name: body.displayName }), ...('institution' in body && { institution: body.institution }), ...('bio' in body && { bio: body.bio }) };
    return answer(mentor);
  });
  const field = (label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label)).querySelector('input, textarea');
  const save = async () => { await ui.submit(ui.host.querySelector('form')); await ui.settle(); };
  server = { ...server, displayName: 'Rafi' };
  mentor = { ...mentor, display_name: 'Rafi', bio: 'Physics teacher' };
  for (const v of ['Dhaka', 'Khulna']) { await ui.fill(field('Address'), v); await save(); }
  assert.deepEqual(sent.filter((b) => 'address' in b), [{ address: 'Dhaka', email: 'qa@example.com' }, { address: 'Khulna', email: 'qa@example.com' }]);
  assert.equal(field('Name').value, 'Rafi');
  assert.equal(field('About you').value, 'Physics teacher');
  assert.deepEqual([server.displayName, mentor.display_name, mentor.bio], ['Rafi', 'Rafi', 'Physics teacher']);
});
