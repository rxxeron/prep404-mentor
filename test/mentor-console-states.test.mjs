// QA report and console redesign review, Dec 2026: the mentor portal showed "No learner sessions" when the list
// failed to load, had no profile page to fix a mentor's name ("QA E2E Bot"), and showed the learner's typed
// subject as a bare title.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');
const now = new Date().toISOString();
const item = { id: 'req-1', subject: 'hello Bhaiya', status: 'open', question_id: null, language: 'en', context: {}, mentor_id: null, messages: 1, created_at: now, updated_at: now };
const stats = { open: 3, claimed: 7, answered: 42, avg_rating: null, my_claimed: 1, my_rating: 4.5, my_replies: 6 };
const record = { role: 'mentor', status: 'approved', display_name: 'QA E2E Bot', institution: null, subjects: [], languages: ['en'], bio: null, applied_at: now, decided_at: now, decision_reason: null };
const props = { token: 't', displayName: 'QA E2E Bot', email: 'qa@example.com', onSignOut: async () => {}, profile: record };
const down = () => new Response('{"message":"service unavailable"}', { status: 503, headers: { 'content-type': 'application/json' } });

test('an inbox that did not load says so, with no zeros and no "nothing waiting"', async () => {
  const ui = await mount(MentorWorkspace, props, async () => down());
  assert.match(ui.text(), /The inbox didn’t load/);
  assert.doesNotMatch(ui.text(), /No learner sessions|No one is waiting/);
  assert.equal(ui.host.querySelectorAll('[aria-label="Not loaded"]').length, 4, 'every stat card shows it did not load');
  assert.doesNotMatch([...ui.host.querySelectorAll('dd')].map((d) => d.textContent).join(' '), /\b0\b/);
  assert.match(ui.text(), /Couldn’t load/);
  ui.setApi(async () => answer({ stats, items: [item] }));
  await ui.click(ui.button('Try again'));
  assert.match(ui.text(), /Waiting3/);
});

test('an empty queue that did load says what will appear there', async () => {
  const ui = await mount(MentorWorkspace, props, async () => answer({ stats: { ...stats, open: 0 }, items: [] }));
  assert.match(ui.text(), /No one is waiting/);
  assert.match(ui.text(), /Waiting0/);
});

test('a refused inbox shows that the mentor inbox is not part of their access', async () => {
  const ui = await mount(MentorWorkspace, props, async () => refused());
  assert.match(ui.text(), /The mentor inbox isn't part of your role/);
  assert.doesNotMatch(ui.text(), /didn’t load/);
});

test('the learner’s subject is labelled as their subject', async () => {
  const ui = await mount(MentorWorkspace, props, async (url) => (url.endsWith('/messages') ? answer({ messages: [] }) : answer({ stats, items: [item] })));
  assert.match(ui.text(), /Subject ?hello Bhaiya/);
  await ui.click(ui.button('hello Bhaiya'));
  assert.match(ui.text(), /Subject the learner typed ?hello Bhaiya/);
});

test('a mentor can change the name shown on the mentor site', async () => {
  const saved = [];
  let sent;
  const ui = await mount(MentorWorkspace, { ...props, onProfileSaved: (r) => saved.push(r) }, async (url, init) => {
    if (url.endsWith('/api/v2/educators/me/mentor')) {
      sent = { method: init.method, body: JSON.parse(init.body) };
      return answer({ role: 'mentor', status: 'approved', display_name: sent.body.displayName, institution: null, bio: null });
    }
    return answer({ stats, items: [item] });
  });
  await ui.click(ui.button('Your profile'));
  assert.match(ui.text(), /Learners see your replies as “Mentor”/);
  const input = ui.host.querySelector('form input');
  assert.equal(input.value, 'QA E2E Bot');
  await ui.fill(input, ' Prep404 QA Bot ');
  await ui.submit(ui.host.querySelector('form'));
  await ui.settle();
  assert.deepEqual(sent, { method: 'PATCH', body: { displayName: 'Prep404 QA Bot', institution: null, bio: null } });
  assert.equal(saved[0].display_name, 'Prep404 QA Bot');
  assert.match(ui.text(), /Saved\./);
});

test('a staff member without a mentor record is told why there is no name to edit', async () => {
  const ui = await mount(MentorWorkspace, { ...props, profile: null }, async () => answer({ stats, items: [] }));
  await ui.click(ui.button('Your profile'));
  assert.match(ui.text(), /No mentor profile/);
  assert.equal(ui.host.querySelector('form'), null);
});

test('an inbox answer slower than the 5-second poll still shows up', async () => {
  const waiting = [];
  const ui = await mount(MentorWorkspace, props, () => new Promise((done) => waiting.push(done)));
  await ui.settle(5600); // a poll fires while the first answer is still on its way
  waiting[0](answer({ stats, items: [item] }));
  await ui.settle();
  assert.match(ui.text(), /Waiting3/);
  waiting.slice(1).forEach((done) => done(answer({ stats, items: [item] })));
  await ui.unmount();
});
