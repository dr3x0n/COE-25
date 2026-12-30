
"""Role and scope-aware database permission authorization."""

STAFF = {
    'account.self',
    'dashboard.view',
    'notifications.view',
}

STUDENT = STAFF | {
    'academic.view',
    'social.use',
    'events.view',
    'marketplace.use',
    'assistant.use',
}

DB_MANAGED = {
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
    'system.configure',
}

ROLES = {
    'unverified_student': STAFF | {'verification.submit'},
    'verified_student': STUDENT,
    'cr': STUDENT | {'class.manage'},
    'club_leader': STUDENT | {'club.manage'},
    'department_admin': STAFF,
    'lecturer': STAFF | {'teaching.view'},
    'admin': STAFF,
    'super_admin': STAFF,
    'moderator': STAFF,
    'platform_owner': {'*'},
}


class User:
    def __init__(self, me: dict):
        self.id = me['id']
        self.suspended = bool(me.get('suspended', False))

        assignments = list(me.get('roles') or [])

        if not me.get('email_verified') or self.suspended:
            assignments = []
        elif not me.get('student_verified'):
            assignments = [
                a for a in assignments
                if a.get('role') not in (
                    'verified_student',
                    'cr',
                    'club_leader',
                )
            ]
        elif not any(
            a.get('role') == 'verified_student'
            for a in assignments
        ):
            assignments.append({'role': 'verified_student'})

        self.assignments = assignments or [
            {'role': 'unverified_student'}
        ]

        # New RPC returns permission + role + scope information.
        self.permission_grants = [
            grant for grant in (me.get('permission_grants') or [])
            if isinstance(grant, dict)
            and isinstance(grant.get('permission'), str)
        ]

    def _has_db_permission(
        self,
        perm: str,
        scope_id: str | None = None,
    ) -> bool:
        for grant in self.permission_grants:
            if grant.get('permission') != perm:
                continue

            grant_scope = grant.get('scope_id')

            # A null scope is an explicitly global grant.
            if grant_scope is None:
                return True

            # Without a requested scope, allow access to the
            # listing endpoint. The endpoint must filter its rows.
            if scope_id is None:
                return True

            if str(grant_scope) == str(scope_id):
                return True

        return False

    def can(self, perm: str, scope_id: str | None = None) -> bool:
        if self.suspended:
            return False

        if not perm:
            return True

        if any(
            a.get('role') == 'platform_owner'
            for a in self.assignments
        ):
            return True

        if perm in DB_MANAGED:
            return self._has_db_permission(perm, scope_id)

        for assignment in self.assignments:
            role = assignment.get('role')
            grants = ROLES.get(role, set())

            if perm not in grants and '*' not in grants:
                continue

            scope = assignment.get('scope') or {}

            if scope_id is None or not scope:
                return True

            if str(scope.get('id')) == str(scope_id):
                return True

        return False

    def scopes(self, kind: str) -> list[str]:
        return list(dict.fromkeys(
            str(a['scope']['id'])
            for a in self.assignments
            if (a.get('scope') or {}).get('type') == kind
            and a['scope'].get('id') is not None
        ))
