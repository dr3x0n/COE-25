import datetime

from .core import eq, search
from .errors import ApiError
from .router import route


def today():
    return datetime.date.today().isoformat()


@route('GET', '/public/events')
def events(req):
    past = req.params.get('filter') == 'past'
    return req.db.select('events', [('scope_type', 'is.null'), eq('status', 'published'), ('date', f'{"lt" if past else "gte"}.{today()}')]
                         + search(req, 'title'), order='date.desc' if past else 'date.asc')


@route('GET', '/public/clubs')
def clubs(req):
    return req.db.select('clubs', search(req, 'name'), order='name', columns='id,name,summary')


@route('GET', '/public/opportunities')
def opportunities(req):
    kind = req.params.get('filter', '')
    flt = [eq('kind', kind)] if kind in ('internships', 'scholarships', 'competitions') else []
    return req.db.select('opportunities', flt + search(req, 'title'))


@route('POST', '/public/contact')
def contact(req):
    row = {'name': req.text('name', 200), 'email': req.text('email', 200), 'message': req.text('message')}
    if '@' not in row['email']:
        raise ApiError(400, 'Enter a valid email address.')
    req.db.insert('contact_messages', row, returning=False)
    return {'ok': True}
