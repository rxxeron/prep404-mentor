import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');
const at = new Date().toISOString();
const session = (id, subject, status = 'claimed') => ({ id, subject, status, question_id: null, language: 'en', context: {}, mentor_id: 'm', messages: 2, created_at: at, updated_at: at });
const stats = { open: 0, claimed: 1, answered: 0, avg_rating: null };
const props = { token: 't', displayName: 'Mentor One', email: 'm@example.com', onSignOut: async () => {} };

function server({ chat = () => answer({ reply: 'First part. Second part.' }), awake = () => true, items = [session('a', 'Torque')] } = {}) {
  const asked = []; const replies = []; let wakes = 0;
  const api = async (url, init) => {
    if (url.endsWith('/mentor-chat/wake')) { wakes += 1; return answer({ awake: awake(wakes) }); }
    if (url.endsWith('/mentor-chat')) { asked.push(JSON.parse(init.body)); return chat(asked.length); }
    if (url.endsWith('/messages')) return answer({ messages: [{ from: 'learner', body: 'Why r cross F?', at }, { from: 'learner', body: 'My phone is broken', at }] });
    if (url.endsWith('/reply')) { replies.push(JSON.parse(init.body).body); return answer({ status: 'answered' }); }
    return answer({ stats, items });
  };
  return { api, asked, replies, wakes: () => wakes };
}
const open = async (s, name = 'Torque') => { const ui = await mount(MentorWorkspace, props, s.api); await ui.click(ui.button(name)); return ui; };
const panel = (ui) => [...ui.host.querySelectorAll('[aria-label="AI assistant"]')].find((x) => !x.hidden);
const within = (el, label) => [...el.querySelectorAll('button')].find((b) => b.textContent.includes(label));
const box = (ui) => ui.host.querySelector('#session-reply');

test('the AI gets only the message the mentor shares, and nothing reaches the learner by itself', async () => {
  const s = server(); const ui = await open(s);
  assert.equal(s.asked.length, 0);
  await ui.click(ui.button('Share with AI'));
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain this');
  await ui.click(within(panel(ui), 'Ask'));
  assert.deepEqual(s.asked, [{ subject: 'Torque', turns: [{ role: 'user', body: 'Explain this', shared: [{ label: 'Learner', body: 'Why r cross F?' }] }] }]);
  assert.match(panel(ui).textContent, /First part\. Second part\./);
  assert.doesNotMatch(ui.host.querySelector('[aria-label="Session messages"]').textContent, /First part/);
  assert.equal(box(ui).value, '');
  assert.deepEqual(s.replies, []);
});

test('the mentor takes all of an answer or only the selected part, after their own words', async () => {
  const ui = await open(server());
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain');
  await ui.click(within(panel(ui), 'Ask'));
  await ui.fill(box(ui), 'Hi!');
  const text = [...panel(ui).querySelectorAll('li p')].at(-1).firstChild;
  window.getSelection().setBaseAndExtent(text, 0, text, 'First part.'.length);
  await ui.click(within(panel(ui), 'Add to my reply'));
  assert.equal(box(ui).value, 'Hi!\n\nFirst part.');
  window.getSelection().removeAllRanges();
  await ui.click(within(panel(ui), 'Add to my reply'));
  assert.equal(box(ui).value, 'Hi!\n\nFirst part.\n\nFirst part. Second part.');
});

test('the AI is woken when the session opens, and the panel says when it is ready', async () => {
  let up = false; const s = server({ awake: () => up }); const ui = await open(s);
  assert.equal(s.wakes(), 1);
  assert.match(panel(ui).textContent, /Starting up/);
  up = true;
  await ui.settle(5300);
  assert.match(panel(ui).textContent, /Ready/);
  await ui.settle(5300);
  assert.equal(s.wakes(), 2, 'an open page does not keep the AI server running');
});

test('a failed question goes back in the box with what was shared', async () => {
  const s = server({ chat: () => new Response('{"message":"the tutor is busy"}', { status: 503 }) }); const ui = await open(s);
  await ui.click(ui.button('Share with AI'));
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain this');
  await ui.click(within(panel(ui), 'Ask'));
  assert.match(panel(ui).querySelector('[role=alert]').textContent, /busy/);
  assert.equal(panel(ui).querySelector('textarea').value, 'Explain this');
  assert.match(panel(ui).textContent, /Learner: Why r cross F\?/);
});

test('each session has its own AI chat, even when an answer comes after switching', async () => {
  let finish; const s = server({ items: [session('a', 'Torque'), session('b', 'Vectors')], chat: () => new Promise((done) => { finish = () => done(answer({ reply: 'About torque' })); }) });
  const ui = await open(s);
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain');
  await ui.click(within(panel(ui), 'Ask'));
  await ui.click(ui.button('Vectors'));
  finish(); await ui.settle();
  assert.doesNotMatch(panel(ui).textContent, /About torque/);
  await ui.click(ui.button('Torque'));
  assert.match(panel(ui).textContent, /About torque/);
});

test('a session nobody has taken shows no AI panel', async () => {
  const ui = await open(server({ items: [session('a', 'Torque', 'open')] }));
  assert.equal(panel(ui), undefined);
});

test('a failed question does not wipe what the mentor typed and shared while waiting', async () => {
  let finish; const s = server({ chat: () => new Promise((done) => { finish = () => done(new Response('{"message":"the tutor is busy"}', { status: 503 })); }) });
  const ui = await open(s);
  const share = () => [...ui.host.querySelectorAll('button')].filter((b) => b.textContent.includes('Share with AI'));
  await ui.click(share()[0]);
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain this');
  await ui.click(within(panel(ui), 'Ask'));
  await ui.fill(panel(ui).querySelector('textarea'), 'And this too');
  await ui.click(share().at(-1));
  finish(); await ui.settle();
  assert.equal(panel(ui).querySelector('textarea').value, 'Explain this\nAnd this too');
  assert.match(panel(ui).textContent, /Learner: Why r cross F\?/);
  assert.match(panel(ui).textContent, /Learner: My phone is broken/);
});

test('the AI chat is still there after a visit to Your profile', async () => {
  const ui = await open(server());
  await ui.fill(panel(ui).querySelector('textarea'), 'Explain');
  await ui.click(within(panel(ui), 'Ask'));
  await ui.click(ui.button('Your profile'));
  assert.equal(panel(ui), undefined);
  await ui.click(ui.button('My Sessions'));
  await ui.click(ui.button('Torque'));
  assert.match(panel(ui).textContent, /First part\. Second part\./);
});
