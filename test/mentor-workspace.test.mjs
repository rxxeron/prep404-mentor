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
    if (action === 'wake') return answer({ awake: true });            // the AI server, not the learner's session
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

test('a sent reply is shown once while the queue is still reloading', async () => {
  const { api } = server();
  const ui = await openThread(api);
  await ui.fill(box(ui), 'Use the right-hand rule');
  ui.setApi((url, init) => (/requests(\?|$)/.test(url) ? new Promise(() => {}) : api(url, init)));
  await ui.click(ui.button('Send reply'));
  assert.equal(log(ui).split('Use the right-hand rule').length, 2);
});

test('a refresh that started before the send can’t add a second copy', async () => {
  const saved = { from: 'mentor', body: 'Use the right-hand rule', at: now };
  let loads = 0, finishPoll, finishSend;
  const { api } = server({
    messages: () => {
      loads += 1;
      if (loads === 1) return answer({ messages: [question] });
      if (loads === 2) return new Promise((done) => { finishPoll = () => done(answer({ messages: [question, saved] })); });
      return new Response('{}', { status: 500 });
    },
    reply: () => new Promise((done) => { finishSend = () => done(answer({ status: 'answered' })); }),
  });
  const ui = await openThread(api);
  await ui.settle(5200);
  assert.equal(loads, 2);
  await ui.fill(box(ui), saved.body);
  await ui.click(ui.button('Send reply'));
  finishPoll();
  await ui.settle();
  finishSend();
  await ui.settle();
  assert.equal(log(ui).split(saved.body).length, 2);
});

test('a slow answer for one thread doesn’t replace the thread now open', async () => {
  const other = { ...item, id: 'req-other', subject: 'Optics' };
  let finishFirst;
  const ui = await mount(MentorWorkspace, props, async (url) => {
    if (url.includes('req-other/')) return answer({ messages: [{ ...question, body: 'What is a lens?' }] });
    if (url.includes('/messages')) return new Promise((done) => { finishFirst = () => done(answer({ messages: [question] })); });
    return answer({ stats, items: [item, other] });
  });
  await ui.click(ui.button('Torque'));
  await ui.click(ui.button('Optics'));
  finishFirst();
  await ui.settle();
  assert.match(log(ui), /What is a lens/);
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

test('My Sessions keeps a session after your reply, until it ends', async () => {
  const urls = [];
  const items = [{ ...item, id: 'a', subject: 'Answered one', status: 'answered' }, { ...item, id: 'b', subject: 'Ended one', status: 'closed' }];
  const ui = await mount(MentorWorkspace, props, async (url) => { urls.push(url); return answer({ stats: { ...stats, my_claimed: 0, my_active: 1 }, items }); });
  await ui.click(ui.button('My Sessions'));
  assert.match(urls.at(-1), /mine=true/);
  assert.doesNotMatch(urls.at(-1), /status=/);
  assert.match(ui.text(), /Answered one/);
  assert.doesNotMatch(ui.text(), /Ended one/);
  assert.match(ui.button('My Sessions').textContent, /My Sessions1$/);
  await ui.unmount();
});

test('your own question can’t be taken by you, and says why', async () => {
  const open = { ...item, status: 'open' };
  for (const [own, sees] of [[true, /another mentor has to take it/], [false, /Connect & Take Session/]]) {
    const ui = await mount(MentorWorkspace, props, async (url) =>
      (/messages/.test(url) ? answer({ messages: [question] }) : answer({ stats, items: [{ ...open, own }] })));
    await ui.click(ui.button('Torque'));
    assert.match(ui.text(), sees);
    if (own) assert.doesNotMatch(ui.text(), /Connect & Take Session/);
    await ui.unmount();
  }
});
