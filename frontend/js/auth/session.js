import { authService } from '../services/auth.service.js';
import { request } from '../services/http.js';
import { normaliseSession } from './permissions.js';
import { previewAllowed, previewSession, readPreview, writePreview } from './preview.js';

let current = null;
const listeners = new Set();
export const getSession = () => current;
export const onSessionChange = (fn) => listeners.add(fn);
function set(next) { current = next; listeners.forEach((fn) => fn(next)); }

/** Roles always come from the backend (/me), never from browser storage or token claims edited client-side. */
export async function refreshSession() {
  if (await authService.getAccessToken()) {
    try { return set(normaliseSession(await request('/me'))); } catch (e) { console.warn('Could not load profile', e); return set(null); }
  }
  set(previewAllowed() ? previewSession(readPreview()) : null);
}
export function setPreviewRole(key) { if (previewAllowed()) { writePreview(key); set(previewSession(key)); } }
export async function signOut() {
  if (current?.preview) return setPreviewRole('guest');
  try { await authService.signOut(); } finally { set(null); }
}
export const expireSession = () => set(null);
