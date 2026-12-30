import { el, html } from '../js/utils/dom.js';
import { api } from '../js/services/api.js';
import { can } from '../js/auth/permissions.js';
import { cardSection, statsView } from '../components/dashboard.js';
import { resourcePage } from '../components/resource-page.js';
import { createForm } from '../components/form.js';
import { dataView } from '../components/data-view.js';
import { tabs } from '../components/filters.js';
import { heading } from '../components/ui.js';
import { toastError } from '../components/toast.js';

export const dashboard = ({ session }) => [
  ...cardSection(null, [['/admin/users', 'Users', 'Accounts and status.', 'users', 'users.manage'],
    ['/admin/verifications', 'Student Verification', 'Pending requests.', 'badge', 'verification.review'],
    ['/admin/moderation', 'Moderation', 'Reported posts.', 'flag', 'moderation.manage'],
    ['/admin/analytics', 'Analytics', 'Platform activity.', 'chart', 'analytics.view']].filter((c) => can(session, c[4]))),
  heading('Overview'), statsView('admin')];

const t = (name, label, more = {}) => ({ name, label, ...more });
const edit = { label: 'Edit', kind: 'edit' };
const del = { label: 'Delete', kind: 'delete' };
/** columns as "key:Heading|key:Heading" */
const page = (key, plural, noun, columns, more = {}) => (ctx) => resourcePage({
  api: api.admin[key], plural, noun, columns: columns.split('|').map((c) => c.split(':')),
  empty: { title: `No ${plural} yet`, text: 'Records appear here from the database.' }, ...more }, ctx);
const crud = (create, fields, more = {}) => ({ create, fields, actions: [edit, del], ...more });

export const users = page('users', 'users', 'user', 'name:Name|email:Email|roles:Role|status:Status', {
  create: 'Invite user', fields: [t('email', 'Email', { type: 'email' }), t('role', 'Role', { type: 'select', options: [['verified_student', 'Verified Student'], ['lecturer', 'Lecturer'], ['department_admin', 'Department Admin']] })],
  actions: [{ label: 'Suspend', name: 'suspend', confirm: 'Suspend this account?' }, { label: 'Restore', name: 'restore' }] });
export const verifications = page('verifications', 'pending requests', 'request', 'name:Name|registration_number:Reg. number|submitted_at:Submitted|status:Status', {
  actions: [{ label: 'Approve', name: 'approve' }, { label: 'Reject', name: 'reject', confirm: 'Reject this verification request?' }] });
export const departments = page('departments', 'departments', 'department', 'name:Department|head:Head|programme_count:Programmes', crud('Add department', [t('name', 'Department'), t('head', 'Head')]));
export const programmes = page('programmes', 'programmes', 'programme', 'name:Programme|department:Department|level:Level', crud('Add programme',
  [t('name', 'Programme'), t('department', 'Department'), t('level', 'Level', { type: 'select', options: ['Certificate', 'Diploma', 'Bachelor', 'Master'] })]));
export const courses = page('courses', 'courses', 'course', 'code:Code|name:Course|programme:Programme', {
  create: 'Add course', createPerm: 'courses.create', fields: [t('code', 'Code'), t('name', 'Course'), t('programme', 'Programme')],
  actions: [edit, { ...del, perm: 'courses.create' }] });
export const resources = page('resources', 'resources', 'resource', 'title:Title|course:Course|uploaded_by:Uploaded by', crud('Upload resource',
  [t('title', 'Title'), t('course', 'Course'), t('file', 'File (up to 10 MB)', { type: 'file', maxMb: 10, required: false })]));
export const assignments = page('assignments', 'assignments', 'assignment', 'title:Title|course:Course|due:Due|submission_count:Submissions', crud('New assignment',
  [t('title', 'Title'), t('course', 'Course'), t('due', 'Due date', { type: 'date' }), t('instructions', 'Instructions', { type: 'textarea' })]));
export const announcements = page('announcements', 'announcements', 'announcement', 'title:Title|audience:Audience|date:Date', crud('New announcement',
  [t('title', 'Title'), t('audience', 'Audience', { type: 'select', options: ['Everyone', 'Students', 'Staff'] }), t('body', 'Message', { type: 'textarea' })]));
export const events = page('events', 'events', 'event', 'title:Event|date:Date|venue:Venue|status:Status', crud('Create event',
  [t('title', 'Event'), t('date', 'Date', { type: 'date' }), t('venue', 'Venue')]));
export const clubs = page('clubs', 'clubs', 'club', 'name:Club|leader:Leader|member_count:Members', crud('Add club', [t('name', 'Club'), t('leader', 'Leader email', { type: 'email' })]));
export const moderation = page('moderation', 'reported posts', 'report', 'post:Post|reported_by:Reported by|reason:Reason', {
  actions: [{ label: 'Dismiss', name: 'dismiss' }, { label: 'Remove post', name: 'remove', confirm: 'Remove this post for everyone?' }] });
export const reports = page('reports', 'reports', 'report', 'title:Report|created_at:Created|status:Status', {
  create: 'Generate report', fields: [t('type', 'Report type', { type: 'select', options: ['Users', 'Academics', 'Events', 'Moderation'] })] });
export const roles = page('roles', 'roles', 'role', 'name:Role|permissions:Permissions|user_count:Users', {
  create: 'Assign role', fields: [t('email', 'User email', { type: 'email' }),
    t('role', 'Role', { type: 'select', options: [['cr', 'Class Representative'], ['club_leader', 'Club Leader'], ['department_admin', 'Department Admin'], ['lecturer', 'Lecturer'], ['admin', 'Admin'], ['moderator', 'Moderator'], ['super_admin', 'Super Admin']] }),
    t('scope_id', 'Class, club, department or course ID', { required: false })] });
export const permissions = page('permissions', 'permissions', 'permission', 'holder:Role or user|permission:Permission', {
  create: 'Grant permission', fields: [t('target', 'admin, moderator or user email'),
    t('permission', 'Permission', { type: 'select', options: ['users.view', 'users.suspend', 'posts.moderate', 'reports.view', 'audit_logs.view'] })],
  actions: [{ label: 'Revoke', name: 'revoke', confirm: 'Revoke this permission?' }] });
export const auditLogs = page('audit-logs', 'log entries', 'entry', 'created_at:Time|user:User|action:Action');

export function analytics() {
  let range = '7 days';
  const view = dataView({ load: () => api.analytics({ days: range === 'Semester' ? 'semester' : parseInt(range, 10) }),
    isEmpty: (d) => !d?.series?.length,
    empty: { title: 'Not enough data yet', text: 'Charts appear when real activity is recorded.', iconName: 'chart' },
    render: (d) => {
      const max = Math.max(1, ...d.series.map((p) => Number(p.value) || 0));
      return el(html`<div class="panel">${d.series.map((p) => html`<label>${p.label}: ${p.value}
        <progress max="${max}" value="${Number(p.value) || 0}">${p.value}</progress></label>`)}</div>`);
    } });
  return [tabs(['7 days', '30 days', 'Semester'], (v) => { range = v; view.reload(); }, 'Range'), view.node];
}

export function systemSettings() {
  const form = createForm({ submitLabel: 'Save settings', success: 'Settings saved.', onSubmit: (v) => api.settings.save(v),
    fields: [t('platform_name', 'Platform name'), t('support_email', 'Support email', { type: 'email' })] });
  api.settings.get().then((s) => form.setValues(s)).catch((e) => { if (e.name !== 'NotConnectedError') toastError(e); });
  return [form];
}