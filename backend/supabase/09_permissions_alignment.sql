
-- COE25: Align database permissions with backend route permissions.
-- Safe to run again.

-- 1. Allow all supported COE25 roles to receive permissions.
ALTER TABLE public.role_permissions
  DROP CONSTRAINT IF EXISTS role_permissions_role_check;

ALTER TABLE public.role_permissions
  ADD CONSTRAINT role_permissions_role_check
  CHECK (role IN (
    'cr',
    'club_leader',
    'department_admin',
    'lecturer',
    'super_admin',
    'platform_owner',
    'admin',
    'moderator'
  ));

-- 2. Register the permissions used by backend routes.
INSERT INTO public.permissions (key, description)
VALUES
  ('admin.view', 'View administration dashboard'),
  ('users.manage', 'Manage users'),
  ('users.invite', 'Invite users'),
  ('verification.review', 'Review student verification'),
  ('departments.manage', 'Manage departments'),
  ('programmes.manage', 'Manage programmes'),
  ('courses.manage', 'Manage courses'),
  ('courses.create', 'Create courses'),
  ('resources.manage', 'Manage learning resources'),
  ('assignments.manage', 'Manage assignments'),
  ('announcements.manage', 'Manage announcements'),
  ('events.manage', 'Manage events'),
  ('clubs.manage', 'Manage clubs'),
  ('moderation.manage', 'Moderate community content'),
  ('reports.view', 'View reports'),
  ('analytics.view', 'View analytics'),
  ('audit.view', 'View audit logs'),
  ('roles.manage', 'Manage roles and permissions'),
  ('system.configure', 'Configure platform settings')
ON CONFLICT (key) DO NOTHING;

-- 3. Grant the full administration set to admin and super_admin.
INSERT INTO public.role_permissions (role, permission)
SELECT r.role, p.key
FROM (VALUES ('admin'), ('super_admin')) AS r(role)
CROSS JOIN public.permissions p
WHERE p.key IN (
  'admin.view',
  'users.view', 'users.manage', 'users.invite', 'users.suspend',
  'verification.review',
  'departments.manage', 'programmes.manage',
  'courses.manage', 'courses.create',
  'resources.manage', 'assignments.manage',
  'announcements.manage', 'events.manage', 'clubs.manage',
  'moderation.manage', 'reports.view', 'analytics.view',
  'audit.view', 'audit_logs.view',
  'roles.manage', 'system.configure', 'posts.moderate'
)
ON CONFLICT (role, permission) DO NOTHING;

-- 4. Give moderators moderation permissions only.
INSERT INTO public.role_permissions (role, permission)
VALUES
  ('moderator', 'moderation.manage'),
  ('moderator', 'posts.moderate')
ON CONFLICT (role, permission) DO NOTHING;

-- 5. Give department administrators department-related permissions.
INSERT INTO public.role_permissions (role, permission)
VALUES
  ('department_admin', 'departments.manage'),
  ('department_admin', 'programmes.manage'),
  ('department_admin', 'courses.manage'),
  ('department_admin', 'courses.create'),
  ('department_admin', 'resources.manage')
ON CONFLICT (role, permission) DO NOTHING;

-- 6. Give lecturers teaching-related permissions.
INSERT INTO public.role_permissions (role, permission)
VALUES
  ('lecturer', 'courses.manage'),
  ('lecturer', 'resources.manage'),
  ('lecturer', 'assignments.manage')
ON CONFLICT (role, permission) DO NOTHING;

-- 7. Return application permissions to the authenticated backend.
CREATE OR REPLACE FUNCTION public.my_permissions()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT is_active() THEN '[]'::jsonb
    ELSE (
      SELECT COALESCE(jsonb_agg(DISTINCT granted.permission), '[]'::jsonb)
      FROM (
        SELECT rp.permission
        FROM public.role_assignments ra
        JOIN public.role_permissions rp ON rp.role = ra.role
        WHERE ra.user_id = auth.uid()

        UNION

        SELECT up.permission
        FROM public.user_permissions up
        WHERE up.user_id = auth.uid()
      ) AS granted
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.my_permissions() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_permissions() TO authenticated;

NOTIFY pgrst, 'reload schema';
