import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMentorRequestsQuery, formatRelativeTime, sessionHasMentorStaffRole } from '../src/lib/mentor-api.ts';

test('buildMentorRequestsQuery omits all and builds mine filter cleanly', () => {
  assert.equal(buildMentorRequestsQuery({ status: 'all', mine: false }), '');
  assert.equal(buildMentorRequestsQuery({ status: 'open', mine: false }), '?status=open');
  assert.equal(buildMentorRequestsQuery({ status: 'claimed', mine: true }), '?status=claimed&mine=true');
  assert.equal(buildMentorRequestsQuery({ mine: true }), '?mine=true');
});

test('formatRelativeTime formats minutes, hours, and days', () => {
  const base = Date.UTC(2026, 11, 14, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(base - 15 * 60_000).toISOString(), base), '15m ago');
  assert.equal(formatRelativeTime(new Date(base - 180 * 60_000).toISOString(), base), '3h ago');
  assert.equal(formatRelativeTime(new Date(base - 48 * 3600_000).toISOString(), base), '2d ago');
});

test('sessionHasMentorStaffRole checks allowed staff roles only', () => {
  assert.equal(sessionHasMentorStaffRole(null), false);
  assert.equal(sessionHasMentorStaffRole({ user: { app_metadata: { prep404_staff_role: 'support' } } }), false);
  assert.equal(sessionHasMentorStaffRole({ user: { app_metadata: { prep404_staff_role: 'question_setter' } } }), true);
  assert.equal(sessionHasMentorStaffRole({ user: { app_metadata: { prep404_staff_role: 'super_admin' } } }), true);
});
