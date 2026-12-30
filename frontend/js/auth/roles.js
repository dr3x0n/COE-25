// UI permission map. It decides what to SHOW; FastAPI and Supabase RLS must enforce access.
export const ROLES = {
  guest:              { label: 'Guest' },
  unverified_student: { label: 'Unverified Student', home: '/app/dashboard' },
  verified_student:   { label: 'Verified Student', home: '/app/dashboard' },
  cr:                 { label: 'Class Representative', home: '/class', scope: 'class' },
  club_leader:        { label: 'Club Leader', home: '/club', scope: 'club' },
  department_admin:   { label: 'Department Admin', home: '/department', scope: 'department' },
  lecturer:           { label: 'Lecturer', home: '/teaching', scope: 'course' },
  admin:              { label: 'Admin', home: '/admin' },
  moderator:          { label: 'Moderator', home: '/admin' },
  super_admin:        { label: 'Super Admin', home: '/admin' },
  platform_owner:     { label: 'Platform Owner', home: '/admin' },
};

const ACCOUNT = ['account.self', 'dashboard.view'];
const STAFF = [...ACCOUNT, 'notifications.view'];
const STUDENT = [...STAFF, 'academic.view', 'social.use', 'events.view', 'marketplace.use', 'assistant.use'];

export const ROLE_PERMISSIONS = {
  guest: [],
  unverified_student: [...ACCOUNT, 'verification.submit'],
  verified_student: STUDENT,
  cr: [...STUDENT, 'class.manage'],
  club_leader: [...STUDENT, 'club.manage'],
  department_admin: [...STAFF, 'department.manage', 'programmes.manage', 'courses.manage', 'courses.create', 'resources.manage'],
  lecturer: [...STAFF, 'teaching.view', 'courses.manage', 'resources.manage', 'assignments.manage'],
  admin: STAFF,      // more comes from the backend
  moderator: STAFF,
  super_admin: [...STAFF, 'admin.view', 'users.manage', 'verification.review', 'departments.manage', 'programmes.manage',
    'courses.manage', 'courses.create', 'resources.manage', 'assignments.manage', 'announcements.manage', 'events.manage',
    'clubs.manage', 'moderation.manage', 'reports.view', 'analytics.view', 'audit.view'],
  platform_owner: ['*'],   // includes roles.manage and system.configure
};