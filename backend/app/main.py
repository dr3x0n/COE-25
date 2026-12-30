"""FastAPI layer: reads the request, checks the token, passes it to app.api.handle."""
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config
from .api import handle
from .auth import verify_token
from .db import Db
from .errors import ApiError

MAX_BODY = 11 * 1048576
LIMITS = {'public/contact': (5, 600), 'assistant/ask': (20, 600), 'me/verification': (5, 600)}  # requests, seconds
hits = defaultdict(deque)

app = FastAPI(title='COE25 HUB API')
app.add_middleware(CORSMiddleware, allow_origins=config.ORIGINS, allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
                   allow_headers=['Authorization', 'Content-Type'])


@app.exception_handler(ApiError)
async def on_api_error(_request, exc: ApiError):
    return JSONResponse({'detail': exc.detail}, status_code=exc.status)


@app.get('/health')
def health():
    return {'ok': True, 'configured': bool(config.SUPABASE_URL and config.ANON_KEY)}


def rate_limit(path, who):
    if path not in LIMITS:
        return
    count, window = LIMITS[path]
    queue, now = hits[(path, who)], time.monotonic()
    while queue and now - queue[0] > window:
        queue.popleft()
    if len(queue) >= count:
        raise ApiError(429, 'Too many requests.')
    queue.append(now)


@app.api_route('/api/v1/{path:path}', methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
async def api(path: str, request: Request):
    if not (config.SUPABASE_URL and config.ANON_KEY):
        raise ApiError(503, 'The server is not configured.')
    path = path.strip('/')
    rate_limit(path, request.client.host if request.client else '?')
    if int(request.headers.get('content-length') or 0) > MAX_BODY:
        raise ApiError(413, 'That upload is too large.')

    header = request.headers.get('authorization', '')
    token = header[7:] if header.lower().startswith('bearer ') else None
    claims = await run_in_threadpool(verify_token, token) if token else None

    body, files = {}, {}
    content_type = request.headers.get('content-type', '')
    if content_type.startswith('multipart/form-data'):
        for key, value in (await request.form()).items():
            if isinstance(value, str):
                body[key] = value
            else:
                files[key] = await value.read(MAX_BODY)
    elif request.method in ('POST', 'PUT', 'PATCH'):
        raw = await request.body()
        if len(raw) > MAX_BODY:
            raise ApiError(413, 'That request is too large.')
        if raw:
            try:
                body = await request.json()
            except ValueError:
                raise ApiError(400, 'The request is not valid JSON.')
            if not isinstance(body, dict):
                raise ApiError(400, 'Expected a JSON object.')

    return await run_in_threadpool(handle, request.method, path, Db(token), claims, dict(request.query_params), body, files)
