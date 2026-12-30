import { config } from '../config.js';
import { authService } from './auth.service.js';

export class NotConnectedError extends Error {
  constructor() { super('The backend is not connected yet.'); this.name = 'NotConnectedError'; }
}
export class ApiError extends Error {
  constructor(status, message) { super(message); this.name = 'ApiError'; this.status = status; }
}
const MESSAGES = { 401: 'Your session has ended. Log in again.', 403: 'You do not have permission to do that.', 404: 'That item was not found.', 429: 'Too many requests. Wait a moment and retry.' };

export async function request(path, { method = 'GET', body, params } = {}) {
  if (!config.apiBaseUrl) throw new NotConnectedError();
  const url = new URL(config.apiBaseUrl.replace(/\/$/, '') + path, location.origin);
  for (const [k, v] of Object.entries(params || {})) if (v !== '' && v != null) url.searchParams.set(k, v);
  const headers = { Accept: 'application/json' };
  const token = await authService.getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(url, { method, headers, body: isForm ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(config.requestTimeoutMs) });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.');
  }
  if (res.status === 401) dispatchEvent(new CustomEvent('coe:unauthorised'));
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, MESSAGES[res.status] || (typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status}).`));
  }
  return res.status === 204 ? null : res.json();
}
