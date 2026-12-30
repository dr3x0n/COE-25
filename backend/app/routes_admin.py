
from .core import as_date, as_id, eq, lookup, one, search
from .errors import ApiError
from .router import route


def crud(name, perm, table, view, values, column='title', order=None,
         extra=lambda req: [], create_perm=None, delete_perm=None,
         on_create=None):

    path = f'/admin/{name}'

    def is_global_admin(req):
        return req.user.can('admin.view')

    def scope_filter(req):
        if is_global_admin(req):
            return []

        if name == 'departments':
            scopes = req.user.scopes('department')
            return [('id', f'in.({",".join(scopes)})')] if scopes else [
                ('id', 'eq.00000000-0000-0000-0000-000000000000')
            ]

        if name == 'programmes':
            scopes = req.user.scopes('department')
            return [('department_id', f'in.({",".join(scopes)})')] if scopes else [
                ('id', 'eq.00000000-0000-0000-0000-000000000000')
            ]

        if name == 'courses':
            scopes = req.user.scopes('course')
            return [('id', f'in.({",".join(scopes)})')] if scopes else []

        if name in ('resources', 'assignments'):
            scopes = req.user.scopes('course')
            return [('course_id', f'in.({",".join(scopes)})')] if scopes else []

        return []

    def need_item(req, iid):
        item_id = as_id(iid)

        if name == 'departments':
            req.need('departments.manage', item_id)
            return

        if name == 'programmes':
            row = one(req.db.select(table, [eq('id', item_id)]))
            req.need('programmes.manage', row['department_id'])
            return

        if name == 'courses':
            row = one(req.db.select(table, [eq('id', item_id)]))
            req.need('courses.manage', item_id)
            return

        if name in ('resources', 'assignments'):
            row = one(req.db.select(table, [eq('id', item_id)]))
            req.need(perm, row['course_id'])
            return

        if name == 'announcements':
            row = one(req.db.select(table, [eq('id', item_id)]))
            if row.get('class_id'):
                raise ApiError(403, 'Class announcements must be managed from the class dashboard.')
            req.need(perm)
            return

        if name == 'events':
            row = one(req.db.select(table, [eq('id', item_id)]))
            if row.get('scope_type') is not None:
                raise ApiError(403, 'Scoped events must be managed from their respective dashboard.')
            req.need(perm)
            return

        req.need(perm)

    @route('GET', path)
    def listing(req):
        req.need(perm)
        return req.db.select(
            view,
            extra(req) + scope_filter(req) + search(req, column),
            order=order
        )

    @route('GET', path + '/{id}')
    def get(req, iid):
        need_item(req, iid)
        return one(req.db.select(view, [eq('id', as_id(iid))]))

    if not values:
        return

    @route('POST', path)
    def create(req):
        row = {
            **values(req),
            **(on_create(req) if on_create else {})
        }

        if name == 'departments':
            req.need('admin.view')
        elif name == 'programmes':
            req.need('programmes.manage', row['department_id'])
        elif name == 'courses':
            req.need(create_perm or perm, row['programme_id'])
        elif name in ('resources', 'assignments'):
            req.need(create_perm or perm, row['course_id'])
        else:
            req.need(create_perm or perm)

        req.db.insert(table, row)
        return {'ok': True}

    @route('PATCH', path + '/{id}')
    def change(req, iid):
        need_item(req, iid)
        row = values(req)

        if name == 'programmes':
            req.need('programmes.manage', row['department_id'])

        elif name == 'courses':
            req.need('courses.manage', row['programme_id'])

        elif name in ('resources', 'assignments'):
            req.need(perm, row['course_id'])

        one(req.db.update(table, [eq('id', as_id(iid))], row))
        return {'ok': True}

    @route('DELETE', path + '/{id}')
    def remove(req, iid):
        if name in ('departments', 'programmes', 'courses',
                    'resources', 'assignments', 'announcements', 'events'):
            need_item(req, iid)
        else:
            req.need(delete_perm or create_perm or perm)

        one(req.db.delete(table, [eq('id', as_id(iid))]))
        return {'ok': True}


def department(req):
    row = {
        'name': req.text('name', 160),
        'head': req.text('head', 160)
    }
    if 'description' in req.body:
        row['description'] = req.text('description', 2000, required=False)
    return row


def programme(req):
    return {
        'name': req.text('name', 160),
        'level': req.choice('level', ['Certificate', 'Diploma', 'Bachelor', 'Master']),
        'department_id': lookup(
            req.db, 'departments', 'name',
            req.text('department', 160), 'department'
        )
    }


def course(req):
    return {
        'code': req.text('code', 30),
        'name': req.text('name', 160),
        'programme_id': lookup(
            req.db, 'programmes', 'name',
            req.text('programme', 160), 'programme'
        )
    }


def course_id(req):
    return lookup(
        req.db, 'courses', 'code',
        req.text('course', 30), 'course code'
    )


def resource(req):
    row = {
        'title': req.text('title', 160),
        'course_id': course_id(req)
    }
    path = req.upload('file', 'resources', required=False)
    if path:
        row['file_path'] = path
    return row


def assignment(req):
    return {
        'title': req.text('title', 160),
        'course_id': course_id(req),
        'due': as_date(req.text('due')),
        'instructions': req.text('instructions')
    }


def announcement(req):
    return {
        'title': req.text('title', 160),
        'body': req.text('body'),
        'audience': req.choice('audience', ['Everyone', 'Students', 'Staff'])
    }


def event(req):
    return {
        'title': req.text('title', 160),
        'date': as_date(req.text('date')),
        'venue': req.text('venue', 160)
    }


def club(req):
    return {
        'name': req.text('name', 120),
        'leader_email': req.text('leader', 200).lower()
    }


manageable = lambda req: [('manageable', 'is.true')]

crud('departments', 'departments.manage', 'departments',
     'v_departments', department, 'name', 'name')

crud('programmes', 'programmes.manage', 'programmes',
     'v_programmes', programme, 'name', 'name')

crud('courses', 'courses.manage', 'courses',
     'v_courses', course, 'name', 'code',
     manageable, create_perm='courses.create')

crud('resources', 'resources.manage', 'materials',
     'v_materials', resource, extra=manageable)

crud('assignments', 'assignments.manage', 'assignments',
     'v_assignments', assignment, order='due', extra=manageable)

crud('announcements', 'announcements.manage', 'announcements',
     'announcements', announcement, order='date.desc',
     extra=lambda r: [('class_id', 'is.null')])

crud('events', 'events.manage', 'events',
     'events', event, order='date',
     extra=lambda r: [('scope_type', 'is.null')])

crud('clubs', 'clubs.manage', 'clubs',
     'v_clubs', club, 'name', 'name')

crud('users', 'users.manage', None, 'v_users',
     None, 'name', 'name')

crud('verifications', 'verification.review', None, 'v_verifications',
     None, 'name', 'submitted_at',
     lambda r: [eq('status', 'pending')])

crud('moderation', 'moderation.manage', None, 'v_moderation',
     None, 'post', extra=lambda r: [eq('status', 'open')])

crud('audit-logs', 'audit.view', None, 'v_audit',
     None, 'action', 'id.desc')


@route('POST', '/admin/users')
def invite(req):
    req.need('users.invite')
    email = req.text('email', 200).lower()
    role = req.text('role', 40)

    if role != 'verified_student':
        raise ApiError(
            400,
            'Invite as a student. Staff must register first, then receive their role through Roles & Permissions.'
        )

    req.db.invite(email)
    return {'ok': True}


def action(path, perm, fn):
    @route('POST', path)
    def handler(req, iid):
        req.need(perm)
        fn(req, as_id(iid))
        return {'ok': True}


action('/admin/users/{id}/suspend', 'users.suspend',
       lambda r, i: r.db.rpc('set_suspended', {'u': i, 'value': True}))

action('/admin/users/{id}/restore', 'users.suspend',
       lambda r, i: r.db.rpc('set_suspended', {'u': i, 'value': False}))

action('/admin/verifications/{id}/approve', 'verification.review',
       lambda r, i: r.db.rpc('review_verification', {'v': i, 'approve': True}))

action('/admin/verifications/{id}/reject', 'verification.review',
       lambda r, i: r.db.rpc('review_verification', {'v': i, 'approve': False}))

action('/admin/moderation/{id}/dismiss', 'moderation.manage',
       lambda r, i: one(r.db.update(
           'post_reports', [eq('id', i)], {'status': 'dismissed'}
       )))


def remove_post(req, rid):
    row = one(req.db.select('post_reports', [eq('id', rid)]))

    one(req.db.update(
        'posts', [eq('id', row['post_id'])], {'removed': True}
    ))

    req.db.update(
        'post_reports',
        [eq('post_id', row['post_id'])],
        {'status': 'removed'}
    )


action('/admin/moderation/{id}/remove', 'moderation.manage', remove_post)


@route('GET', '/admin/reports')
def reports(req):
    req.need('reports.view')
    return [
        {**r, 'created_at': r['created_at'][:10]}
        for r in req.db.select('reports', search(req, 'title'), order='created_at.desc')
    ]


@route('POST', '/admin/reports')
def make_report(req):
    req.need('reports.view')
    kind = req.choice('type', ['Users', 'Academics', 'Events', 'Moderation'])
    data = req.db.rpc('platform_counts')

    req.db.insert('reports', {
        'title': f'{kind} report',
        'data': data
    })
    return {'ok': True}


@route('GET', '/admin/roles')
def roles(req):
    req.need('roles.manage')
    return req.db.select('v_roles', search(req, 'name'), order='name')


@route('POST', '/admin/roles')
def assign(req):
    req.need('roles.manage')
    req.db.rpc('assign_role', {
        'target_email': req.text('email', 200).lower(),
        'new_role': req.choice('role', [
            'cr', 'club_leader', 'department_admin', 'lecturer',
            'super_admin', 'admin', 'moderator'
        ]),
        'scope': req.text('scope_id', 160, required=False) or None
    })
    return {'ok': True}


@route('GET', '/admin/analytics')
def analytics(req):
    req.need('analytics.view')
    days = {'7': 7, '30': 30, 'semester': 120}.get(
        req.params.get('days', '7'), 7
    )
    return {'series': req.db.rpc('activity', {'days': days})}


@route('GET', '/admin/settings')
def settings(req):
    req.need('system.configure')
    return one(req.db.select('settings'))


@route('PUT', '/admin/settings')
def save_settings(req):
    req.need('system.configure')
    one(req.db.update('settings', [eq('id', 1)], {
        'platform_name': req.text('platform_name', 80),
        'support_email': req.text('support_email', 200)
    }))
    return {'ok': True}


def stats(pairs):
    return {'stats': [
        {'label': key, 'value': value}
        for key, value in pairs if value
    ]}


@route('GET', '/dashboards/{area}')
def dashboard(req, area):
    req.need('dashboard.view')

    def count(table, filters):
        return len(req.db.select(table, filters, limit=1000))

    if area == 'me':
        return stats([
            ('Unread notifications', count('notifications', [
                eq('user_id', req.user.id), ('read', 'is.false')
            ])),
            ('My courses', count('enrolments', [
                eq('user_id', req.user.id)
            ]))
        ])

    if area == 'admin':
        req.need('admin.view')
        return stats(req.db.rpc('platform_counts').items())

    areas = {
        'class': ('class.manage', 'class', [
            ('Members', 'class_members', 'class_id')
        ]),
        'club': ('club.manage', 'club', [
            ('Members', 'club_members', 'club_id')
        ]),
        'department': ('departments.manage', 'department', [
            ('Programmes', 'programmes', 'department_id')
        ]),
        'teaching': ('teaching.view', 'course', [
            ('Assignments', 'assignments', 'course_id'),
            ('Materials', 'materials', 'course_id')
        ])
    }

    if area not in areas:
        raise ApiError(404, 'Not found.')

    perm, kind, tables = areas[area]
    mine = req.user.scopes(kind)
    sid = as_id(req.params['scope_id']) if req.params.get('scope_id') else (
        mine[0] if mine else None
    )

    if not sid:
        return stats([])

    req.need(perm, sid)

    return stats([
        (label, count(table, [eq(column, sid)]))
        for label, table, column in tables
    ])


@route('GET', '/admin/permissions')
def permissions(req):
    req.need('roles.manage')
    return req.db.select('v_permissions', search(req, 'holder'), order='id')


def set_permission(req, target, perm, allowed):
    is_owner = any(
        assignment.get('role') == 'platform_owner'
        for assignment in req.user.assignments
    )

    if not is_owner:
        raise ApiError(403, 'Only the Platform Owner can change individual permissions.')

    req.db.rpc('set_permission', {
        'target': target,
        'perm': perm,
        'allowed': allowed
    })
    return {'ok': True}


@route('POST', '/admin/permissions')
def grant_permission(req):
    return set_permission(
        req,
        req.text('target', 200).lower(),
        req.text('permission', 60),
        True
    )


@route('POST', '/admin/permissions/{id}/revoke')
def revoke_permission(req, row_id):
    target, separator, perm = row_id.partition('|')
    if not separator or not target or not perm:
        raise ApiError(400, 'Invalid permission reference.')

    return set_permission(req, target, perm, False)
