import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');
const now = new Date().toISOString();
const item = { id: 'req-12345678', subject: 'Torque', status: 'claimed', question_id: null, language: 'bn', context: {}, mentor_id: 'm', messages: 1, created_at: now, updated_at: now };
const stats = { open: 3, claimed: 7, answered: 42, avg_rating: 2.5, my_claimed: 1, my_rating: 4.5, my_replies: 6 };
const question = { from: 'learner', body: 'Why is torque perpendicular?', at: now };
const props = { token: 't', displayName: 'Mentor One', email: 'm@example.com', onSignOut: async () => {} };

/** A server that keeps the thread; `overrides` replaces single actions. */
function server(overrides = {}) {
  const thread = [question];
  const calls = [];
  const api = async (url, init) => {
    const action = url.split('/').pop().split('?')[0];
    if (init?.method === 'POST') calls.push(action);
    if (overrides[action]) return overrides[action](thread);
    if (action === 'messages') return answer({ messages: [...thread] });
    if (action === 'reply') { thread.push({ from: 'mentor', body: JSON.parse(init.body).body, at: now }); return answer({ status: 'answered' }); }
    if (action === 'close') return answer({ status: 'closed' });
    return answer({ stats, items: [item] });
  };
  return { api, calls };
}
async function openThread(api) {
  const ui = await mount(MentorWorkspace, props, api);
  await ui.click(ui.button('Torque'));
  return ui;
}
const log = (ui) => ui.host.querySelector('ol').textContent;
const box = (ui) => ui.host.querySelector('#session-reply');

test('the tiles marked as yours show your own numbers, not everyone’s', async () => {
  const ui = await mount(MentorWorkspace, props, server().api);
  assert.match(ui.text(), /Your replies6Sent by you/);
  assert.match(ui.text(), /Your rating4.5 ★/);
  assert.doesNotMatch(ui.text(), /Total replies sent/);
  assert.match(ui.button('My Sessions').textContent, /My Sessions1$/);
});

test('a reply appears while it is still being sent, once', async () => {
  let finish;
  const { api } = server({ reply: (thread) => new Promise((done) => {
    finish = () => { thread.push({ from: 'mentor', body: 'Use the right-hand rule', at: now }); done(answer({ status: 'answered' })); };
  }) });
  const ui = await openThread(api);
  await ui.fill(box(ui), 'Use the right-hand rule');
  await ui.click(ui.button('Send reply'));
  assert.match(log(ui), /Sending….*Use the right-hand rule/);
  assert.equal(box(ui).value, '');
  finish();
  await ui.settle();
  assert.equal(log(ui).split('Use the right-hand rule').length, 2);
  assert.doesNotMatch(log(ui), /Sending/);
});

test('a reply that fails goes back in the box', async () => {
  const { api } = server({ reply: () => new Response('{"message":"closed"}', { status: 409 }) });
  const ui = await openThread(api);
  await ui.fill(box(ui), 'Use the right-hand rule');
  await ui.click(ui.button('Send reply'));
  assert.equal(box(ui).value, 'Use the right-hand rule');
  assert.doesNotMatch(log(ui), /right-hand/);
  assert.match(ui.host.querySelector('[role=alert]').textContent, /closed/);
});

test('a sent reply stays on screen when the conversation can’t be reloaded', async () => {
  let loads = 0;
  const { api } = server({ messages: () => (loads++ ? new Response('{}', { status: 500 }) : answer({ messages: [question] })) });
  const ui = await openThread(api);
  await ui.fill(box(ui), 'Use the right-hand rule');
  await ui.click(ui.button('Send reply'));
  assert.match(log(ui), /Use the right-hand rule/);
  assert.equal(box(ui).value, '');
});

test('End session asks first', async () => {
  const { api, calls } = server();
  const ui = await openThread(api);
  let asked = '';
  window.confirm = (text) => { asked = text; return false; };
  await ui.click(ui.button('End session'));
  assert.match(asked, /can no longer reply/);
  assert.deepEqual(calls, []);
  window.confirm = () => true;
  await ui.click(ui.button('End session'));
  assert.deepEqual(calls, ['close']);
});
