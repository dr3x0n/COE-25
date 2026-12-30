
from . import routes_admin, routes_leadership, routes_public, routes_student
from .core import Request
from .permissions import User
from .router import dispatch
from .errors import ApiError


def handle(method, path, db, claims=None, params=None, body=None, files=None):
    user = None

    if claims and not path.strip('/').startswith('public/'):
        me = db.rpc('me')

        if not me:
            raise ApiError(404, 'Your profile could not be found.')

        me['permission_grants'] = (
            db.rpc('my_permission_grants') or []
        )

        user = User(me)

        if user.suspended:
            raise ApiError(403, 'This account is suspended.')

    request = Request(
        db=db,
        user=user,
        params=params or {},
        body=body or {},
        files=files or {},
    )

    return dispatch(method, path, request)
