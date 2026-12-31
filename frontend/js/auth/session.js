
import { authService } from '../services/auth.service.js';
import { request } from '../services/http.js';
import { normaliseSession } from './permissions.js';
import {
  previewAllowed,
  previewSession,
  readPreview,
  writePreview
} from './preview.js';

let current = null;
let refreshVersion = 0;

const listeners = new Set();

export const getSession = () => current;

/**
 * Subscribe to session changes.
 * Returns an unsubscribe function.
 */
export function onSessionChange(fn) {
  if (typeof fn !== 'function') {
    throw new TypeError('Session listener must be a function.');
  }

  listeners.add(fn);

  return () => {
    listeners.delete(fn);
  };
}

/**
 * Update the active session and notify subscribers.
 */
function set(next) {
  current = next;

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error) {
      console.error('Session listener failed:', error);
    }
  }

  return current;
}

/**
 * Load the authenticated user from the backend.
 * Roles and permissions are never trusted from browser storage.
 */
export async function refreshSession() {
  const version = ++refreshVersion;

  try {
    const token = await authService.getAccessToken();

    // Another session operation happened while checking the token.
    if (version !== refreshVersion) {
      return current;
    }

    if (!token) {
      return set(
        previewAllowed()
          ? previewSession(readPreview())
          : null
      );
    }

    const profile = await request('/me');

    // Ignore stale responses after logout or another refresh.
    if (version !== refreshVersion) {
      return current;
    }

    return set(normaliseSession(profile));

  } catch (error) {
    if (version === refreshVersion) {
      console.warn('Could not refresh session:', error);
      set(null);
    }

    return current;
  }
}

/**
 * Change preview role.
 * Preview sessions are only available when preview mode is allowed.
 */
export function setPreviewRole(key) {
  if (!previewAllowed()) {
    return current;
  }

  refreshVersion++;

  writePreview(key);

  return set(previewSession(key));
}

/**
 * Sign out the current user.
 */
export async function signOut() {
  refreshVersion++;

  if (current?.preview) {
    writePreview('guest');
    return set(previewSession('guest'));
  }

  try {
    await authService.signOut();
  } catch (error) {
    console.error('Sign out failed:', error);
    throw error;
  } finally {
    set(null);
  }

  return current;
}

/**
 * Immediately invalidate the local session.
 */
export function expireSession() {
  refreshVersion++;
  return set(null);
}
