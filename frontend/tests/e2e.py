"""Browser tests. Needs Python Playwright + Chromium. Run from the project root: python3 tests/e2e.py"""
import json, pathlib, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = 'http://127.0.0.1:5199/'
import shutil, tempfile
ROOT = pathlib.Path(shutil.copytree(ROOT, pathlib.Path(tempfile.mkdtemp()) / 'app'))
cfg = ROOT / 'js' / 'config.js'
cfg.write_text(re.sub(r"(apiBaseUrl|supabaseUrl|supabaseAnonKey): [^\n]*", r"\1: '',", cfg.read_text()))
server = subprocess.Popen([sys.executable, '-m', 'http.server', '5199', '--bind', '127.0.0.1'], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
fails, checks = [], 0

def check(cond, msg):
    global checks
    checks += 1
    if not cond:
        fails.append(msg)

def watch(page, errors):
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Font requests may be blocked on offline/test networks; that is not an app error.
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'fonts.g' not in m.text else None)

def go(page, path):
    page.evaluate('p => location.hash = p', path)
    page.wait_for_timeout(40)

ROLES = ['guest', 'unverified_student', 'verified_student', 'cr', 'club_leader', 'cr+club_leader',
         'department_admin', 'lecturer', 'super_admin', 'platform_owner']

try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block')
        ctx.route(re.compile(r'https://fonts\.'), lambda r: r.abort())
        page, errors = ctx.new_page(), []
        watch(page, errors)
        page.goto(BASE)
        page.wait_for_selector('#preview')
        routes = page.evaluate("async () => (await import('./js/routes.js')).routes.map(r => ({path: r.path, title: r.title, perm: r.perm, guestOnly: !!r.guestOnly}))")
        print(len(routes), 'routes')
        matrix = {}
        for width in (1280, 360):
            page.set_viewport_size({'width': width, 'height': 800})
            for role in ROLES:
                page.select_option('#preview', role)
                page.wait_for_timeout(50)
                allowed = 0
                for r in routes:
                    path = r['path'].replace(':id', 'sample')
                    expect = page.evaluate("""async ([r, k]) => {
                        const { checkAccess } = await import('./js/auth/permissions.js');
                        const { previewSession } = await import('./js/auth/preview.js');
                        return checkAccess(r, previewSession(k)); }""", [r, role])
                    go(page, path)
                    h1 = page.inner_text('h1')
                    now = page.evaluate('location.hash')
                    tag = f'{width}px {role} {path}'
                    if expect == 'ok':
                        allowed += 1
                        check(h1 != 'Access denied' and h1 != 'Page not found', f'{tag}: got {h1}')
                        check(page.locator('#main .empty:has-text("could not be displayed")').count() == 0, f'{tag}: render error')
                    elif expect == 'login':
                        check(now.startswith('#/login?next='), f'{tag}: expected login, at {now}')
                    elif expect == 'forbidden':
                        check(h1 == 'Access denied', f'{tag}: expected denial, got {h1}')
                    else:
                        check(now != '#' + path, f'{tag}: guest-only page stayed open')
                    over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
                    check(over <= 0, f'{tag}: horizontal overflow {over}px')
                    # every in-app link must resolve to a route
                    bad = page.evaluate("""async () => {
                        const { routes } = await import('./js/routes.js'); const { matchRoute, parseHash } = await import('./js/router.js');
                        return [...document.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href')).filter(h => !matchRoute(routes, parseHash(h).path)); }""")
                    check(not bad, f'{tag}: broken links {bad}')
                matrix[role] = allowed
                # every sidebar item opens without denial
                go(page, '/')
                for href in page.eval_on_selector_all('#sidebar a', 'els => els.map(a => a.getAttribute("href"))'):
                    go(page, href[1:])
                    check(page.inner_text('h1') != 'Access denied' and page.evaluate('location.hash') == href, f'{role}: sidebar {href} blocked')
        print('pages open per role:', matrix)

        # mobile drawer
        page.select_option('#preview', 'verified_student'); page.evaluate("location.hash = '#/app/dashboard'"); page.wait_for_timeout(200)
        page.set_viewport_size({'width': 390, 'height': 800})
        page.select_option('#preview', 'verified_student'); page.wait_for_timeout(100)
        check(not page.is_visible('#sidebar a'), 'drawer should start closed')
        page.click('#burger'); page.wait_for_timeout(400)
        check(page.is_visible('#sidebar a'), 'drawer opens')
        page.keyboard.press('Escape'); page.wait_for_timeout(400)
        check(not page.is_visible('#sidebar a'), 'Escape closes drawer')
        page.click('#burger'); page.wait_for_timeout(400)
        page.click('#sidebar a[href="#/app/courses"]'); page.wait_for_timeout(400)
        check(page.inner_text('h1') == 'Courses' and not page.is_visible('#sidebar a'), 'drawer navigates then closes')
        page.set_viewport_size({'width': 1280, 'height': 800})

        # forms never pretend to succeed
        page.select_option('#preview', 'guest'); page.wait_for_timeout(100)
        go(page, '/login')
        page.click('#main [type=submit]')
        check(page.locator('.field-error:has-text("required")').count() == 2, 'required validation')
        page.fill('input[name=email]', 'a@b.co'); page.fill('input[name=password]', 'secret123'); page.click('#main [type=submit]')
        page.wait_for_selector('.toast.error')
        check('not connected' in page.inner_text('.toast.error'), 'login reports not connected')
        check(page.input_value('input[name=email]') == 'a@b.co' and page.locator('#main >> text=Log out').count() == 0, 'no fake login')
        go(page, '/register')
        for n, v in [('full_name', 'A'), ('registration_number', '1'), ('email', 'bad'), ('password', 'short'), ('confirm', 'other')]:
            page.fill(f'input[name={n}]', v)
        page.click('#main [type=submit]')
        check(page.locator('.field-error:not(:empty)').count() == 3, 'register validation')

        # modal + tabs
        page.select_option('#preview', 'platform_owner'); page.wait_for_timeout(100)
        go(page, '/admin/departments')
        page.click('#main >> text=Add department')
        check(page.is_visible('dialog[open]'), 'modal opens')
        page.fill('dialog input[name=name]', 'X'); page.fill('dialog input[name=head]', 'Y'); page.click('dialog [type=submit]')
        page.wait_for_timeout(200)
        check(page.is_visible('dialog[open]'), 'modal stays open when save fails')
        page.keyboard.press('Escape'); page.wait_for_timeout(100)
        check(page.locator('dialog').count() == 0, 'modal closes')
        check('Backend not connected' in page.inner_text('#main table'), 'honest empty state')

        # log out of preview, unknown route, open-redirect guard
        go(page, '/app/settings'); page.click('#main >> text=Log out'); page.click('dialog button:has-text("Log out")'); page.wait_for_timeout(200)
        check(page.input_value('#preview') == 'guest' and page.inner_text('h1') == 'Login', 'log out')
        go(page, '/nope'); check(page.inner_text('h1') == 'Page not found', '404')
        unsafe = page.evaluate("async () => { const { safeNext } = await import('./pages/auth.js'); return ['//evil.com', 'https://evil.com', '/\\\\evil.com'].map(safeNext); }")
        check(unsafe == [None, None, None], 'unsafe next rejected')
        check(not errors, f'console errors: {errors[:5]}')
        ctx.close()

        # ---- mocked backend: loading, data, escaping, error, retry, expiry ----
        ctx = browser.new_context(service_workers='block')
        ctx.route(re.compile(r'https://fonts\.'), lambda r: r.abort())
        config = (ROOT / 'js/config.js').read_text().replace("apiBaseUrl: ''", "apiBaseUrl: '/api/v1'")
        service = (ROOT / 'js/services/auth.service.js').read_text().replace('let provider = null;', "let provider = { getAccessToken: async () => 't', signOut: async () => {} };")
        ctx.route('**/js/config.js', lambda r: r.fulfill(body=config, content_type='text/javascript'))
        ctx.route('**/js/services/auth.service.js', lambda r: r.fulfill(body=service, content_type='text/javascript'))
        state = {'mode': 'ok', 'sent': []}
        def api(route):
            url = route.request.url
            if url.endswith('/me'):
                return route.fulfill(json={'id': '1', 'email_verified': True, 'roles': [{'role': 'department_admin', 'scope': {'type': 'department', 'id': 'd1', 'name': 'Computer Studies'}}]})
            state['sent'].append((route.request.method, url))
            if state['mode'] == 'fail': return route.fulfill(status=500, json={'detail': 'Database unavailable'})
            if state['mode'] == 'expired': return route.fulfill(status=401, json={})
            route.fulfill(json={'items': [{'id': '7', 'name': '<img src=x onerror=window.pwned=1>', 'department': 'CS', 'level': 'Diploma'}]})
        ctx.route('**/api/v1/**', api)
        page, errors = ctx.new_page(), []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + '#/admin/programmes')
        page.wait_for_selector('td:has-text("onerror")')
        check(page.locator('#preview').count() == 0, 'preview disabled once a backend is configured')
        check(page.evaluate('window.pwned') is None and page.locator('#main td img').count() == 0, 'API data is escaped')
        check('Computer Studies' in page.inner_text('#main') and 'scope_id=d1' in state['sent'][-1][1], 'scope is shown and sent')
        go(page, '/admin/users'); check(page.inner_text('h1') == 'Access denied', 'department admin cannot manage users')
        state['mode'] = 'fail'; go(page, '/admin/programmes')
        page.wait_for_selector('#main [role=alert]')
        state['mode'] = 'ok'; page.click('text=Try again'); page.wait_for_selector('td:has-text("onerror")')
        check(True, 'retry recovers')
        state['mode'] = 'expired'; go(page, '/admin/courses'); page.wait_for_timeout(500)
        check(page.evaluate('location.hash').startswith('#/login'), '401 returns to login')
        check(not errors, f'mock errors: {errors}')
        ctx.close()

        # ---- password-reset link lands on the new-password form ----
        ctx = browser.new_context(service_workers='block')
        ctx.route(re.compile(r'https://fonts\.'), lambda r: r.abort())
        ctx.route('**/js/services/auth.service.js', lambda r: r.fulfill(content_type='text/javascript',
            body=service.replace('signOut: async () => {} };', 'signOut: async () => {}, handleCallback: async () => {} };')))
        page = ctx.new_page()
        page.goto(BASE + '?flow=recovery&code=abc')
        page.wait_for_function("location.hash === '#/reset-password'", timeout=5000)
        check(page.inner_text('h1') == 'Reset Password', 'recovery link')
        ctx.close()

        # ---- PWA: works offline after first visit ----
        ctx = browser.new_context()
        page = ctx.new_page()
        page.goto(BASE)
        page.evaluate('navigator.serviceWorker.ready.then(() => true)')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        ctx.set_offline(True)
        page.reload(); page.wait_for_selector('h1')
        check('digital campus' in page.inner_text('h1'), 'offline reload')
        go(page, '/about'); check(page.inner_text('h1') == 'About', 'offline navigation')
        cached = page.evaluate("caches.keys().then(async k => (await (await caches.open(k[0])).keys()).map(r => r.url))")
        check(not any('/api/' in u for u in cached), 'no API responses cached')
        browser.close()
finally:
    server.terminate()

print(f'{checks} checks, {len(fails)} failed')
for f in fails[:30]:
    print(' -', f)
sys.exit(1 if fails else 0)
