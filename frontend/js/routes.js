import * as pub from '../pages/public.js';
import * as auth from '../pages/auth.js';
import * as st from '../pages/student.js';
import * as ld from '../pages/leadership.js';
import * as ad from '../pages/admin.js';
import { rolesOf } from './auth/permissions.js';

const r = (section, path, title, icon, page, perm, more = {}) => ({ section, path, title, icon, page, perm, ...more });
const P = (...a) => r('Public', ...a);
const A = (path, title, icon, page, more = {}) => r('Authentication', path, title, icon, page, null, more);
const S = (...a) => r('Student', ...a);
const L = (...a) => r('Leadership', ...a);
const M = (...a) => r('Administration', ...a);
const hidden = { nav: false };
const guest = { guestOnly: true };

export const routes = [
  P('/', 'Home', 'home', pub.home, null, { heading: 'Your digital campus, in one hub' }),
  P('/about', 'About', 'info', pub.about), P('/academics', 'Academics', 'book', pub.academics),
  P('/campus', 'Campus', 'school', pub.campus), P('/community', 'Community', 'users', pub.community),
  P('/events', 'Events', 'calendar', pub.events), P('/clubs', 'Clubs', 'club', pub.clubs),
  P('/opportunities', 'Opportunities', 'briefcase', pub.opportunities), P('/contact', 'Contact', 'mail', pub.contact),
  P('/terms', 'Terms & Conditions', 'file', pub.terms, null, hidden), P('/privacy', 'Privacy Policy', 'shield', pub.privacy, null, hidden),

  A('/login', 'Login', 'login', auth.login, guest), A('/register', 'Register', 'userplus', auth.register, guest),
  A('/forgot-password', 'Forgot Password', 'key', auth.forgot, guest), A('/reset-password', 'Reset Password', 'key', auth.reset),
  A('/verify-email', 'Email Verification', 'mailcheck', auth.verifyEmail), A('/auth/callback', 'Google OAuth', 'globe', auth.oauthCallback),

  S('/app/dashboard', 'Dashboard', 'dashboard', st.dashboard, 'dashboard.view'),
  S('/app/verification', 'Student Verification', 'badge', st.verification, 'verification.submit',
    { when: (s) => rolesOf(s).includes('unverified_student') }),
  S('/app/profile', 'Profile', 'user', st.profile, 'account.self'),
  S('/app/academic-centre', 'Academic Centre', 'grad', st.academicCentre, 'academic.view'),
  S('/app/departments', 'Departments', 'building', st.departments, 'academic.view'),
  S('/app/programmes', 'Programmes', 'layers', st.programmes, 'academic.view'),
  S('/app/courses', 'Courses', 'book', st.courses, 'academic.view'),
  S('/app/courses/:id', 'Course Details', 'book', st.courseDetails, 'academic.view', hidden),
  S('/app/materials', 'Materials', 'folder', st.materials, 'academic.view'),
  S('/app/assignments', 'Assignments', 'clipboard', st.assignments, 'academic.view'),
  S('/app/submissions', 'Submissions', 'upload', st.submissions, 'academic.view'),
  S('/app/timetable', 'Timetable', 'clock', st.timetable, 'academic.view'),
  S('/app/calendar', 'Academic Calendar', 'calendardays', st.calendar, 'academic.view'),
  S('/app/feed', 'Community Feed', 'feed', st.feed, 'social.use'),
  S('/app/stories', 'Stories', 'story', st.stories, 'social.use'),
  S('/app/groups', 'Groups', 'users', st.groups, 'social.use'),
  S('/app/messages', 'Messages', 'message', st.messages, 'social.use'),
  S('/app/messages/:id', 'Conversation', 'message', st.conversation, 'social.use', hidden),
  S('/app/notifications', 'Notifications', 'bell', st.notifications, 'notifications.view'),
  S('/app/events', 'Events', 'calendar', st.studentEvents, 'events.view'),
  S('/app/events/:id', 'Event Details', 'calendar', st.eventDetails, 'events.view', hidden),
  S('/app/opportunities', 'Opportunities', 'briefcase', st.appOpportunities, 'social.use'),
  S('/app/marketplace', 'Marketplace', 'store', st.marketplace, 'marketplace.use'),
  S('/app/assistant', 'AI Assistant', 'bot', st.assistant, 'assistant.use'),
  S('/app/bookmarks', 'Bookmarks', 'bookmark', st.bookmarks, 'social.use'),
  S('/app/settings', 'Settings', 'settings', st.settings, 'account.self'),

  L('/class', 'CR Dashboard', 'dashboard', ld.classDashboard, 'class.manage'),
  L('/class/members', 'Class Members', 'users', ld.classMembers, 'class.manage'),
  L('/class/announcements', 'Class Announcements', 'megaphone', ld.classAnnouncements, 'class.manage'),
  L('/class/events', 'Class Events', 'calendar', ld.classEvents, 'class.manage'),
  L('/department', 'Department Dashboard', 'building', ld.departmentDashboard, 'department.manage'),
  L('/department/members', 'Department Members', 'users', ld.departmentMembers, 'department.manage'),
  L('/club', 'Club Dashboard', 'dashboard', ld.clubDashboard, 'club.manage'),
  L('/club/members', 'Club Members', 'users', ld.clubMembers, 'club.manage'),
  L('/club/events', 'Club Events', 'calendar', ld.clubEvents, 'club.manage'),
  L('/teaching', 'Lecturer Dashboard', 'grad', ld.teachingDashboard, 'teaching.view'),

  M('/admin', 'Admin Dashboard', 'dashboard', ad.dashboard, 'admin.view'),
  M('/admin/users', 'Users', 'users', ad.users, 'users.manage'),
  M('/admin/verifications', 'Student Verification', 'badge', ad.verifications, 'verification.review'),
  M('/admin/departments', 'Departments', 'building', ad.departments, 'departments.manage'),
  M('/admin/programmes', 'Programmes', 'layers', ad.programmes, 'programmes.manage'),
  M('/admin/courses', 'Courses', 'book', ad.courses, 'courses.manage'),
  M('/admin/resources', 'Resources', 'folder', ad.resources, 'resources.manage'),
  M('/admin/assignments', 'Assignments', 'clipboard', ad.assignments, 'assignments.manage'),
  M('/admin/announcements', 'Announcements', 'megaphone', ad.announcements, 'announcements.manage'),
  M('/admin/events', 'Events', 'calendar', ad.events, 'events.manage'),
  M('/admin/clubs', 'Clubs', 'club', ad.clubs, 'clubs.manage'),
  M('/admin/moderation', 'Moderation', 'flag', ad.moderation, 'moderation.manage'),
  M('/admin/reports', 'Reports', 'report', ad.reports, 'reports.view'),
  M('/admin/roles', 'Roles & Permissions', 'lock', ad.roles, 'roles.manage'),
  M('/admin/permissions', 'Permissions', 'key', ad.permissions, 'roles.manage'),
  M('/admin/analytics', 'Analytics', 'chart', ad.analytics, 'analytics.view'),
  M('/admin/audit-logs', 'Audit Logs', 'history', ad.auditLogs, 'audit.view'),
  M('/admin/settings', 'Settings', 'settings', ad.systemSettings, 'system.configure'),
];