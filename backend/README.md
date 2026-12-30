# COE25 HUB – Backend

FastAPI + Supabase (Postgres, Auth, Storage). It implements the endpoints the frontend calls in `js/services/api.js`.

Authorisation is enforced twice: in the API (`app/permissions.py`) and in the database (Row Level Security).
The API talks to Supabase with the **user's own token**, so the database rules always apply.

## Tested and not tested

- **Tested** on PostgreSQL 16 with a small stand-in for Supabase: the SQL schema, security rules, route handlers,
  permission checks and token verification.
- **Not tested:** `app/main.py` (FastAPI), `app/db.py` (calls to Supabase), `04_storage.sql` behaviour, invitations,
  and a real frontend-to-backend login. Try these first.

## Setup

1. In Supabase > SQL editor, run these once, in order: `supabase/01_schema.sql`, `02_security.sql`,
   `03_functions.sql`, `04_storage.sql`.
2. In Authentication settings: turn on **Confirm email**, add `http://localhost:5173/**` to redirect URLs,
   and configure Google if you want it. Use asymmetric JWT signing keys.
3. In this folder:

       python3 -m venv .venv && source .venv/bin/activate
       pip install -r requirements.txt
       cp .env.example .env      # fill in your values
       uvicorn app.main:app --reload --port 8000 --env-file .env

4. Open http://localhost:8000/health. It should show `"configured": true`.
5. Frontend `js/config.js`: `apiBaseUrl: 'http://localhost:8000/api/v1'`, plus your Supabase URL and anon key.
   Then follow the Supabase adapter steps in the frontend (add the library and call `setAuthProvider`).
6. Register through the frontend, confirm your email, then run `supabase/make_owner.sql` with your email.

## Adding things that have no screen yet

Use the Supabase table editor for: `classes`, `class_members`, `timetable`, `calendar_dates`, `opportunities`.
Then give someone the CR role on **Roles & Permissions** using the class name. Clubs, departments and courses
can also be given by name or code.

## Known gaps

- **AI Assistant** returns "not configured" until you add a provider in `app/routes_student.py`.
- **Files** upload to private buckets, but the frontend has no download buttons yet.
- **Invites** need the service-role key; the invited user's first-time password screen is not built.
- Lists return up to 100 rows; there is no paging yet.
- The rate limit is in memory, per server process. Use a shared one if you run several servers.
- Office files must be `.docx`, `.xlsx`, `.pptx` or zipped; old `.doc` files are rejected.

## Tests

    pip install pytest
    bash tests/run.sh      # needs PostgreSQL 15+ installed; run as a non-root user

## Before going live

Serve over HTTPS, set `FRONTEND_ORIGINS` to your real domain, keep `.env` private, limit request size at your
host or proxy, and have someone review the security rules.
