
import { ROLES, ROLE_PERMISSIONS } from './roles.js';

const grants = (role, perm) => {
  const list = ROLE_PERMISSIONS[role] || [];
  return list.includes('*') || list.includes(perm);
};

export function normaliseSession(me) {
  if (!me || !me.id) return null;

  const emailVerified = me.email_verified === true;
  const studentVerified = me.student_verified === true;

  let assignments = (me.roles || []).filter(
    (a) => a && Object.hasOwn(ROLES, a.role)
      && !['guest', 'unverified_student'].includes(a.role)
  );

  if (!emailVerified) {
    assignments = [];
  } else if (!studentVerified) {
    assignments = assignments.filter(
      (a) => !['verified_student', 'cr', 'club_leader'].includes(a.role)
    );
  } else if (!assignments.some((a) => a.role === 'verified_student')) {
    assignments.push({ role: 'verified_student' });
  }

  if (!assignments.length) {
    assignments = [{ role: 'unverified_student' }];
  }

  return {
    id: me.id,
    name: me.name || me.email || 'Student',
    email: me.email || '',
    emailVerified,
    studentVerified,
    assignments,
    permissions: emailVerified ? me.permissions || [] : []
  };
}

export const rolesOf = (session) =>
  session ? [...new Set(session.assignments.map((a) => a.role))] : ['guest'];

export function can(session, perm, scopeId) {
  if (!perm) return true;
  if (!session) return false;

  if (session.permissions?.includes('*') || session.permissions?.includes(perm)) {
    return true;
  }

  return session.assignments.some((a) =>
    grants(a.role, perm) &&
    (scopeId == null || !ROLES[a.role].scope || a.scope?.id === scopeId)
  );
}

export function scopesFor(session, perm, type) {
  const seen = new Map();

  for (const assignment of session?.assignments || []) {
    if (
      assignment.scope &&
      assignment.scope.type === type &&
      grants(assignment.role, perm)
    ) {
      seen.set(assignment.scope.id, assignment.scope);
    }
  }

  return [...seen.values()];
}

const PRIORITY = [
  'platform_owner',
  'super_admin',
  'admin',
  'moderator',
  'department_admin',
  'lecturer',
  'cr',
  'club_leader',
  'verified_student',
  'unverified_student'
];

const MANAGEMENT_ROLES = [
  'platform_owner',
  'super_admin',
  'admin',
  'moderator',
  'department_admin',
  'lecturer'
];

export function homeFor(session) {
  if (!session) return '/';

  const roles = rolesOf(session);

  if (
    roles.includes('verified_student') &&
    !roles.some((role) => MANAGEMENT_ROLES.includes(role))
  ) {
    return '/app/dashboard';
  }

  const primaryRole = PRIORITY.find((role) => roles.includes(role));

  return ROLES[primaryRole]?.home || '/app/dashboard';
}

export function checkAccess(route, session) {
  if (route.guestOnly && session) return 'home';
  if (!route.perm) return 'ok';
  if (!session) return 'login';

  return can(session, route.perm) ? 'ok' : 'forbidden';
}
