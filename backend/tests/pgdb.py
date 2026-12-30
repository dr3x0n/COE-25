"""Test double for app.db.Db: same methods, run as real SQL on PostgreSQL with the caller's role, so RLS applies."""
import json
import os
import subprocess
import uuid

from app.errors import ApiError

OPS = {'eq': '=', 'gte': '>=', 'lt': '<', 'ilike': 'ilike'}


def lit(v):
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (dict, list)):
        v = json.dumps(v)
    return "'" + str(v).replace("'", "''") + "'"


def where(filters):
    out = []
    for col, expr in filters:
        op, _, val = expr.partition('.')
        if op == 'is':
            out.append(f'"{col}" is {val}')
        elif op == 'not':
            out.append(f'"{col}" is not null')
        elif op == 'in':
            vals = [lit(x) for x in val.strip('()').split(',') if x]
            out.append(f'"{col}" in ({",".join(vals)})' if vals else 'false')
        else:
            out.append(f'"{col}" {OPS[op]} {lit(val.replace("*", "%") if op == "ilike" else val)}')
    return ' where ' + ' and '.join(out) if out else ''


def run(sql, uid=None, role=None):
    prefix = f"set request.jwt.claim.sub = {lit(uid or '')}; set role {role}; " if role else ''
    res = subprocess.run(['psql', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-h', os.environ['PGHOST'],
                          '-U', os.environ['PGUSER'], '-d', os.environ['PGDATABASE']],
                         input=prefix + sql, capture_output=True, text=True)
    if res.returncode:
        err = res.stderr
        for code, status in (('42501', 403), ('P0002', 404), ('P0001', 400), ('23505', 409), ('23514', 400), ('22P02', 400)):
            if code in err:
                raise ApiError(status, err.splitlines()[0])
        raise RuntimeError(err + '\nSQL: ' + sql)
    return res.stdout.strip()


class PgDb:
    def __init__(self, uid=None):
        self.uid, self.role = uid, 'authenticated' if uid else 'anon'
        self.uploads = []

    def _run(self, sql):
        return run(sql, self.uid, self.role)

    def _rows(self, stmt):
        return json.loads(self._run(f"with t as ({stmt}) select coalesce(json_agg(t), '[]') from t;"))

    def select(self, table, filters=(), order=None, limit=100, columns='*'):
        o = ''
        if order:
            col, _, direction = order.partition('.')
            o = f' order by "{col}" {direction}'
        return self._rows(f'select {columns} from public.{table}{where(filters)}{o} limit {limit}')

    def insert(self, table, row, returning=True):
        cols = ','.join(f'"{k}"' for k in row)
        stmt = f'insert into public.{table} ({cols}) values ({",".join(lit(v) for v in row.values())})'
        if not returning:
            return self._run(stmt + ';')
        return self._rows(stmt + ' returning *')

    def update(self, table, filters, values):
        sets = ','.join(f'"{k}" = {lit(v)}' for k, v in values.items())
        return self._rows(f'update public.{table} set {sets}{where(filters)} returning *')

    def delete(self, table, filters):
        return self._rows(f'delete from public.{table}{where(filters)} returning *')

    def rpc(self, name, args=None):
        a = ', '.join(f'{k} => {lit(v)}' for k, v in (args or {}).items())
        out = self._run(f'select public.{name}({a});')
        if name in ('me', 'my_permissions', 'platform_counts', 'activity'):
            return json.loads(out) if out else None
        return out or None

    def upload(self, bucket, user_id, data, content_type):
        path = f'{user_id}/{uuid.uuid4().hex}'
        self.uploads.append((bucket, path))
        return path

    def invite(self, email):
        raise ApiError(503, 'Invitations are not configured on the server.')