# COE25 HUB – Frontend

HTML5, CSS3 and vanilla JavaScript (ES modules), installable as a PWA. No build step and no runtime dependencies.
The visual design follows `COE25_HUB_All_Pages_Preview.html`.

**Status: frontend only.** No backend or sign-in provider is connected. Forms validate, then say nothing was sent. Lists show empty states.

## Run

From this folder (opening `index.html` directly will not work):

    python3 -m http.server 5173 --bind 127.0.0.1

Open http://localhost:5173

### Layout preview

The "View as" selector in the top bar shows each role's menus and pages. It is **not a login**: there are no credentials or data.
It appears only on `localhost`/`127.0.0.1` while no backend is set in `js/config.js`. Set `allowPreview: false` to remove it.

## Folders

| Path | Contents |
|---|---|
| `index.html` | App shell |
| `pages/` | Page views (public, auth, student, leadership, admin, system) |
| `components/` | Navbar, sidebar, mobile nav, footer, dashboard, table, cards, forms, modals, filters, toasts, states |
| `css/` | `tokens` (colours, fonts), `base`, `layout`, `components` |
| `js/routes.js` | Every route and the permission it needs |
| `js/auth/` | Roles, permission checks, session, layout preview |
| `js/services/` | HTTP client, auth adapter, FastAPI endpoint map |
| `assets/` | App icons (placeholders), Lucide licence |
| `tests/`, `tools/` | Tests and the service worker generator |

## Roles

A user can hold several roles. Leader and staff roles carry a scope (class, club, department or course).

| Role | Can use |
|---|---|
| Guest | Public pages, plus the sign-in pages |
| Unverified Student | Dashboard, profile, settings, student verification |
| Verified Student | Academic and social features |
| Class Representative | Student features, plus the assigned class |
| Club Leader | Student features, plus the assigned club |
| Department Admin | Assigned department: details, members, programmes, courses, resources |
| Lecturer | Assigned courses: courses, resources, assignments |
| Super Admin | Users, verification, content and operations |
| Platform Owner | Everything, including Roles & Permissions and system Settings |

Choices I made that you should confirm (edit `js/auth/roles.js`):

- Only the Platform Owner can open Roles & Permissions and system Settings.
- Staff roles (lecturer, department admin, admins) do not get student social features unless they also hold a student role.
- Lecturers edit assigned courses but cannot create or delete courses.
- An unverified email removes all roles until it is verified.

## Security: what the backend must do

Route guards and hidden menus are for usability only. Anyone can change browser code.

1. FastAPI must verify the Supabase JWT on every request and check role **and scope**.
2. Enable Row Level Security on every table. Never ship the service-role key; only the anon key goes in `js/config.js`.
3. Roles must come from server-controlled tables, not user-editable metadata.
4. Never trust `scope_id` from the client; check it against the user's assignments.
5. Validate uploads (type, size) and all input server-side. Rate-limit auth, contact and AI endpoints.
6. Serve over HTTPS and send the CSP as a header (add `frame-ancestors 'none'`). Narrow `connect-src` to your own domains.

## Connecting the backend

1. Set `apiBaseUrl`, `supabaseUrl` and `supabaseAnonKey` in `js/config.js`. This switches the preview off.
2. Plug in Supabase as described in `js/services/supabase.example.js`. It is an untested example; the library is not included.
3. In Supabase, add your site URL to the allowed redirect URLs and enable Google.
4. Implement the endpoints in `js/services/api.js`. The paths and field names are a proposal; adjust them to match your API.

Expected responses:

    GET /me -> { "id": "...", "name": "...", "email": "...", "email_verified": true, "student_verified": true,
                 "roles": [ { "role": "cr", "scope": { "type": "class", "id": "...", "name": "..." } } ] }
    lists   -> [ ... ] or { "items": [ ... ] }
    GET /dashboards/{me|class|department|club|teaching|admin} -> { "stats": [ { "label": "...", "value": 0 } ] }
    GET /admin/analytics -> { "series": [ { "label": "...", "value": 0 } ] }
    POST /assistant/ask  -> { "answer": "..." }

Endpoint role names are the keys in `js/auth/roles.js`.

## PWA

After changing any app file, run `python3 tools/build-sw.py` to refresh the offline cache.
The service worker caches app files only, never API responses. It is network-first, so updates show when online.
Installing needs HTTPS (or localhost). Google Fonts are not cached, so offline uses system fonts.

## Tests

    node --test tests/permissions.test.js   # permission rules (Node 20+)
    python3 tests/e2e.py                    # browser tests (needs Python Playwright + Chromium)

The browser tests cover every route for every preview role at 1280px and 360px, menu links, forms, modals,
the mobile drawer, a mocked backend (data escaping, errors, retry, expired session) and offline loading.
They run in Chromium only, with Google Fonts blocked.

## Before launch

- Review the draft Terms and Privacy text.
- Replace the photo slots and placeholder icons with approved DIT images.
- Test with real fonts, on real phones, and in Safari and Firefox.
