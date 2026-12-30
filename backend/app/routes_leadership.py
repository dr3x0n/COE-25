
from .core import as_date, as_id, eq, one, search
from .errors import ApiError
from .router import route


def scope(req, perm, kind):
    """Resolve and authorize the requested class, club or department."""
    given = req.params.get('scope_id') or req.body.get('scope_id')
    mine = req.user.scopes(kind) if req.user else []

    sid = as_id(given) if given else (mine[0] if mine else None)

    if not sid:
        raise ApiError(400, f'Choose a {kind}.')

    req.need(perm, sid)

    if mine and sid not in mine and not req.user.can(perm, sid):
        raise ApiError(403, f'You cannot manage this {kind}.')

    return sid


def members(path, perm, kind, view):
    @route('GET', path)
    def handler(req):
        sid = scope(req, perm, kind)
        filters = [eq(f'{kind}_id', sid)] + search(req, 'name')
        return req.db.select(view, filters, order='name')


members('/class/members', 'class.manage', 'class', 'v_class_members')
members('/department/members', 'departments.manage', 'department', 'v_department_members')
members('/club/members', 'club.manage', 'club', 'v_club_members')


@route('POST', '/club/members')
def add_member(req):
    sid = scope(req, 'club.manage', 'club')

    req.db.rpc('add_club_member', {
        'club': sid,
        'target_email': req.text('email', 200),
        'member_role': req.choice(
            'role',
            ['Member', 'Secretary', 'Treasurer']
        )
    })

    return {'ok': True}


@route('DELETE', '/club/members/{id}')
def remove_member(req, mid):
    member_id = as_id(mid)

    member = one(
        req.db.select('club_members', [eq('id', member_id)])
    )

    req.need('club.manage', member['club_id'])

    one(
        req.db.delete(
            'club_members',
            [
                eq('id', member_id),
                eq('club_id', member['club_id'])
            ]
        )
    )

    return {'ok': True}


def scoped_events(path, perm, kind):
    def values(req):
        return {
            'title': req.text('title', 160),
            'date': as_date(req.text('date')),
            'venue': req.text('venue', 160)
        }

    def get_managed_event(req, eid):
        event = one(
            req.db.select(
                'events',
                [
                    eq('id', as_id(eid)),
                    eq('scope_type', kind)
                ]
            )
        )

        req.need(perm, event['scope_id'])
        return event

    @route('GET', path)
    def listing(req):
        sid = scope(req, perm, kind)

        return req.db.select(
            'events',
            [
                eq('scope_type', kind),
                eq('scope_id', sid)
            ] + search(req, 'title'),
            order='date'
        )

    @route('POST', path)
    def create(req):
        sid = scope(req, perm, kind)

        req.db.insert(
            'events',
            {
                **values(req),
                'scope_type': kind,
                'scope_id': sid
            }
        )

        return {'ok': True}

    @route('PATCH', path + '/{id}')
    def change(req, eid):
        event = get_managed_event(req, eid)

        one(
            req.db.update(
                'events',
                [
                    eq('id', event['id']),
                    eq('scope_id', event['scope_id']),
                    eq('scope_type', kind)
                ],
                values(req)
            )
        )

        return {'ok': True}

    @route('DELETE', path + '/{id}')
    def remove(req, eid):
        event = get_managed_event(req, eid)

        one(
            req.db.delete(
                'events',
                [
                    eq('id', event['id']),
                    eq('scope_id', event['scope_id']),
                    eq('scope_type', kind)
                ]
            )
        )

        return {'ok': True}


scoped_events('/class/events', 'class.manage', 'class')
scoped_events('/club/events', 'club.manage', 'club')


def notice(req):
    return {
        'title': req.text('title', 160),
        'body': req.text('body')
    }


def get_class_announcement(req, aid):
    announcement = one(
        req.db.select(
            'announcements',
            [
                eq('id', as_id(aid)),
                ('class_id', 'not.is.null')
            ]
        )
    )

    req.need('class.manage', announcement['class_id'])
    return announcement


@route('GET', '/class/announcements')
def announcements(req):
    sid = scope(req, 'class.manage', 'class')

    return req.db.select(
        'announcements',
        [
            eq('class_id', sid)
        ] + search(req, 'title'),
        order='date.desc'
    )


@route('POST', '/class/announcements')
def announce(req):
    sid = scope(req, 'class.manage', 'class')

    req.db.insert(
        'announcements',
        {
            **notice(req),
            'audience': 'Class',
            'class_id': sid
        }
    )

    return {'ok': True}


@route('PATCH', '/class/announcements/{id}')
def edit_announcement(req, aid):
    announcement = get_class_announcement(req, aid)

    one(
        req.db.update(
            'announcements',
            [
                eq('id', announcement['id']),
                eq('class_id', announcement['class_id'])
            ],
            notice(req)
        )
    )

    return {'ok': True}


@route('DELETE', '/class/announcements/{id}')
def delete_announcement(req, aid):
    announcement = get_class_announcement(req, aid)

    one(
        req.db.delete(
            'announcements',
            [
                eq('id', announcement['id']),
                eq('class_id', announcement['class_id'])
            ]
        )
    )

    return {'ok': True}
