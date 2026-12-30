// One place for every FastAPI endpoint. Paths are a proposal; align them with the backend.
import { request } from './http.js';

const enc = encodeURIComponent;
const resource = (base) => ({
  list: (params) => request(base, { params }),
  get: (id) => request(`${base}/${enc(id)}`),
  create: (body) => request(base, { method: 'POST', body }),
  update: (id, body) => request(`${base}/${enc(id)}`, { method: 'PATCH', body }),
  remove: (id) => request(`${base}/${enc(id)}`, { method: 'DELETE' }),
  action: (id, name, body) => request(`${base}/${enc(id)}/${name}`, { method: 'POST', body }),
});
const names = (prefix, list) => Object.fromEntries(list.map((n) => [n, resource(`${prefix}/${n}`)]));

export const api = {
  public: names('/public', ['events', 'clubs', 'opportunities']),
  student: names('', ['departments', 'programmes', 'courses', 'materials', 'assignments', 'submissions', 'timetable', 'calendar',
    'posts', 'stories', 'groups', 'conversations', 'notifications', 'events', 'opportunities', 'listings', 'bookmarks']),
  class: names('/class', ['members', 'announcements', 'events']),
  department: names('/department', ['members']),
  club: names('/club', ['members', 'events']),
  admin: names('/admin', ['users', 'verifications', 'departments', 'programmes', 'courses', 'resources', 'assignments',
    'announcements', 'events', 'clubs', 'moderation', 'reports', 'roles', 'permissions', 'audit-logs']),
  contact: (body) => request('/public/contact', { method: 'POST', body }),
  profile: { get: () => request('/me/profile'), save: (body) => request('/me/profile', { method: 'PUT', body }) },
  verification: { submit: (body) => request('/me/verification', { method: 'POST', body }) },
  notificationsReadAll: () => request('/notifications/read-all', { method: 'POST' }),
  messages: {
    list: (id) => request(`/conversations/${enc(id)}/messages`),
    send: (id, body) => request(`/conversations/${enc(id)}/messages`, { method: 'POST', body }),
  },
  assistant: { ask: (body) => request('/assistant/ask', { method: 'POST', body }) },
  analytics: (params) => request('/admin/analytics', { params }),
  dashboard: (area, params) => request(`/dashboards/${area}`, { params }),
  settings: { get: () => request('/admin/settings'), save: (body) => request('/admin/settings', { method: 'PUT', body }) },
};

/** Accepts either a bare array or { items: [] }. */
export const itemsOf = (data) => (Array.isArray(data) ? data : data?.items || []);