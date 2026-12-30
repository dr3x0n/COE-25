"""End-to-end through app.api.handle against a real PostgreSQL with the real schema and policies."""
import datetime

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app import config
from app.api import handle
from app.auth import verify_token
from app.errors import ApiError
from app.router import ROUTES
from tests.pgdb import PgDb, run

PDF = b'%PDF-1.4 test'
FUTURE = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
U = {}


def make_user(key, verified_email=True):
    uid = run(f"insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ('{key}@t.io', "
              f"{'now()' if verified_email else 'null'}, '{{\"full_name\": \"{key}\"}}') returning id;")
    U[key] = uid


def call(who, method, path, body=None, params=None, files=None):
    return handle(method, path, PgDb(U.get(who)), claims={'sub': U[who]} if who else None, body=body, params=params, files=files)


def denied(who, method, path, status=403, **kw):
    with pytest.raises(ApiError) as e:
        call(who, method, path, **kw)
    assert e.value.status == status, (who, method, path, e.value.status, e.value.detail)


@pytest.fixture(scope='module', autouse=True)
def world():
    for k in ['owner', 'sup', 'alice', 'bob', 'carol', 'lect', 'dadmin', 'newbie']:
        make_user(k)
    run(f"update auth.users set email = 'drexonkelvix@gmail.com' where id = '{U['owner']}';")
    make_user('unconfirmed', verified_email=False)
    run(f"insert into role_assignments (user_id, role) values ('{U['owner']}', 'platform_owner') on conflict do nothing;")
    call('owner', 'POST', '/admin/roles', {'email': 'sup@t.io', 'role': 'super_admin'})


def test_token_verification():
    key = ec.generate_private_key(ec.SECP256R1())
    config.SUPABASE_URL = 'https://x.supabase.co'
    claims = {'sub': '1', 'aud': 'authenticated', 'iss': 'https://x.supabase.co/auth/v1', 'exp': 2**31}
    assert verify_token(jwt.encode(claims, key, algorithm='ES256'), key.public_key())['sub'] == '1'
    for bad in [{**claims, 'exp': 1}, {**claims, 'aud': 'anon'}, {**claims, 'iss': 'https://evil'}]:
        with pytest.raises(ApiError):
            verify_token(jwt.encode(bad, key, algorithm='ES256'), key.public_key())
    with pytest.raises(ApiError):
        verify_token(jwt.encode(claims, ec.generate_private_key(ec.SECP256R1()), algorithm='ES256'), key.public_key())


def test_guest_and_unverified():
    assert call(None, 'GET', '/public/events') == []
    call(None, 'POST', '/public/contact', {'name': 'A', 'email': 'a@b.io', 'message': "hi'; drop table accounts;--"})
    denied(None, 'GET', '/posts', 401)
    denied('newbie', 'GET', '/posts')
    denied('unconfirmed', 'GET', '/posts')
    assert call('newbie', 'GET', '/me')['student_verified'] is False


def test_verification_flow():
    for who in ['alice', 'bob', 'carol']:
        call(who, 'POST', '/me/verification', {'registration_number': f'REG-{who}'}, files={'document': PDF})
    denied('alice', 'POST', '/me/verification', 409, body={'registration_number': 'x'}, files={'document': PDF})
    denied('newbie', 'POST', '/me/verification', 400, body={'registration_number': 'x'}, files={'document': b'<script>'})
    pending = call('sup', 'GET', '/admin/verifications')
    assert len(pending) == 3
    denied('alice', 'GET', '/admin/verifications')
    for row in pending:
        call('sup', 'POST', f"/admin/verifications/{row['id']}/approve")
    assert call('alice', 'GET', '/me')['student_verified'] is True
    assert call('alice', 'GET', '/notifications')[0]['title'].endswith('approved')


def test_academics_and_scopes():
    call('owner', 'POST', '/admin/departments', {'name': 'Computing', 'head': 'H'})
    call('owner', 'POST', '/admin/departments', {'name': 'Civil', 'head': 'H'})
    call('owner', 'POST', '/admin/programmes', {'name': 'CoE', 'department': 'Computing', 'level': 'Bachelor'})
    call('owner', 'POST', '/admin/programmes', {'name': 'CivE', 'department': 'Civil', 'level': 'Diploma'})
    call('owner', 'POST', '/admin/courses', {'code': 'COE1', 'name': 'Programming', 'programme': 'CoE'})
    call('owner', 'POST', '/admin/courses', {'code': 'CIV1', 'name': 'Surveying', 'programme': 'CivE'})
    call('owner', 'POST', '/admin/roles', {'email': 'lect@t.io', 'role': 'lecturer', 'scope_id': 'COE1'})
    call('owner', 'POST', '/admin/roles', {'email': 'dadmin@t.io', 'role': 'department_admin', 'scope_id': 'Computing'})
    denied('sup', 'POST', '/admin/roles', body={'email': 'alice@t.io', 'role': 'super_admin'})

    assert [c['code'] for c in call('lect', 'GET', '/admin/courses')] == ['COE1']
    assert [p['name'] for p in call('dadmin', 'GET', '/admin/programmes')] == ['CoE']
    denied('lect', 'POST', '/admin/courses', body={'code': 'X', 'name': 'x', 'programme': 'CoE'})
    denied('dadmin', 'POST', '/admin/courses', body={'code': 'X', 'name': 'x', 'programme': 'CivE'})
    civ = call('owner', 'GET', '/admin/departments', params={'q': 'Civil'})[0]['id']
    denied('dadmin', 'PATCH', f'/admin/departments/{civ}', 403, body={'name': 'Hacked', 'head': 'me'})

    cid = call('lect', 'GET', '/admin/courses')[0]['id']
    call('lect', 'PATCH', f'/admin/courses/{cid}', {'code': 'COE1', 'name': 'Programming I', 'programme': 'CoE'})
    denied('lect', 'PATCH', f'/admin/courses/{cid}', body={'code': 'COE1', 'name': 'x', 'programme': 'CivE'})
    mine = call('dadmin', 'GET', '/me')['roles'][0]['scope']['id']
    call('dadmin', 'PATCH', f'/admin/departments/{mine}', {'name': 'Computing', 'head': 'New', 'description': 'd'})

    call('lect', 'POST', '/admin/assignments', {'title': 'Lab 1', 'course': 'COE1', 'due': FUTURE, 'instructions': 'do it'})
    denied('lect', 'POST', '/admin/assignments', body={'title': 't', 'course': 'CIV1', 'due': FUTURE, 'instructions': 'i'})
    call('lect', 'POST', '/admin/resources', {'title': 'Notes', 'course': 'COE1'}, files={'file': PDF})

    code = call('lect', 'GET', '/admin/assignments')[0]['code']
    denied('alice', 'POST', '/submissions', body={'assignment_code': code}, files={'file': PDF})
    call('alice', 'POST', '/courses', {'course_code': 'COE1'})
    assert call('alice', 'GET', '/courses')[0]['code'] == 'COE1'
    call('alice', 'POST', '/submissions', {'assignment_code': code.lower()}, files={'file': PDF})
    assert len(call('alice', 'GET', '/submissions')) == 1
    assert call('bob', 'GET', '/submissions') == []
    assert call('lect', 'GET', '/admin/assignments')[0]['submission_count'] == 1
    assert len(call('alice', 'GET', '/assignments', params={'filter': 'submitted'})) == 1
    assert call('dadmin', 'GET', '/department/members')[0]['name'] == 'alice'


def test_class_and_club_leaders():
    run("insert into classes (name) values ('COE25-A'), ('COE25-B');")
    a, b = run("select string_agg(id::text, ',' order by name) from classes;").split(',')
    run(f"insert into class_members (class_id, user_id) values ('{a}', '{U['alice']}'), ('{a}', '{U['bob']}'), ('{b}', '{U['carol']}');")
    call('owner', 'POST', '/admin/roles', {'email': 'alice@t.io', 'role': 'cr', 'scope_id': 'COE25-A'})
    assert len(call('alice', 'GET', '/class/members')) == 2
    denied('alice', 'GET', '/class/members', params={'scope_id': b})
    denied('bob', 'GET', '/class/members')
    call('alice', 'POST', '/class/announcements', {'title': 'Test', 'body': 'Monday'})
    assert any(n['title'] == 'Test' for n in call('bob', 'GET', '/notifications'))
    assert not any(n['title'] == 'Test' for n in call('carol', 'GET', '/notifications'))
    call('alice', 'POST', '/class/events', {'title': 'Study', 'date': FUTURE, 'venue': 'Lab'})
    assert call('carol', 'GET', '/events') == [] and len(call('bob', 'GET', '/events')) == 1

    call('owner', 'POST', '/admin/clubs', {'name': 'Robotics', 'leader': 'bob@t.io'})
    call('owner', 'POST', '/admin/roles', {'email': 'bob@t.io', 'role': 'club_leader', 'scope_id': 'Robotics'})
    call('bob', 'POST', '/club/members', {'email': 'carol@t.io', 'role': 'Member'})
    mid = call('bob', 'GET', '/club/members')[0]['id']
    denied('alice', 'DELETE', f'/club/members/{mid}')
    assert PgDb(U['bob']).select('accounts', [('email', 'eq.carol@t.io')]) == []
    call('bob', 'DELETE', f'/club/members/{mid}')
    assert call(None, 'GET', '/public/clubs')[0]['name'] == 'Robotics'
    with pytest.raises(ApiError):
        PgDb().select('clubs', columns='leader_email')


def test_social_privacy_and_moderation():
    call('alice', 'POST', '/posts', {'body': 'hello'})
    pid = call('bob', 'GET', '/posts')[0]['id']
    call('bob', 'POST', f'/posts/{pid}/bookmark')
    call('bob', 'POST', f'/posts/{pid}/report')
    assert call('carol', 'GET', '/bookmarks') == []
    conv = call('alice', 'POST', '/conversations', {'recipient': 'bob@t.io', 'body': 'hi'})['id']
    assert call('bob', 'GET', f'/conversations/{conv}/messages')[0]['body'] == 'hi'
    assert call('carol', 'GET', f'/conversations/{conv}/messages') == []
    denied('carol', 'POST', f'/conversations/{conv}/messages', body={'body': 'intrude'})
    assert call('carol', 'GET', '/conversations') == []
    call('alice', 'POST', '/groups', {'name': 'G', 'description': 'd'})
    call('bob', 'POST', f"/groups/{call('bob', 'GET', '/groups')[0]['id']}/join")
    call('alice', 'POST', '/stories', {'body': 's'})
    call('alice', 'POST', '/listings', {'title': 'Book', 'category': 'Books', 'price': '5000', 'description': 'd'})
    rid = call('sup', 'GET', '/admin/moderation')[0]['id']
    denied('alice', 'POST', f'/admin/moderation/{rid}/remove')
    call('sup', 'POST', f'/admin/moderation/{rid}/remove')
    assert call('carol', 'GET', '/posts') == []


def test_database_blocks_direct_attacks():
    """Someone skipping the API and using the anon key + their token."""
    bob = PgDb(U['newbie'])
    for attack in [lambda: bob.update('accounts', [('id', f"eq.{U['newbie']}")], {'student_verified': True}),
                   lambda: bob.insert('role_assignments', {'user_id': U['newbie'], 'role': 'platform_owner'}),
                   lambda: bob.rpc('assign_role', {'target_email': 'newbie@t.io', 'new_role': 'super_admin'}),
                   lambda: bob.rpc('log_action', {'what': 'fake'}),
                   lambda: bob.rpc('platform_counts'),
                   lambda: bob.insert('posts', {'body': 'x'}),
                   lambda: PgDb().select('accounts'),
                   lambda: PgDb().select('v_users')]:
        with pytest.raises(ApiError) as e:
            attack()
        assert e.value.status == 403
    assert bob.select('accounts', [('email', 'eq.alice@t.io')]) == []
    assert bob.select('submissions') == [] and bob.select('messages') == []


def test_admin_pages_suspension_and_reads():
    call('owner', 'POST', '/admin/events', {'title': 'Open day', 'date': FUTURE, 'venue': 'Hall'})
    assert call(None, 'GET', '/public/events')[0]['title'] == 'Open day'
    call('owner', 'POST', '/admin/announcements', {'title': 'All', 'body': 'b', 'audience': 'Everyone'})
    call('sup', 'POST', '/admin/reports', {'type': 'Users'})
    call('owner', 'PUT', '/admin/settings', {'platform_name': 'HUB', 'support_email': 's@t.io'})
    denied('sup', 'PUT', '/admin/settings', body={'platform_name': 'x', 'support_email': 'y'})
    call('alice', 'PUT', '/me/profile', {'full_name': 'Alice', 'about': 'x'})
    call('alice', 'PUT', '/me/profile', {'email_notifications': 'Off'})
    assert call('alice', 'GET', '/me/profile')['email_notifications'] == 'Off'
    # every GET route without ids must run for the owner without a database error
    for method, pattern, _ in ROUTES:
        path = pattern.pattern.strip('^$')
        if method == 'GET' and '(' not in path and not path.startswith(('/class', '/club', '/department')):
            user = 'alice' if not path.startswith(('/admin', '/public')) else 'owner'
            call(user, 'GET', path, params={'q': 'a'})
    for area in ['me', 'admin']:
        call('owner', 'GET', f'/dashboards/{area}')
    call('lect', 'GET', '/dashboards/teaching')
    call('dadmin', 'GET', '/dashboards/department')
    call('sup', 'POST', f"/admin/users/{U['carol']}/suspend")
    denied('carol', 'GET', '/posts')
    denied('sup', 'POST', f"/admin/users/{U['owner']}/suspend")
    call('sup', 'POST', f"/admin/users/{U['carol']}/restore")
    assert call('owner', 'GET', '/admin/audit-logs')


def test_admin_moderator_permissions():
    for k in ['adm', 'mod']:
        make_user(k)
    call('owner', 'POST', '/admin/roles', {'email': 'adm@t.io', 'role': 'admin'})
    call('owner', 'POST', '/admin/roles', {'email': 'mod@t.io', 'role': 'moderator'})
    call('adm', 'GET', '/admin/users')
    call('adm', 'GET', '/admin/audit-logs')
    call('mod', 'GET', '/admin/moderation')
    denied('mod', 'GET', '/admin/users')
    denied('bob', 'GET', '/admin/moderation')
    for who in ['adm', 'sup', 'bob']:
        denied(who, 'POST', '/admin/permissions', body={'target': 'moderator', 'permission': 'users.view'})
    denied('adm', 'POST', '/admin/roles', body={'email': 'adm@t.io', 'role': 'super_admin'})
    denied('adm', 'POST', '/admin/users', body={'email': 'z@t.io'})
    for target in ['owner', 'sup']:
        denied('adm', 'POST', f'/admin/users/{U[target]}/suspend')
    call('owner', 'POST', '/admin/permissions', {'target': 'mod@t.io', 'permission': 'users.view'})
    assert call('mod', 'GET', '/admin/users')
    call('owner', 'POST', '/admin/permissions/mod@t.io|users.view/revoke')
    denied('mod', 'GET', '/admin/users')
    call('owner', 'POST', '/admin/permissions/admin|audit_logs.view/revoke')
    denied('adm', 'GET', '/admin/audit-logs')
    assert any('revoked audit_logs.view' in r['action'] for r in call('owner', 'GET', '/admin/audit-logs'))