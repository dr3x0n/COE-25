"""Helpers shared by the route handlers. No web framework here, so it can be tested directly."""
import re
import uuid
from dataclasses import dataclass, field

from .errors import ApiError

MAX_UPLOAD = {'verification': 5 * 1048576, 'submissions': 10 * 1048576, 'resources': 10 * 1048576}
FILE_TYPES = {b'%PDF': 'application/pdf', b'\x89PNG': 'image/png', b'\xff\xd8\xff': 'image/jpeg', b'PK\x03\x04': 'application/zip'}


@dataclass
class Request:
    db: object
    user: object = None
    params: dict = field(default_factory=dict)
    body: dict = field(default_factory=dict)
    files: dict = field(default_factory=dict)  # name -> bytes

    def need(self, perm, scope_id=None):
        if not self.user:
            raise ApiError(401, 'Log in first.')
        if self.user.suspended:
            raise ApiError(403, 'This account is suspended.')
        if not self.user.can(perm, scope_id):
            raise ApiError(403, 'You do not have permission to do that.')

    def text(self, name, limit=4000, required=True, source=None):
        value = str((source if source is not None else self.body).get(name) or '').strip()
        if required and not value:
            raise ApiError(400, f'{name.replace("_", " ").capitalize()} is required.')
        if len(value) > limit:
            raise ApiError(400, f'{name.replace("_", " ").capitalize()} is too long.')
        return value

    def choice(self, name, options):
        value = self.text(name)
        if value not in options:
            raise ApiError(400, f'Choose a valid {name.replace("_", " ")}.')
        return value

    def upload(self, field_name, bucket, required=True):
        data = self.files.get(field_name)
        if not data:
            if required:
                raise ApiError(400, 'Choose a file.')
            return None
        if len(data) > MAX_UPLOAD[bucket]:
            raise ApiError(413, 'That file is too large.')
        # Type comes from the file's first bytes, not from what the browser claims.
        kind = next((t for magic, t in FILE_TYPES.items() if data.startswith(magic)), None)
        if not kind:
            raise ApiError(400, 'Use a PDF, PNG, JPEG, ZIP or Office file.')
        return self.db.upload(bucket, self.user.id, data, kind)


def as_id(value):
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        raise ApiError(404, 'That item was not found.')


def as_date(value):
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        raise ApiError(400, 'Use a date like 2027-01-31.')
    return value


def eq(column, value):
    return (column, f'eq.{value}')


def search(req, column):
    q = re.sub(r'[^\w\s@.\-]', '', req.params.get('q', ''))[:80].strip()
    return [(column, f'ilike.*{q}*')] if q else []


def one(rows):
    if not rows:
        raise ApiError(404, 'That item was not found.')
    return rows[0]


def lookup(db, table, column, value, label):
    rows = db.select(table, [eq(column, value)], limit=1)
    if not rows:
        raise ApiError(400, f'No {label} called "{value}".')
    return rows[0]['id']
