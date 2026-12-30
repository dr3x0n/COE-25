import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseSession, can, checkAccess, homeFor, rolesOf, scopesFor } from '../js/auth/permissions.js';

const me = (roles = [], extra = {}) => normaliseSession({ id: '1', email_verified: true, student_verified: true, roles, ...extra });
const cr = (id) => ({ role: 'cr', scope: { type: 'class', id } });

test('guest has no permissions', () => {
  assert.equal(can(null, 'dashboard.view'), false);
  assert.equal(checkAccess({ perm: 'academic.view' }, null), 'login');
  assert.equal(checkAccess({ perm: null }, null), 'ok');
});
test('unverified student is limited to account and verification', () => {
  const s = me([cr('a')], { student_verified: false });
  assert.deepEqual(rolesOf(s), ['unverified_student']);
  assert.ok(can(s, 'account.self') && can(s, 'verification.submit'));
  assert.equal(can(s, 'social.use'), false);
  assert.equal(can(s, 'class.manage'), false);
});
test('unverified email drops every role, including staff', () => {
  assert.deepEqual(rolesOf(me([{ role: 'platform_owner' }], { email_verified: false })), ['unverified_student']);
});
test('unknown roles are ignored', () => {
  assert.deepEqual(rolesOf(me([{ role: 'root' }, { role: 'toString' }])), ['verified_student']);
});
test('scopes limit leaders to what they are assigned', () => {
  const s = me([cr('a'), { role: 'club_leader', scope: { type: 'club', id: 'x' } }]);
  assert.ok(can(s, 'class.manage', 'a') && can(s, 'club.manage', 'x'));
  assert.equal(can(s, 'class.manage', 'b'), false);
  assert.equal(can(s, 'class.manage', 'x'), false);
  assert.deepEqual(scopesFor(s, 'class.manage', 'class').map((x) => x.id), ['a']);
  assert.equal(homeFor(s), '/app/dashboard');
});
test('only the platform owner configures roles and system', () => {
  const sa = me([{ role: 'super_admin' }], { student_verified: false });
  const po = me([{ role: 'platform_owner' }], { student_verified: false });
  for (const p of ['roles.manage', 'system.configure']) { assert.equal(can(sa, p), false); assert.ok(can(po, p)); }
  assert.ok(can(sa, 'users.manage'));
  assert.equal(homeFor(sa), '/admin');
});
test('lecturer and department admin', () => {
  const l = me([{ role: 'lecturer', scope: { type: 'course', id: 'c1' } }], { student_verified: false });
  assert.ok(can(l, 'assignments.manage', 'c1'));
  assert.equal(can(l, 'courses.create'), false);
  assert.equal(can(l, 'social.use'), false);
  const d = me([{ role: 'department_admin', scope: { type: 'department', id: 'd1' } }], { student_verified: false });
  assert.ok(can(d, 'department.manage', 'd1'));
  assert.equal(can(d, 'department.manage', 'd2'), false);
  assert.equal(can(d, 'users.manage'), false);
});
