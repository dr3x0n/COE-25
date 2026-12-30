import { el, html } from '../js/utils/dom.js';
import { api, itemsOf } from '../js/services/api.js';
import { can, rolesOf } from '../js/auth/permissions.js';
import { ROLES } from '../js/auth/roles.js';
import { signOut } from '../js/auth/session.js';
import { authService } from '../js/services/auth.service.js';
import { cardSection, statsView } from '../components/dashboard.js';
import { resourcePage } from '../components/resource-page.js';
import { createForm } from '../components/form.js';
import { dataView } from '../components/data-view.js';
import { button, link, row, lead, heading, cardGrid } from '../components/ui.js';
import { tabs } from '../components/filters.js';
import { emptyState } from '../components/states.js';
import { confirmModal } from '../components/modal.js';
import { toastError } from '../components/toast.js';

export function dashboard({ session }) {
  const out = [lead('Karibu! Your day at a glance.'), el(html`<p class="lead">Your roles: ${rolesOf(session).map((r) => ROLES[r].label).join(', ')}</p>`)];
  if (rolesOf(session).includes('unverified_student')) {
    out.push(...cardSection('Finish setting up your account', [
      ['/verify-email', 'Verify your email', 'Open the link sent to your address.', 'mailcheck'],
      ['/app/profile', 'Complete your profile', 'Add your programme and year of study.', 'user'],
      ['/app/verification', 'Student verification', 'Send your registration details for review.', 'badge']]));
    return out;
  }
  if (can(session, 'academic.view')) out.push(...cardSection(null, [
    ['/app/timetable', 'Today', 'Your classes.', 'clock'], ['/app/assignments', 'Assignments', 'What is due.', 'clipboard'],
    ['/app/notifications', 'Notifications', 'Updates for you.', 'bell'], ['/app/assistant', 'COE AI', 'Ask a study question.', 'bot']]));
  const duties = [['class.manage', '/class', 'Class Representative', 'Your class members and notices.', 'users'],
    ['club.manage', '/club', 'Club Leader', 'Your club and its events.', 'club'],
    ['department.manage', '/department', 'Department', 'Your department.', 'building'],
    ['teaching.view', '/teaching', 'Teaching', 'Your courses.', 'grad'],
    ['users.manage', '/admin', 'Administration', 'Platform operations.', 'shield']]
    .filter(([perm]) => can(session, perm)).map(([, ...card]) => card);
  if (duties.length) out.push(...cardSection('Your responsibilities', duties));
  out.push(heading('Activity'), statsView('me'));
  return out;
}

export function profile() {
  const form = createForm({ submitLabel: 'Save profile', success: 'Profile saved.', onSubmit: (v) => api.profile.save(v),
    fields: [{ name: 'full_name', label: 'Full name' }, { name: 'programme', label: 'Programme', required: false },
      { name: 'year_of_study', label: 'Year of study', type: 'select', options: ['1', '2', '3', '4'], required: false },
      { name: 'about', label: 'About me', type: 'textarea', required: false }] });
  api.profile.get().then((p) => form.setValues(p)).catch((e) => { if (e.name !== 'NotConnectedError') toastError(e); });
  return [form];
}

export const verification = () => [
  lead('An admin checks these details before academic and social features unlock.'),
  createForm({ submitLabel: 'Submit for review', success: 'Submitted for review.', reset: true,
    fields: [{ name: 'registration_number', label: 'Registration number' },
      { name: 'document', label: 'Student ID (image or PDF, up to 5 MB)', type: 'file', accept: 'image/*,.pdf', maxMb: 5 }],
    onSubmit: (_v, data) => api.verification.submit(data) })];

export const academicCentre = () => cardSection(null, [
  ['/app/departments', 'Departments', 'Browse departments.', 'building'], ['/app/programmes', 'Programmes', 'Programmes by department.', 'layers'],
  ['/app/courses', 'Courses', 'Your enrolled courses.', 'book'], ['/app/materials', 'Study Materials', 'Notes and past papers.', 'folder'],
  ['/app/assignments', 'Assignments', 'Tasks and deadlines.', 'clipboard'], ['/app/submissions', 'Submissions', 'Work you have sent.', 'upload'],
  ['/app/timetable', 'Timetable', 'Your weekly schedule.', 'clock'], ['/app/calendar', 'Academic Calendar', 'Key semester dates.', 'calendardays']]);

const text = (...v) => v.filter(Boolean).join(' · ');
const generic = (i) => ({ title: i.title || i.name, text: text(i.summary || i.description, i.date || i.due, i.venue) });
/** Declares a list page in a few lines. */
const list = (key, plural, noun, emptyTitle, emptyText, iconName, more = {}) => (ctx) => resourcePage({
  api: api.student[key], plural, noun, card: generic, empty: { title: emptyTitle, text: emptyText, iconName }, ...more }, ctx);

export const departments = list('departments', 'departments', 'department', 'No departments yet', 'An admin adds departments first.', 'building');
export const programmes = list('programmes', 'programmes', 'programme', 'No programmes yet', 'Programmes appear under each department.', 'layers');
export const courses = list('courses', 'courses', 'course', 'No courses yet', 'Your enrolled courses will show here.', 'book', {
  card: (c) => ({ path: `/app/courses/${encodeURIComponent(c.id)}`, title: c.title || c.name, text: c.code }),
  create: 'Enrol in a course', fields: [{ name: 'course_code', label: 'Course code' }] });
export const materials = list('materials', 'study materials', 'material', 'No study materials yet', 'Materials for your courses appear here.', 'folder', { tabs: ['All', 'Notes', 'Past papers'] });
export const assignments = list('assignments', 'assignments', 'assignment', 'Nothing due yet', 'Assignments for your courses appear here.', 'clipboard', { tabs: ['All', 'Due', 'Submitted'] });
export const submissions = list('submissions', 'submissions', 'submission', 'No submissions yet', 'Work you send will be listed here.', 'upload', {
  create: 'Submit work', fields: [{ name: 'assignment_code', label: 'Assignment code' }, { name: 'file', label: 'File (up to 10 MB)', type: 'file', maxMb: 10 }] });
export const timetable = list('timetable', 'classes', 'class', 'No classes for this day', 'Your timetable appears once your programme is set.', 'clock', {
  tabs: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], search: false, card: (c) => ({ title: c.title, text: text(c.time, c.venue) }) });
export const calendar = list('calendar', 'calendar dates', 'date', 'No dates published', 'Semester dates appear here.', 'calendardays');
export const groups = list('groups', 'groups', 'group', 'No groups yet', 'Create one or wait to be invited.', 'users', {
  create: 'Create group', fields: [{ name: 'name', label: 'Group name' }, { name: 'description', label: 'Description', type: 'textarea' }],
  actions: [{ label: 'Join', name: 'join' }] });
export const stories = list('stories', 'stories', 'story', 'No stories yet', 'Stories from your campus appear here.', 'story', {
  search: false, create: 'Add story', fields: [{ name: 'body', label: 'Your story', type: 'textarea' }],
  card: (s) => ({ title: s.author, text: s.body }) });
export const marketplace = list('listings', 'listings', 'listing', 'No listings yet', 'Students trade at their own responsibility.', 'store', {
  tabs: ['All', 'Books', 'Electronics', 'Services'], create: 'List an item',
  fields: [{ name: 'title', label: 'Item' }, { name: 'category', label: 'Category', type: 'select', options: ['Books', 'Electronics', 'Services'] },
    { name: 'price', label: 'Price (TZS)', type: 'number' }, { name: 'description', label: 'Description', type: 'textarea' }],
  card: (i) => ({ title: i.title, text: text(i.price && `TZS ${i.price}`, i.description) }) });
export const bookmarks = list('bookmarks', 'bookmarks', 'bookmark', 'No bookmarks yet', 'Saved items will appear here.', 'bookmark', {
  actions: [{ label: 'Remove', kind: 'delete' }] });
export const appOpportunities = list('opportunities', 'opportunities', 'opportunity', 'No opportunities yet', 'New listings will appear here.', 'briefcase', {
  tabs: ['All', 'Internships', 'Scholarships', 'Competitions'], actions: [{ label: 'Bookmark', name: 'bookmark' }] });
export const studentEvents = list('events', 'events', 'event', 'No events yet', 'Open an event to see its details and register.', 'calendar', {
  tabs: ['Upcoming', 'Registered', 'Past'],
  card: (e) => ({ path: `/app/events/${encodeURIComponent(e.id)}`, title: e.title, text: text(e.date, e.venue) }) });
export const notifications = list('notifications', 'notifications', 'notification', 'You are all caught up', 'New notifications appear here.', 'bell', {
  search: false, extra: ({ run }) => [button('Mark all read', () => run(api.notificationsReadAll, 'All marked as read.'), 'alt')] });

function detail(resource, id, { empty, sections, actions }) {
  return dataView({ load: () => resource.get(id), isEmpty: (d) => !d, empty,
    render: (d) => row(el(html`<div class="panel doc"><h3>${d.title || d.name}</h3>${sections(d).map(([h, p]) => html`<h3>${h}</h3><p>${p || '—'}</p>`)}</div>`), ...actions(d)) }).node;
}
export function courseDetails({ params }) {
  const panel = el('<div></div>');
  const show = (tab) => {
    if (tab === 'Overview') panel.replaceChildren(detail(api.student.courses, params.id, {
      empty: { title: 'Course not available', text: 'Its content will load here.', iconName: 'book' },
      sections: (c) => [['Code', c.code], ['About', c.description], ['Lecturer', c.lecturer]], actions: () => [] }));
    else {
      const key = tab === 'Materials' ? 'materials' : 'assignments';
      panel.replaceChildren(dataView({ load: () => api.student[key].list({ course_id: params.id }),
        empty: { title: `No ${key} yet`, text: 'They appear here once published.' },
        render: (d) => cardGrid(itemsOf(d).map(generic)) }).node);
    }
  };
  show('Overview');
  return [tabs(['Overview', 'Materials', 'Assignments'], show), panel, row(link('/app/courses', 'Back to courses', 'alt'))];
}
export const eventDetails = ({ params }) => [
  detail(api.student.events, params.id, {
    empty: { title: 'Event not available', text: 'Its details will load here.', iconName: 'calendar' },
    sections: (e) => [['When', e.date], ['Where', e.venue], ['About', e.description]],
    actions: () => [button('Register for event', () => api.student.events.action(params.id, 'register').catch(toastError))] }),
  row(link('/app/events', 'Back to events', 'alt'))];

export function feed(ctx) {
  const posts = resourcePage({ api: api.student.posts, plural: 'posts', noun: 'post', search: false,
    empty: { title: 'No posts yet', text: 'Be the first to post.', iconName: 'feed' },
    card: (p) => ({ title: p.author, text: p.body }), actions: [{ label: 'Bookmark', name: 'bookmark' }, { label: 'Report', name: 'report', confirm: 'Report this post to moderators?' }] }, ctx);
  const composer = createForm({ submitLabel: 'Post', success: 'Posted.', reset: true, fields: [{ name: 'body', label: 'Share something', type: 'textarea' }],
    onSubmit: async (v) => { await api.student.posts.create(v); dispatchEvent(new CustomEvent('coe:refresh')); } });
  return [composer, ...posts, row(link('/app/groups', 'Find a group', 'alt'))];
}

export const messages = list('conversations', 'conversations', 'conversation', 'No conversations yet', 'Start a chat with a classmate or group.', 'message', {
  create: 'New message', fields: [{ name: 'recipient', label: 'Classmate email or group name' }, { name: 'body', label: 'Message', type: 'textarea' }],
  card: (c) => ({ path: `/app/messages/${encodeURIComponent(c.id)}`, title: c.title, text: c.last_message }) });

export function conversation({ params }) {
  const thread = dataView({ load: () => api.messages.list(params.id),
    empty: { title: 'No messages yet', text: 'Messages in this conversation appear here.', iconName: 'message' },
    render: (d) => el(html`<div>${itemsOf(d).map((m) => html`<div class="panel"><b>${m.author}</b><p>${m.body}</p></div>`)}</div>`) });
  return [thread.node, createForm({ submitLabel: 'Send', reset: true, fields: [{ name: 'body', label: 'Message', type: 'textarea' }],
    onSubmit: async (v) => { await api.messages.send(params.id, v); thread.reload(); } }), row(link('/app/messages', 'All conversations', 'alt'))];
}

export function assistant() {
  const log = el('<div aria-live="polite"></div>');
  const bubble = (who, body) => log.append(el(html`<div class="panel"><b>${who}</b><p>${body}</p></div>`));
  return [emptyState({ title: 'Ask COE AI', text: 'Get help understanding your coursework.', iconName: 'bot' }), log,
    createForm({ submitLabel: 'Ask', reset: true, fields: [{ name: 'question', label: 'Your question', type: 'textarea' }],
      onSubmit: async (v) => { const res = await api.assistant.ask(v); bubble('You', v.question); bubble('COE AI', res.answer); } })];
}

export function settings({ session }) {
  const logout = () => confirmModal('Log out', session.preview ? 'Leave the layout preview?' : 'Log out of COE25 HUB?', 'Log out', async () => {
    await signOut();
    location.hash = '/login';
  });
  return [
    createForm({ submitLabel: 'Save preferences', success: 'Preferences saved.', onSubmit: (v) => api.profile.save(v),
      fields: [{ name: 'email_notifications', label: 'Email notifications', type: 'select', options: ['All', 'Important only', 'Off'] }] }),
    createForm({ submitLabel: 'Change password', success: 'Password changed.', reset: true,
      fields: [{ name: 'password', label: 'New password', type: 'password', minLength: 8 }, { name: 'confirm', label: 'Confirm password', type: 'password', match: 'password' }],
      onSubmit: ({ password }) => authService.updatePassword({ password }) }),
    row(button('Log out', logout, 'alt', 'logout')),
  ];
}
