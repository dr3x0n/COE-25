
-- COE25: Scope-aware database permissions.
-- Existing one-argument checks now require a global role assignment.
-- Two-argument checks allow global assignments or matching scopes.

CREATE OR REPLACE FUNCTION public.has_permission(p text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_active() AND (
    is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.role_assignments a
      JOIN public.role_permissions r ON r.role = a.role
      WHERE a.user_id = auth.uid()
        AND r.permission = p
        AND a.scope_id IS NULL
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_permissions u
      WHERE u.user_id = auth.uid()
        AND u.permission = p
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p text, s uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_active() AND (
    is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.role_assignments a
      JOIN public.role_permissions r ON r.role = a.role
      WHERE a.user_id = auth.uid()
        AND r.permission = p
        AND (a.scope_id IS NULL OR a.scope_id = s)
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_permissions u
      WHERE u.user_id = auth.uid()
        AND u.permission = p
    )
  );
$$;

REVOKE ALL ON FUNCTION public.has_permission(text) FROM public, anon;
REVOKE ALL ON FUNCTION public.has_permission(text, uuid) FROM public, anon;

GRANT EXECUTE ON FUNCTION public.has_permission(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_permission(text, uuid) TO authenticated;

-- Departments
DROP POLICY IF EXISTS d_add ON public.departments;
DROP POLICY IF EXISTS d_edit ON public.departments;
DROP POLICY IF EXISTS d_del ON public.departments;

CREATE POLICY d_add ON public.departments
FOR INSERT TO authenticated
WITH CHECK (is_admin());

CREATE POLICY d_edit ON public.departments
FOR UPDATE TO authenticated
USING (
  manages_department(id)
  OR has_permission('departments.manage', id)
)
WITH CHECK (
  manages_department(id)
  OR has_permission('departments.manage', id)
);

CREATE POLICY d_del ON public.departments
FOR DELETE TO authenticated
USING (
  is_admin()
  OR has_permission('departments.manage', id)
);

-- Programmes: permission must match the programme's department.
DROP POLICY IF EXISTS pg_write ON public.programmes;

CREATE POLICY pg_write ON public.programmes
FOR ALL TO authenticated
USING (
  manages_department(department_id)
  OR has_permission('programmes.manage', department_id)
)
WITH CHECK (
  manages_department(department_id)
  OR has_permission('programmes.manage', department_id)
);

-- Courses: resolve the department through the programme.
DROP POLICY IF EXISTS c_add ON public.courses;
DROP POLICY IF EXISTS c_edit ON public.courses;
DROP POLICY IF EXISTS c_del ON public.courses;

CREATE POLICY c_add ON public.courses
FOR INSERT TO authenticated
WITH CHECK (
  manages_programme(programme_id)
  OR has_permission(
    'courses.create',
    (SELECT p.department_id
     FROM public.programmes p
     WHERE p.id = programme_id)
  )
);

CREATE POLICY c_edit ON public.courses
FOR UPDATE TO authenticated
USING (
  manages_course(id)
  OR has_permission(
    'courses.manage',
    (SELECT p.department_id
     FROM public.programmes p
     WHERE p.id = programme_id)
  )
)
WITH CHECK (
  manages_course(id)
  OR has_permission(
    'courses.manage',
    (SELECT p.department_id
     FROM public.programmes p
     WHERE p.id = programme_id)
  )
);

CREATE POLICY c_del ON public.courses
FOR DELETE TO authenticated
USING (
  manages_programme(programme_id)
  OR has_permission(
    'courses.manage',
    (SELECT p.department_id
     FROM public.programmes p
     WHERE p.id = programme_id)
  )
);

-- Materials
DROP POLICY IF EXISTS m_write ON public.materials;

CREATE POLICY m_write ON public.materials
FOR ALL TO authenticated
USING (
  manages_course(course_id)
  OR has_permission(
    'resources.manage',
    (SELECT p.department_id
     FROM public.courses c
     JOIN public.programmes p ON p.id = c.programme_id
     WHERE c.id = course_id)
  )
)
WITH CHECK (
  manages_course(course_id)
  OR has_permission(
    'resources.manage',
    (SELECT p.department_id
     FROM public.courses c
     JOIN public.programmes p ON p.id = c.programme_id
     WHERE c.id = course_id)
  )
);

-- Assignments
DROP POLICY IF EXISTS as_write ON public.assignments;

CREATE POLICY as_write ON public.assignments
FOR ALL TO authenticated
USING (
  teaches_or_admins(course_id)
  OR has_permission(
    'assignments.manage',
    (SELECT p.department_id
     FROM public.courses c
     JOIN public.programmes p ON p.id = c.programme_id
     WHERE c.id = course_id)
  )
)
WITH CHECK (
  teaches_or_admins(course_id)
  OR has_permission(
    'assignments.manage',
    (SELECT p.department_id
     FROM public.courses c
     JOIN public.programmes p ON p.id = c.programme_id
     WHERE c.id = course_id)
  )
);

NOTIFY pgrst, 'reload schema';
