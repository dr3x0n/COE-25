// LAYOUT PREVIEW, NOT AUTHENTICATION. No credentials, tokens or data are involved.
// Disabled on any non-local host and as soon as a backend is configured.
import { config } from '../config.js';
import { normaliseSession } from './permissions.js';

const KEY = 'coe25.preview';
export const previewAllowed = () =>
  config.allowPreview && config.previewHosts.includes(location.hostname) && !config.apiBaseUrl && !config.supabaseUrl;

const scope = (type, id, name) => ({ type, id, name });
const A = {
  cr: { role: 'cr', scope: scope('class', 'preview-class', 'Sample class') },
  club_leader: { role: 'club_leader', scope: scope('club', 'preview-club', 'Sample club') },
  department_admin: { role: 'department_admin', scope: scope('department', 'preview-dept', 'Sample department') },
  lecturer: { role: 'lecturer', scope: scope('course', 'preview-course', 'Sample course') },
  super_admin: { role: 'super_admin' },
  platform_owner: { role: 'platform_owner' },
};
export const PREVIEWS = {
  guest: 'Guest', unverified_student: 'Unverified Student', verified_student: 'Verified Student',
  cr: 'Class Representative', club_leader: 'Club Leader', 'cr+club_leader': 'CR + Club Leader',
  department_admin: 'Department Admin', lecturer: 'Lecturer', super_admin: 'Super Admin', platform_owner: 'Platform Owner',
};

export function previewSession(key) {
  if (!previewAllowed() || key === 'guest' || !Object.hasOwn(PREVIEWS, key)) return null;
  const student = ['verified_student', 'cr', 'club_leader', 'cr+club_leader'].includes(key);
  const session = normaliseSession({
    id: 'preview', name: 'Preview user', email_verified: key !== 'unverified_student', student_verified: student,
    roles: key.split('+').map((k) => A[k]).filter(Boolean),
  });
  return { ...session, preview: key };
}
export const readPreview = () => { try { return sessionStorage.getItem(KEY) || 'guest'; } catch { return 'guest'; } };
export const writePreview = (k) => { try { sessionStorage.setItem(KEY, k); } catch { /* storage blocked */ } };
