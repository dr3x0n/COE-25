"""Same map as the frontend's js/auth/roles.js. The database policies are the final check."""
STAFF = {'account.self', 'dashboard.view', 'notifications.view'}
STUDENT = STAFF | {'academic.view', 'social.use', 'events.view', 'marketplace.use', 'assistant.use'}
ADMIN = STAFF | {'admin.view', 'users.manage', 'verification.review', 'departments.manage', 'programmes.manage', 'courses.manage',
                 'courses.create', 'resources.manage', 'assignments.manage', 'announcements.manage', 'events.manage', 'clubs.manage',
                 'moderation.manage', 'reports.view', 'analytics.view', 'audit.view'}
ROLES = {
    'unverified_student': {'account.self', 'dashboard.view', 'verification.submit'},
    'verified_student': STUDENT,
    'cr': STUDENT | {'class.manage'},
    'club_leader': STUDENT | {'club.manage'},
    'department_admin': STAFF | {'department.manage', 'programmes.manage', 'courses.manage', 'courses.create', 'resources.manage'},
    'lecturer': STAFF | {'teaching.view', 'courses.manage', 'resources.manage', 'assignments.manage'},
    'super_admin': ADMIN,
    'platform_owner': {'*'},
}


class User:
    def __init__(self, me: dict):
        self.id = me['id']
        self.suspended = me.get('suspended', False)
        assignments = list(me.get('roles') or [])
        if not me.get('email_verified'):
            assignments = []
        elif not me.get('student_verified'):
            assignments = [a for a in assignments if a['role'] not in ('cr', 'club_leader')]
        else:
            assignments.append({'role': 'verified_student'})
        self.assignments = assignments or [{'role': 'unverified_student'}]

    def can(self, perm: str, scope_id: str | None = None) -> bool:
        for a in self.assignments:
            grants = ROLES.get(a['role'], set())
            if perm not in grants and '*' not in grants:
                continue
            scope = a.get('scope')
            if scope_id is None or not scope or scope['id'] == scope_id:
                return True
        return False

    def scopes(self, kind: str) -> list[str]:
        return [a['scope']['id'] for a in self.assignments if (a.get('scope') or {}).get('type') == kind]
