# COE25 HUB

Web app (PWA) in `frontend/` (plain HTML/CSS/ES modules, no build step) and a FastAPI + Supabase API in `backend/`.

## Folders
- `frontend/` `index.html`, `css/`, `js/` (`services/` API and auth, `auth/` roles, `vendor/`), `pages/`, `components/`, `assets/`, `sw.js`, `tests/`
- `backend/` `app/` (routes, auth, permissions), `supabase/` (SQL), `tests/`

## Run locally
Needs Python 3.10+, a Supabase project, and Node 18+ for the frontend unit tests only.

1. In the Supabase SQL editor run once, in order: `backend/supabase/01_schema.sql` to `04_storage.sql`. Skip any already applied; if your database came from a different schema, use a new project.
2. Supabase Authentication: turn on **Confirm email**, add `http://localhost:5173/**` to redirect URLs, enable Google if wanted.
3. API:

       cd backend
       python3 -m venv .venv && source .venv/bin/activate    # Windows: .venv\Scripts\activate
       pip install -r requirements.txt
       cp .env.example .env                                  # fill in; skip if you already have .env
       uvicorn app.main:app --port 8000 --env-file .env

4. Frontend (second terminal): `cd frontend && python3 -m http.server 5173`, then open http://localhost:5173.
5. Register, confirm the email **in the same browser**, then run `backend/supabase/make_owner.sql` with your email.

Environment variables are listed in `backend/.env.example`. Browser settings are in `frontend/js/config.js` (public values only).

## Tests
- `cd frontend && npm test` and `python3 tests/e2e.py` (needs Playwright + Chromium)
- `cd backend && bash tests/run.sh` (needs PostgreSQL 15+, pytest, non-root user)

## Deploy
Host `frontend/` on any HTTPS static host. Run the API with uvicorn behind HTTPS. Set `apiBaseUrl` in `js/config.js`, `FRONTEND_ORIGINS` in the API environment, and add the site to Supabase redirect URLs. After changing frontend files run `python3 tools/build-sw.py`.

## Install as an app
Chrome/Edge: install icon in the address bar. Android: menu > Add to Home screen. iPhone: Safari > Share > Add to Home Screen.
Offline, the app shell opens; data needs a connection. API responses are never cached.

## Troubleshooting
- "Could not reach the server": API not running, wrong `apiBaseUrl`, or your address is missing from `FRONTEND_ORIGINS`.
- "Your session is not valid": the API `SUPABASE_URL` differs from the frontend one.
- Old screens after an update: run `build-sw.py`, then reload twice.

## Known gaps
AI Assistant has no provider; no file download buttons; no paging (100 rows); invited users have no first-password screen. See `backend/README.md`.
