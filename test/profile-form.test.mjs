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
async function open(extra = {}, details = empty) {
  const sent = [];
  const ui = await mount(MentorWorkspace, { ...props, ...extra }, async (url, init) => {
    const path = new URL(url, 'http://localhost').pathname;
    if (path === '/api/v2/me/details') {
      if (init?.method !== 'PUT') return answer(details);
      const body = JSON.parse(init.body);
      sent.push([path, body]);
      return answer({ ...empty, ...body, missing: ['avatarUrl'] });
    }
    if (path === '/api/v2/educators/me/mentor') {
      const body = JSON.parse(init.body);
      sent.push([path, body]);
      return answer({ role: 'mentor', status: 'approved', display_name: body.displayName, institution: body.institution, bio: body.bio });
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
    ['/api/v2/educators/me/mentor', { displayName: 'Rafi Ahmed', institution: 'BUET', bio: null }],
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
  assert.equal(sent[0][1].displayName, 'Mitu');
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
