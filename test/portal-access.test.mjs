import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { resolveMentorTabs } = await import('../src/lib/mentor-api.ts');
const { MentorLogin } = await import('../src/components/mentor-login.tsx');
const { MentorApplication } = await import('../src/components/mentor-application.tsx');
const { MentorWorkspace } = await import('../src/components/mentor-workspace.tsx');

test('resolveMentorTabs follows access.mentor when present and falls back to legacy when null', () => {
  assert.deepEqual(
    resolveMentorTabs({
      isApprovedMentor: true,
      isLegacyStaffMentor: true,
      staffAccess: { isStaff: true, isActive: true, role: 'analyst', access: { mentor: ['open', 'mine'] } },
    }),
    ['open', 'mine'],
  );

  // Explicit access without mentor portal grants no mentor tabs
  assert.deepEqual(
    resolveMentorTabs({
      isApprovedMentor: true,
      isLegacyStaffMentor: true,
      staffAccess: { isStaff: true, isActive: true, role: 'analyst', access: { staff: ['classes'] } },
    }),
    [],
  );

  // Super admin gets all tabs
  assert.deepEqual(
    resolveMentorTabs({
      isApprovedMentor: false,
      isLegacyStaffMentor: false,
      staffAccess: { isStaff: true, isActive: true, role: 'super_admin', access: null },
    }),
    ['open', 'mine', 'answered', 'closed', 'all'],
  );

  // Legacy (access: null) keeps today's behaviour
  assert.deepEqual(
    resolveMentorTabs({
      isApprovedMentor: true,
      isLegacyStaffMentor: false,
      staffAccess: null,
    }),
    ['open', 'mine', 'answered', 'closed', 'all'],
  );
});

test('MentorLogin is sign-in only with no Create account option', async () => {
  const view = await mount(MentorLogin, { onSignedIn: async () => {} }, () => answer({}));
  assert.doesNotMatch(view.text(), /need an account|create mentor account|sign up/i);
  assert.match(view.text(), /sign in/i);
});

test('MentorApplication shows Ask your admin for access instead of an application form', async () => {
  const view = await mount(
    MentorApplication,
    {
      token: 'tok',
      email: 'mentor@prep404.app',
      record: null,
      onUpdated: async () => {},
      onSignOut: async () => {},
    },
    () => answer({}),
  );
  assert.equal(view.host.querySelectorAll('form').length, 0);
  assert.match(view.text(), /ask your admin|admin for access/i);
  assert.doesNotMatch(view.text(), /submit mentor application/i);
});

test('MentorWorkspace shows only the tabs granted in allowedTabs', async () => {
  const view = await mount(
    MentorWorkspace,
    {
      token: 'tok',
      displayName: 'Test Mentor',
      email: 'mentor@prep404.app',
      onSignOut: async () => {},
      allowedTabs: ['mine', 'answered'],
    },
    () => answer({ items: [], stats: { open: 0, claimed: 0, answered: 0, avg_rating: null } }),
  );
  assert.ok(view.button('My Sessions'));
  assert.ok(view.button('Answered'));
  assert.equal(view.button('Inbox (Open)'), undefined);
  assert.equal(view.button('All Threads'), undefined);
});
