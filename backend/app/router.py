"""A very small route table: (method, pattern) -> handler(request, *ids)."""
import re

from .errors import ApiError

ROUTES = []


def route(method, path):
    pattern = re.compile('^' + re.sub(r'\{\w+\}', '([^/]+)', path) + '$')

    def register(fn):
        ROUTES.append((method, pattern, fn))
        return fn
    return register


def dispatch(method, path, req):
    path = '/' + path.strip('/')
    for m, pattern, fn in ROUTES:
        match = pattern.match(path)
        if m == method and match:
            return fn(req, *match.groups())
    raise ApiError(404, 'Not found.')
