import { api } from '../js/services/api.js';
import { scopesFor } from '../js/auth/permissions.js';
import { cardSection, statsView } from '../components/dashboard.js';
import { resourcePage } from '../components/resource-page.js';
import { lead, heading } from '../components/ui.js';
import { createForm } from '../components/form.js';
import { select } from '../components/filters.js';
import { toastError } from '../components/toast.js';

const DASH = {
  class: ['class.manage', 'class', [['/class/members', 'Class Members', 'People in your class.', 'users'],
    ['/class/announcements', 'Class Announcements', 'Tell your class.', 'megaphone'], ['/class/events', 'Class Events', 'Plan class activities.', 'calendar']]],
  department: ['department.manage', 'department', [['/department/members', 'Department Members', 'Students and staff.', 'users'],
    ['/admin/programmes', 'Programmes', 'Manage programmes.', 'layers'], ['/admin/courses', 'Courses', 'Manage courses.', 'book'],
    ['/admin/resources', 'Resources', 'Academic materials.', 'folder']]],
  club: ['club.manage', 'club', [['/club/members', 'Club Members', 'Your members.', 'users'], ['/club/events', 'Club Events', 'Plan club events.', 'calendar']]],
  teaching: ['teaching.view', 'course', [['/admin/courses', 'My Courses', 'Courses assigned to you.', 'book'],
    ['/admin/resources', 'Course Resources', 'Share materials.', 'folder'], ['/admin/assignments', 'Assignments', 'Set and track work.', 'clipboard']]],
};
const dash = (area) => ({ session }) => {
  const [perm, type, cards] = DASH[area];
  const scopes = scopesFor(session, perm, type);
  return [lead(scopes.length ? `Assigned: ${scopes.map((s) => s.name || s.id).join(', ')}` : `No ${type} is assigned to this account.`),
    ...cardSection(null, cards), heading('Activity'), statsView(area, { scope_id: scopes[0]?.id })];
};
export const classDashboard = dash('class');
const departmentOverview = dash('department');
export function departmentDashboard(ctx) {
  const scopes = scopesFor(ctx.session, 'department.manage', 'department');
  if (!scopes.length) return departmentOverview(ctx);
  let id = scopes[0].id;
  const fill = () => {
    form.reset();
    const wanted = id;
    api.admin.departments.get(wanted).then((d) => { if (wanted === id) form.setValues(d); })
      .catch((e) => { if (e.name !== 'NotConnectedError') toastError(e); });
  };
  const form = createForm({ submitLabel: 'Save department', success: 'Department saved.',
    fields: [{ name: 'name', label: 'Department name' }, { name: 'head', label: 'Head of department' },
      { name: 'description', label: 'Description', type: 'textarea', required: false }],
    onSubmit: (v) => api.admin.departments.update(id, v) });
  fill();
  return [...departmentOverview(ctx), heading('Department information'),
    scopes.length > 1 ? select('Choose department', scopes.map((s) => [s.id, s.name || s.id]), (v) => { id = v; fill(); }) : null, form];
}
export const clubDashboard = dash('club');
export const teachingDashboard = dash('teaching');

const eventFields = [{ name: 'title', label: 'Event' }, { name: 'date', label: 'Date', type: 'date' }, { name: 'venue', label: 'Venue' }];
const edit = { label: 'Edit', kind: 'edit' };
const remove = { label: 'Remove', kind: 'delete' };
const page = (group, key, cfg) => (ctx) => resourcePage({ api: api[group][key], ...cfg,
  empty: { title: `No ${cfg.plural} yet`, text: 'Records appear here once added.' } }, ctx);
const events = (group, plural) => page(group, 'events', { plural, noun: 'event', columns: [['title', 'Event'], ['date', 'Date'], ['venue', 'Venue']],
  create: 'Add event', fields: eventFields, actions: [edit, remove] });

export const classMembers = page('class', 'members', { plural: 'class members', noun: 'member', columns: [['name', 'Name'], ['registration_number', 'Reg. number'], ['status', 'Status']] });
export const classAnnouncements = page('class', 'announcements', { plural: 'announcements', noun: 'announcement', columns: [['title', 'Title'], ['date', 'Date']],
  create: 'New announcement', fields: [{ name: 'title', label: 'Title' }, { name: 'body', label: 'Message', type: 'textarea' }], actions: [edit, remove] });
export const classEvents = events('class', 'class events');
export const departmentMembers = page('department', 'members', { plural: 'members', noun: 'member', columns: [['name', 'Name'], ['programme', 'Programme'], ['year', 'Year']] });
export const clubMembers = page('club', 'members', { plural: 'club members', noun: 'member', columns: [['name', 'Name'], ['role', 'Role'], ['joined', 'Joined']],
  create: 'Add member', fields: [{ name: 'email', label: 'Member email', type: 'email' }, { name: 'role', label: 'Club role', type: 'select', options: ['Member', 'Secretary', 'Treasurer'] }],
  actions: [remove] });
export const clubEvents = events('club', 'club events');
