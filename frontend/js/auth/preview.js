
/**
 * COE25 HUB layout preview.
 *
 * Preview is for UI testing only.
 * It does not authenticate users or grant real permissions.
 * Disabled on production hosts and whenever backend services
 * are configured.
 */

import { config } from '../config.js';
import { normaliseSession } from './permissions.js';

const KEY = 'coe25.preview';

const VALID_PREVIEWS = new Set([
  'guest',
  'unverified_student',
  'verified_student',
  'cr',
  'club_leader',
  'cr+club_leader',
  'department_admin',
  'lecturer',
  'super_admin',
  'platform_owner'
]);

export const PREVIEWS = {
  guest: 'Guest',
  unverified_student: 'Unverified Student',
  verified_student: 'Verified Student',
  cr: 'Class Representative',
  club_leader: 'Club Leader',
  'cr+club_leader': 'CR + Club Leader',
  department_admin: 'Department Admin',
  lecturer: 'Lecturer',
  super_admin: 'Super Admin',
  platform_owner: 'Platform Owner'
};

export const previewAllowed = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  const hostname = window.location.hostname;

  return (
    config.allowPreview === true &&
    Array.isArray(config.previewHosts) &&
    config.previewHosts.includes(hostname) &&
    !config.apiBaseUrl &&
    !config.supabaseUrl
  );
};

const scope = (type, id, name) => ({
  type,
  id,
  name
});

const ASSIGNMENTS = {
  cr: {
    role: 'cr',
    scope: scope('class', 'preview-class', 'Sample class')
  },

  club_leader: {
    role: 'club_leader',
    scope: scope('club', 'preview-club', 'Sample club')
  },

  department_admin: {
    role: 'department_admin',
    scope: scope(
      'department',
      'preview-dept',
      'Sample department'
    )
  },

  lecturer: {
    role: 'lecturer',
    scope: scope('course', 'preview-course', 'Sample course')
  },

  super_admin: {
    role: 'super_admin'
  },

  platform_owner: {
    role: 'platform_owner'
  }
};

function isValidPreview(key) {
  return (
    typeof key === 'string' &&
    VALID_PREVIEWS.has(key)
  );
}

/**
 * Build a temporary UI preview session.
 * All preview accounts use a verified email so that
 * student verification and email verification remain separate.
 */
export function previewSession(key) {
  if (!previewAllowed() || !isValidPreview(key)) {
    return null;
  }

  if (key === 'guest') {
    return null;
  }

  const studentVerified = [
    'verified_student',
    'cr',
    'club_leader',
    'cr+club_leader'
  ].includes(key);

  const roles = key
    .split('+')
    .map((role) => ASSIGNMENTS[role])
    .filter(Boolean);

  const session = normaliseSession({
    id: 'preview',
    name: 'Preview user',
    email: 'preview@coe25.local',

    email_verified: true,
    student_verified: studentVerified,
    suspended: false,

    roles
  });

  if (!session) {
    return null;
  }

  return {
    ...session,
    preview: key
  };
}

/**
 * Read the selected preview role safely.
 */
export function readPreview() {
  if (!previewAllowed()) {
    return 'guest';
  }

  try {
    const key = window.sessionStorage.getItem(KEY);

    return isValidPreview(key) ? key : 'guest';
  } catch {
    return 'guest';
  }
}

/**
 * Save the selected preview role.
 */
export function writePreview(key) {
  if (!previewAllowed() || !isValidPreview(key)) {
    return false;
  }

  try {
    window.sessionStorage.setItem(KEY, key);
    return true;
  } catch {
    return false;
  }
}
