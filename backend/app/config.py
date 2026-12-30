import os

SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
ANON_KEY = os.environ.get('SUPABASE_ANON_KEY', '')
# Optional, only for "Invite user". Keep it on the server. Never put it in the frontend.
SERVICE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
JWT_SECRET = os.environ.get('SUPABASE_JWT_SECRET', '')  # only for older HS256 projects
ORIGINS = [o.strip() for o in os.environ.get('FRONTEND_ORIGINS', 'http://localhost:5173').split(',') if o.strip()]
FRONTEND_URL = os.environ.get('FRONTEND_URL', ORIGINS[0] if ORIGINS else '')
