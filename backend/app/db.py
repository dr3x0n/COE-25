
"""Supabase HTTP client using the caller's token so Row Level Security applies."""
import uuid

import requests

from . import config
from .errors import ApiError


def _fail(res):
    try:
        data = res.json()
    except (ValueError, requests.exceptions.JSONDecodeError):
        data = {}

    if not isinstance(data, dict):
        data = {}

    code = data.get('code', '')
    message = data.get('message', '')

    if code == '42501':
        raise ApiError(403, 'You do not have permission to do that.')
    if code == 'P0002':
        raise ApiError(404, message)
    if code == 'P0001':
        raise ApiError(400, message)
    if code == '23505':
        raise ApiError(409, 'That already exists.')
    if code.startswith('22') or code.startswith('23'):
        raise ApiError(400, 'Some values are not valid.')
    if res.status_code in (401, 403):
        raise ApiError(res.status_code, 'You do not have permission to do that.')

    print('Supabase error:', res.status_code, data)
    raise ApiError(502, 'The database request failed.')


class Db:
    def __init__(self, token: str | None = None):
        self.headers = {
            'apikey': config.ANON_KEY,
            'Authorization': f'Bearer {token or config.ANON_KEY}'
        }

    def _call(self, method, path, **kw):
        headers = {**self.headers, **kw.pop('headers', {})}

        try:
            res = requests.request(
                method,
                config.SUPABASE_URL + path,
                headers=headers,
                timeout=15,
                **kw
            )
        except requests.RequestException:
            raise ApiError(502, 'Could not reach the database.')

        if not res.ok:
            _fail(res)

        if not res.content:
            return None

        try:
            return res.json()
        except ValueError:
            return res.text

    def select(self, table, filters=(), order=None, limit=100, columns='*'):
        params = (
            list(filters)
            + [('select', columns), ('limit', str(limit))]
            + ([('order', order)] if order else [])
        )

        return self._call(
            'GET',
            f'/rest/v1/{table}',
            params=params
        )

    def insert(self, table, row, returning=True):
        return self._call(
            'POST',
            f'/rest/v1/{table}',
            json=row,
            headers={
                'Prefer': 'return=' + (
                    'representation' if returning else 'minimal'
                )
            }
        )

    def update(self, table, filters, values):
        return self._call(
            'PATCH',
            f'/rest/v1/{table}',
            params=list(filters),
            json=values,
            headers={'Prefer': 'return=representation'}
        )

    def delete(self, table, filters):
        return self._call(
            'DELETE',
            f'/rest/v1/{table}',
            params=list(filters),
            headers={'Prefer': 'return=representation'}
        )

    def rpc(self, name, args=None):
        payload = args if args is not None else {}

        try:
            return self._call(
                'POST',
                f'/rest/v1/rpc/{name}',
                json=payload
            )
        except ApiError as exc:
            print(f'RPC FAILURE [{name}]: {exc.detail}')
            raise

    def upload(self, bucket, user_id, data: bytes, content_type: str) -> str:
        path = f'{user_id}/{uuid.uuid4().hex}'

        self._call(
            'POST',
            f'/storage/v1/object/{bucket}/{path}',
            data=data,
            headers={'Content-Type': content_type}
        )

        return path

    def invite(self, email):
        if not config.SERVICE_KEY:
            raise ApiError(
                503,
                'Invitations are not configured on the server.'
            )

        try:
            res = requests.post(
                f'{config.SUPABASE_URL}/auth/v1/invite',
                json={'email': email},
                params={'redirect_to': config.FRONTEND_URL},
                timeout=15,
                headers={
                    'apikey': config.SERVICE_KEY,
                    'Authorization': f'Bearer {config.SERVICE_KEY}'
                }
            )
        except requests.RequestException:
            raise ApiError(502, 'Could not reach the sign-in service.')

        if not res.ok:
            print('Supabase invitation error:', res.status_code, res.text)
            raise ApiError(
                400,
                'The invitation could not be sent. The account may already exist.'
            )
