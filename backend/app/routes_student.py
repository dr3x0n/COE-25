
from .core import as_id, eq, lookup, one, search
from .errors import ApiError
from .router import route
from .routes_public import today

PROFILE = {
    'full_name': 120,
    'programme': 120,
    'year_of_study': 10,
    'about': 2000,
}


@route('GET', '/me')
def me(req):
    if not req.user:
        raise ApiError(401, 'Log in first.')

    data = req.db.rpc('me')

    if not data:
        raise ApiError(404, 'Your profile could not be found.')

    data['permissions'] = req.db.rpc('my_permissions') or []
    data['permission_grants'] = (
        req.db.rpc('my_permission_grants') or []
    )

    if data.get('suspended'):
        raise ApiError(403, 'This account is suspended.')

    return data


@route('GET', '/me/profile')
def profile(req):
    req.need('account.self')

    mine = one(
        req.db.select(
            'profiles',
            [eq('id', req.user.id)]
        )
    )

    account = one(
        req.db.select(
            'accounts',
            [eq('id', req.user.id)]
        )
    )

    mine['email_notifications'] = account['email_notifications']
    return mine


@route('PUT', '/me/profile')
def save_profile(req):
    req.need('account.self')

    values = {
        key: req.text(key, limit, required=key == 'full_name')
        for key, limit in PROFILE.items()
        if key in req.body
    }

    if values:
        one(
            req.db.update(
                'profiles',
                [eq('id', req.user.id)],
                values
            )
        )

    if 'email_notifications' in req.body:
        choice = req.choice(
            'email_notifications',
            ['All', 'Important only', 'Off']
        )

        one(
            req.db.update(
                'accounts',
                [eq('id', req.user.id)],
                {'email_notifications': choice}
            )
        )

    return {'ok': True}


@route('POST', '/me/verification')
def verification(req):
    req.need('verification.submit')

    number = req.text('registration_number', 40)
    document = req.upload('document', 'verification')

    req.db.insert(
        'verifications',
        {
            'registration_number': number,
            'document_path': document
        }
    )

    return {'ok': True}


def listing(
    path,
    perm,
    view,
    column='title',
    order=None,
    extra=lambda req: []
):
    @route('GET', path)
    def handler(req):
        req.need(perm)

        filters = extra(req) + search(req, column)

        return req.db.select(
            view,
            filters,
            order=order
        )


def course_filter(req):
    if req.params.get('course_id'):
        return [
            eq(
                'course_id',
                as_id(req.params['course_id'])
            )
        ]

    return [('enrolled', 'is.true')]


listing(
    '/departments',
    'academic.view',
    'v_departments',
    'name',
    'name'
)

listing(
    '/programmes',
    'academic.view',
    'v_programmes',
    'name',
    'name'
)

listing(
    '/courses',
    'academic.view',
    'v_courses',
    'name',
    'code',
    lambda req: [('enrolled', 'is.true')]
)

listing(
    '/materials',
    'academic.view',
    'v_materials',
    extra=lambda req:
        (
            [eq('course_id', as_id(req.params['course_id']))]
            if req.params.get('course_id') else []
        )
        + (
            [eq('kind', req.params['filter'])]
            if req.params.get('filter') in ('notes', 'past papers')
            else []
        )
)

listing(
    '/assignments',
    'academic.view',
    'v_assignments',
    order='due',
    extra=lambda req: course_filter(req)
        + (
            [
                (
                    'submitted',
                    'is.true' if req.params['filter'] == 'submitted'
                    else 'is.false'
                )
            ]
            if req.params.get('filter') in ('due', 'submitted')
            else []
        )
)

listing(
    '/submissions',
    'academic.view',
    'v_submissions',
    order='date.desc',
    extra=lambda req: [
        eq('user_id', req.user.id)
    ]
)

listing(
    '/timetable',
    'academic.view',
    'v_timetable',
    order='time',
    extra=lambda req:
        [
            eq('day', req.params['filter'])
        ]
        if req.params.get('filter') in (
            'mon', 'tue', 'wed', 'thu', 'fri'
        )
        else []
)

listing(
    '/calendar',
    'academic.view',
    'calendar_dates',
    order='date'
)

listing(
    '/posts',
    'social.use',
    'v_posts',
    'body',
    'created_at.desc'
)

listing(
    '/stories',
    'social.use',
    'v_stories',
    'body',
    'created_at.desc'
)

listing(
    '/groups',
    'social.use',
    'groups',
    'name',
    'name'
)

listing(
    '/conversations',
    'social.use',
    'v_conversations',
    order='created_at.desc'
)

listing(
    '/notifications',
    'notifications.view',
    'notifications',
    order='created_at.desc'
)

listing(
    '/opportunities',
    'social.use',
    'opportunities',
    extra=lambda req:
        [
            eq('kind', req.params['filter'])
        ]
        if req.params.get('filter') in (
            'internships', 'scholarships', 'competitions'
        )
        else []
)

listing(
    '/listings',
    'marketplace.use',
    'listings',
    order='created_at.desc',
    extra=lambda req:
        [
            eq('category', req.params['filter'].capitalize())
        ]
        if req.params.get('filter') in (
            'books', 'electronics', 'services'
        )
        else []
)

listing(
    '/bookmarks',
    'social.use',
    'bookmarks'
)


@route('GET', '/courses/{id}')
def course(req, cid):
    req.need('academic.view')

    data = one(
        req.db.select(
            'v_courses',
            [eq('id', as_id(cid))]
        )
    )

    return {
        **data,
        'lecturer': ''
    }


@route('POST', '/courses')
def enrol(req):
    req.need('academic.view')

    cid = lookup(
        req.db,
        'courses',
        'code',
        req.text('course_code', 30),
        'course'
    )

    req.db.insert(
        'enrolments',
        {
            'user_id': req.user.id,
            'course_id': cid
        }
    )

    return {'ok': True}


@route('POST', '/submissions')
def submit(req):
    req.need('academic.view')

    aid = lookup(
        req.db,
        'assignments',
        'code',
        req.text('assignment_code', 12).upper(),
        'assignment code'
    )

    assignment = one(
        req.db.select(
            'v_assignments',
            [eq('id', aid)]
        )
    )

    if not assignment['enrolled']:
        raise ApiError(
            403,
            'Enrol in the course before submitting.'
        )

    file_path = req.upload('file', 'submissions')

    req.db.insert(
        'submissions',
        {
            'assignment_id': aid,
            'file_path': file_path
        }
    )

    return {'ok': True}


@route('POST', '/posts')
def post(req):
    req.need('social.use')

    req.db.insert(
        'posts',
        {'body': req.text('body')}
    )

    return {'ok': True}


@route('POST', '/posts/{id}/report')
def report(req, pid):
    req.need('social.use')

    req.db.insert(
        'post_reports',
        {'post_id': as_id(pid)}
    )

    return {'ok': True}


def bookmark(req, kind, item_id, title):
    req.db.insert(
        'bookmarks',
        {
            'item_type': kind,
            'item_id': item_id,
            'title': title[:120]
        }
    )

    return {'ok': True}


@route('POST', '/posts/{id}/bookmark')
def bookmark_post(req, pid):
    req.need('social.use')

    row = one(
        req.db.select(
            'v_posts',
            [eq('id', as_id(pid))]
        )
    )

    return bookmark(
        req,
        'post',
        row['id'],
        row['body']
    )


@route('POST', '/opportunities/{id}/bookmark')
def bookmark_opportunity(req, oid):
    req.need('social.use')

    row = one(
        req.db.select(
            'opportunities',
            [eq('id', as_id(oid))]
        )
    )

    return bookmark(
        req,
        'opportunity',
        row['id'],
        row['title']
    )


@route('DELETE', '/bookmarks/{id}')
def unbookmark(req, bid):
    req.need('social.use')

    one(
        req.db.delete(
            'bookmarks',
            [eq('id', as_id(bid))]
        )
    )

    return {'ok': True}


@route('POST', '/stories')
def story(req):
    req.need('social.use')

    req.db.insert(
        'stories',
        {'body': req.text('body', 1000)}
    )

    return {'ok': True}


@route('POST', '/groups')
def create_group(req):
    req.need('social.use')

    group = one(
        req.db.insert(
            'groups',
            {
                'name': req.text('name', 80),
                'description': req.text('description', 500)
            }
        )
    )

    req.db.insert(
        'group_members',
        {
            'group_id': group['id'],
            'user_id': req.user.id
        }
    )

    return group


@route('POST', '/groups/{id}/join')
def join_group(req, gid):
    req.need('social.use')

    req.db.insert(
        'group_members',
        {
            'group_id': as_id(gid),
            'user_id': req.user.id
        }
    )

    return {'ok': True}


@route('POST', '/conversations')
def start_conversation(req):
    req.need('social.use')

    cid = req.db.rpc(
        'start_conversation',
        {
            'recipient': req.text('recipient', 200),
            'body': req.text('body')
        }
    )

    return {'id': cid}


@route('GET', '/conversations/{id}/messages')
def messages(req, cid):
    req.need('social.use')

    return req.db.select(
        'v_messages',
        [eq('conversation_id', as_id(cid))],
        order='created_at',
        limit=200
    )


@route('POST', '/conversations/{id}/messages')
def send(req, cid):
    req.need('social.use')

    req.db.insert(
        'messages',
        {
            'conversation_id': as_id(cid),
            'body': req.text('body')
        }
    )

    return {'ok': True}


@route('POST', '/notifications/read-all')
def read_all(req):
    req.need('notifications.view')

    req.db.update(
        'notifications',
        [
            eq('user_id', req.user.id),
            ('read', 'is.false')
        ],
        {'read': True}
    )

    return {'ok': True}


@route('GET', '/events')
def events(req):
    req.need('events.view')

    mode = req.params.get('filter', 'upcoming')

    filters = (
        [('registered', 'is.true')]
        if mode == 'registered'
        else [
            (
                'date',
                f'{"lt" if mode == "past" else "gte"}.{today()}'
            )
        ]
    )

    return req.db.select(
        'v_events',
        filters
        + [eq('status', 'published')]
        + search(req, 'title'),
        order='date'
    )


@route('GET', '/events/{id}')
def event(req, eid):
    req.need('events.view')

    return one(
        req.db.select(
            'v_events',
            [eq('id', as_id(eid))]
        )
    )


@route('POST', '/events/{id}/register')
def register(req, eid):
    req.need('events.view')

    req.db.insert(
        'event_registrations',
        {'event_id': as_id(eid)}
    )

    return {'ok': True}


@route('POST', '/listings')
def sell(req):
    req.need('marketplace.use')

    try:
        price = float(req.text('price', 15))
    except ValueError:
        price = -1

    if not 0 <= price < 1e12:
        raise ApiError(400, 'Enter a valid price.')

    req.db.insert(
        'listings',
        {
            'title': req.text('title', 120),
            'category': req.choice(
                'category',
                ['Books', 'Electronics', 'Services']
            ),
            'price': price,
            'description': req.text('description', 1000)
        }
    )

    return {'ok': True}


@route('POST', '/assistant/ask')
def ask(req):
    req.need('assistant.use')

    raise ApiError(
        503,
        'The AI assistant is not configured yet.'
    )
