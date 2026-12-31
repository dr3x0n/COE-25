
import { ROLES, ROLE_PERMISSIONS } from './roles.js';

const DB_MANAGED = new Set([
  'admin.view',
  'users.view',
  'users.manage',
  'users.invite',
  'users.suspend',
  'verification.submit',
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

function validAssignment(assignment) {
  if (
    !assignment ||
    typeof assignment !== 'object' ||
    !Object.hasOwn(ROLES, assignment.role) ||
    ['guest', 'unverified_student'].includes(assignment.role)
  ) {
    return false;
  }

  const scope = assignment.scope;

  if (scope == null) return true;

  return (
    typeof scope === 'object' &&
    typeof scope.type === 'string' &&
    scope.id != null
  );
}

export function normaliseSession(me) {
  if (!me || typeof me !== 'object' || !me.id) {
    return null;
  }

  const emailVerified = me.email_verified === true;
  const studentVerified = me.student_verified === true;
  const suspended = me.suspended === true;

  let assignments = Array.isArray(me.roles)
    ? me.roles.filter(validAssignment)
    : [];

  if (!emailVerified || suspended) {
    assignments = [];
  } else if (!studentVerified) {
    assignments = assignments.filter(
      ({ role }) =>
        ![
          'verified_student',
          'cr',
          'club_leader'
        ].includes(role)
    );
  } else if (
    !assignments.some(
      ({ role }) => role === 'verified_student'
    )
  ) {
    assignments.push({ role: 'verified_student' });
  }

  if (!assignments.length) {
    assignments = [{ role: 'unverified_student' }];
  }

  const activePermissions = new Set(
    assignments.flatMap(
      ({ role }) => ROLE_PERMISSIONS[role] || []
    )
  );

  const permissions = emailVerified && !suspended &&
    Array.isArray(me.permissions)
    ? me.permissions.filter(
        (permission) =>
          typeof permission === 'string' &&
          activePermissions.has(permission)
      )
    : [];

  const permissionGrants = emailVerified && !suspended &&
    Array.isArray(me.permission_grants)
    ? me.permission_grants.filter((grant) => {
        if (
          !grant ||
          typeof grant.permission !== 'string'
        ) {
          return false;
        }

        // Direct user permission.
        if (grant.role == null) {
          return true;
        }

        // Role-based grant must match an active assignment.
        return assignments.some((assignment) => {
          if (assignment.role !== grant.role) {
            return false;
          }

          const assignmentScope =
            assignment.scope?.id ?? null;

          const grantScope = grant.scope_id ?? null;

          return (
            assignmentScope == null
              ? grantScope == null
              : sameId(assignmentScope, grantScope)
          );
        });
      })
    : [];

  return {
    id: me.id,
    name: me.name || me.email || 'Student',
    email: me.email || '',
    emailVerified,
    studentVerified,
    suspended,
    assignments,
    permissions,
    permissionGrants
  };
}

export const rolesOf = (session) =>
  session && Array.isArray(session.assignments)
    ? [...new Set(
        session.assignments.map(
          (assignment) => assignment.role
        )
      )]
    : ['guest'];

function hasDatabaseGrant(session, perm, scopeId) {
  if (
    !session ||
    !Array.isArray(session.permissionGrants)
  ) {
    return false;
  }

  return session.permissionGrants.some((grant) => {
    if (grant.permission !== perm) return false;

    // Direct user permission.
    if (grant.role == null) {
      return true;
    }

    const assignment = session.assignments.find(
      (item) => item.role === grant.role
    );

    if (!assignment) return false;

    const assignmentScope =
      assignment.scope?.id ?? null;

    const grantScope = grant.scope_id ?? null;

    // Grant must match the active role assignment.
    if (
      assignmentScope == null
        ? grantScope != null
        : !sameId(assignmentScope, grantScope)
    ) {
      return false;
    }

    if (grantScope == null) return true;

    return scopeId == null ||
      sameId(grantScope, scopeId);
  });
}

export function can(session, perm, scopeId) {
  if (!perm) return true;

  if (
    !session ||
    session.suspended ||
    !session.emailVerified
  ) {
    return false;
  }

  const roles = rolesOf(session);

  if (roles.includes('platform_owner')) {
    return true;
  }

  if (DB_MANAGED.has(perm)) {
    return hasDatabaseGrant(session, perm, scopeId);
  }

  return session.assignments.some((assignment) => {
    if (!grants(assignment.role, perm)) {
      return false;
    }

    const scope = assignment.scope;

    if (scopeId == null || !scope) {
      return true;
    }

    return sameId(scope.id, scopeId);
  });
}

export function scopesFor(session, perm, type) {
  if (
    !session ||
    session.suspended ||
    !session.emailVerified
  ) {
    return [];
  }

  const seen = new Map();

  for (const assignment of session.assignments || []) {
    if (
      assignment.scope &&
      assignment.scope.type === type &&
      grants(assignment.role, perm)
    ) {
      seen.set(
        String(assignment.scope.id),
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
  if (!session || session.suspended) {
    return '/';
  }

  if (!session.emailVerified) {
    return '/';
  }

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
  if (route.guestOnly && session) {
    return 'home';
  }

  if (!session) {
    return route.perm ? 'login' : 'ok';
  }

  if (session.suspended) {
    return 'forbidden';
  }

  if (!session.emailVerified) {
    return route.perm ? 'forbidden' : 'ok';
  }

  if (!route.perm) {
    return 'ok';
  }

  return can(session, route.perm)
    ? 'ok'
    : 'forbidden';
}
