from .core import as_date, as_id, eq, one, search
from .errors import ApiError
from .router import route


def scope(req, perm, kind):
    """The class, club or department being managed. Must be one the user is assigned to."""
    given = req.params.get('scope_id') or req.body.get('scope_id')
    mine = req.user.scopes(kind) if req.user else []
    sid = as_id(given) if given else (mine[0] if mine else None)
    req.need(perm, sid)
    if not sid:
        raise ApiError(400, f'Choose a {kind}.')
    return sid


def members(path, perm, kind, view):
    @route('GET', path)
    def handler(req):
        return req.db.select(view, [eq(f'{kind}_id', scope(req, perm, kind))] + search(req, 'name'), order='name')


members('/class/members', 'class.manage', 'class', 'v_class_members')
members('/department/members', 'department.manage', 'department', 'v_department_members')
members('/club/members', 'club.manage', 'club', 'v_club_members')


@route('POST', '/club/members')
def add_member(req):
    sid = scope(req, 'club.manage', 'club')
    req.db.rpc('add_club_member', {'club': sid, 'target_email': req.text('email', 200),
                                   'member_role': req.choice('role', ['Member', 'Secretary', 'Treasurer'])})
    return {'ok': True}


@route('DELETE', '/club/members/{id}')
def remove_member(req, mid):
    req.need('club.manage')
    one(req.db.delete('club_members', [eq('id', as_id(mid))]))
    return {'ok': True}


def scoped_events(path, perm, kind):
    def values(req):
        return {'title': req.text('title', 160), 'date': as_date(req.text('date')), 'venue': req.text('venue', 160)}

    def mine(req, eid):
        req.need(perm)
        return [eq('id', as_id(eid)), eq('scope_type', kind)]

    @route('GET', path)
    def listing(req):
        return req.db.select('events', [eq('scope_type', kind), eq('scope_id', scope(req, perm, kind))] + search(req, 'title'), order='date')

    @route('POST', path)
    def create(req):
        sid = scope(req, perm, kind)
        req.db.insert('events', {**values(req), 'scope_type': kind, 'scope_id': sid})
        return {'ok': True}

    @route('PATCH', path + '/{id}')
    def change(req, eid):
        one(req.db.update('events', mine(req, eid), values(req)))
        return {'ok': True}

    @route('DELETE', path + '/{id}')
    def remove(req, eid):
        one(req.db.delete('events', mine(req, eid)))
        return {'ok': True}


scoped_events('/class/events', 'class.manage', 'class')
scoped_events('/club/events', 'club.manage', 'club')


def notice(req):
    return {'title': req.text('title', 160), 'body': req.text('body')}


@route('GET', '/class/announcements')
def announcements(req):
    return req.db.select('announcements', [eq('class_id', scope(req, 'class.manage', 'class'))] + search(req, 'title'), order='date.desc')


@route('POST', '/class/announcements')
def announce(req):
    sid = scope(req, 'class.manage', 'class')
    req.db.insert('announcements', {**notice(req), 'audience': 'Class', 'class_id': sid})
    return {'ok': True}


@route('PATCH', '/class/announcements/{id}')
def edit_announcement(req, aid):
    req.need('class.manage')
    one(req.db.update('announcements', [eq('id', as_id(aid)), ('class_id', 'not.is.null')], notice(req)))
    return {'ok': True}


@route('DELETE', '/class/announcements/{id}')
def delete_announcement(req, aid):
    req.need('class.manage')
    one(req.db.delete('announcements', [eq('id', as_id(aid)), ('class_id', 'not.is.null')]))
    return {'ok': True}
