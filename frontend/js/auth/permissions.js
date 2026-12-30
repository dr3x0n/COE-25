
import { ROLES, ROLE_PERMISSIONS } from './roles.js';

const DB_MANAGED = new Set([
  'admin.view',
  'users.view',
  'users.manage',
  'users.invite',
  'users.suspend',
  'verification.review',
  'departments.manage',
  'programmes.manage',
  'courses.manage',
  'courses.create',
  'resources.manage',
  'assignments.manage',
  'announcements.manage',
  'events.manage',
  'clubs.manage',
  'moderation.manage',
  'posts.moderate',
  'reports.view',
  'analytics.view',
  'audit.view',
  'audit_logs.view',
  'roles.manage',
  'system.configure'
]);

const grants = (role, perm) => {
  const list = ROLE_PERMISSIONS[role] || [];
  return list.includes('*') || list.includes(perm);
};

const sameId = (a, b) =>
  a != null && b != null && String(a) === String(b);

export function normaliseSession(me) {
  if (!me || !me.id) return null;

  const emailVerified = me.email_verified === true;
  const studentVerified = me.student_verified === true;
  const suspended = me.suspended === true;

  let assignments = (me.roles || []).filter(
    (assignment) =>
      assignment &&
      Object.hasOwn(ROLES, assignment.role) &&
      !['guest', 'unverified_student'].includes(assignment.role)
  );

  if (!emailVerified || suspended) {
    assignments = [];
  } else if (!studentVerified) {
    assignments = assignments.filter(
      (assignment) =>
        ![
          'verified_student',
          'cr',
          'club_leader'
        ].includes(assignment.role)
    );
  } else if (
    !assignments.some(
      (assignment) => assignment.role === 'verified_student'
    )
  ) {
    assignments.push({ role: 'verified_student' });
  }

  if (!assignments.length) {
    assignments = [{ role: 'unverified_student' }];
  }

  const permissions = Array.isArray(me.permissions)
    ? me.permissions.filter(
        (permission) => typeof permission === 'string'
      )
    : [];

  const permissionGrants = Array.isArray(me.permission_grants)
    ? me.permission_grants.filter(
        (grant) =>
          grant &&
          typeof grant.permission === 'string' &&
          (
            grant.role == null ||
            assignments.some(
              (assignment) =>
                assignment.role === grant.role &&
                (
                  grant.scope_id == null
                    ? !assignment.scope
                    : sameId(
                        assignment.scope?.id,
                        grant.scope_id
                      )
                )
            )
          )
      )
    : [];

  return {
    id: me.id,
    name: me.name || me.email || 'Student',
    email: me.email || '',
    emailVerified,
    studentVerified,
    suspended,
    assignments,
    permissions: emailVerified && !suspended ? permissions : [],
    permissionGrants:
      emailVerified && !suspended ? permissionGrants : []
  };
}

export const rolesOf = (session) =>
  session
    ? [...new Set(
        session.assignments.map(
          (assignment) => assignment.role
        )
      )]
    : ['guest'];

function hasDatabaseGrant(session, perm, scopeId) {
  const grantsForPermission = (
    session.permissionGrants || []
  ).filter((grant) => grant.permission === perm);

  return grantsForPermission.some((grant) => {
    // Direct user permission (user_permissions table).
    if (grant.role == null) return true;

    const assignment = session.assignments.find(
      (item) => item.role === grant.role
    );

    if (!assignment) return false;

    const assignmentScope = assignment.scope?.id ?? null;
    const grantScope = grant.scope_id ?? null;

    // Grant and active assignment must have matching scope.
    if (
      assignmentScope != null &&
      !sameId(assignmentScope, grantScope)
    ) {
      return false;
    }

    if (
      assignmentScope == null &&
      grantScope != null
    ) {
      return false;
    }

    // A global grant applies globally.
    if (grantScope == null) return true;

    // A scoped grant applies only to its matching scope.
    if (scopeId == null) return true;

    return sameId(grantScope, scopeId);
  });
}

export function can(session, perm, scopeId) {
  if (!perm) return true;
  if (!session || session.suspended) return false;

  const roles = rolesOf(session);

  if (roles.includes('platform_owner')) return true;

  if (DB_MANAGED.has(perm)) {
    return hasDatabaseGrant(session, perm, scopeId);
  }

  return session.assignments.some((assignment) => {
    if (!grants(assignment.role, perm)) return false;

    const scope = assignment.scope;

    if (scopeId == null || !scope) return true;

    return sameId(scope.id, scopeId);
  });
}

export function scopesFor(session, perm, type) {
  if (!session || session.suspended) return [];

  const seen = new Map();

  for (const assignment of session.assignments || []) {
    if (
      assignment.scope &&
      assignment.scope.type === type &&
      grants(assignment.role, perm)
    ) {
      seen.set(
        assignment.scope.id,
        assignment.scope
      );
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
  if (!session || session.suspended) return '/';

  const roles = rolesOf(session);

  if (
    roles.includes('verified_student') &&
    !roles.some(
      (role) => MANAGEMENT_ROLES.includes(role)
    )
  ) {
    return '/app/dashboard';
  }

  const primaryRole = PRIORITY.find(
    (role) => roles.includes(role)
  );

  return ROLES[primaryRole]?.home || '/app/dashboard';
}

export function checkAccess(route, session) {
  if (route.guestOnly && session) return 'home';

  if (!route.perm) {
    return session?.suspended ? 'forbidden' : 'ok';
  }

  if (!session) return 'login';
  if (session.suspended) return 'forbidden';

  return can(session, route.perm) ? 'ok' : 'forbidden';
}
