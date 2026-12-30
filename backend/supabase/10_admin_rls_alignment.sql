
-- COE25: Align existing RLS policies with granular admin permissions.
-- Keeps scoped department and lecturer permissions intact.

-- Departments
DROP POLICY IF EXISTS d_add ON public.departments;
DROP POLICY IF EXISTS d_edit ON public.departments;
DROP POLICY IF EXISTS d_del ON public.departments;

CREATE POLICY d_add ON public.departments
FOR INSERT TO authenticated
WITH CHECK (
  is_admin() OR has_permission('departments.manage')
);

CREATE POLICY d_edit ON public.departments
FOR UPDATE TO authenticated
USING (
  manages_department(id) OR has_permission('departments.manage')
)
WITH CHECK (
  manages_department(id) OR has_permission('departments.manage')
);

CREATE POLICY d_del ON public.departments
FOR DELETE TO authenticated
USING (
  is_admin() OR has_permission('departments.manage')
);

-- Programmes
DROP POLICY IF EXISTS pg_write ON public.programmes;

CREATE POLICY pg_write ON public.programmes
FOR ALL TO authenticated
USING (
  manages_department(department_id)
  OR has_permission('programmes.manage')
)
WITH CHECK (
  manages_department(department_id)
  OR has_permission('programmes.manage')
);

-- Courses
DROP POLICY IF EXISTS c_add ON public.courses;
DROP POLICY IF EXISTS c_edit ON public.courses;
DROP POLICY IF EXISTS c_del ON public.courses;

CREATE POLICY c_add ON public.courses
FOR INSERT TO authenticated
WITH CHECK (
  manages_programme(programme_id)
  OR has_permission('courses.create')
);

CREATE POLICY c_edit ON public.courses
FOR UPDATE TO authenticated
USING (
  manages_course(id) OR has_permission('courses.manage')
)
WITH CHECK (
  manages_course(id)
  OR has_permission('courses.manage')
  OR has_permission('courses.create')
);

CREATE POLICY c_del ON public.courses
FOR DELETE TO authenticated
USING (
  manages_programme(programme_id)
  OR has_permission('courses.manage')
);

-- Learning resources
DROP POLICY IF EXISTS m_write ON public.materials;

CREATE POLICY m_write ON public.materials
FOR ALL TO authenticated
USING (
  manages_course(course_id) OR has_permission('resources.manage')
)
WITH CHECK (
  manages_course(course_id) OR has_permission('resources.manage')
);

-- Assignments
DROP POLICY IF EXISTS as_write ON public.assignments;

CREATE POLICY as_write ON public.assignments
FOR ALL TO authenticated
USING (
  teaches_or_admins(course_id)
  OR has_permission('assignments.manage')
)
WITH CHECK (
  teaches_or_admins(course_id)
  OR has_permission('assignments.manage')
);

-- Clubs
DROP POLICY IF EXISTS club_write ON public.clubs;

CREATE POLICY club_write ON public.clubs
FOR ALL TO authenticated
USING (
  is_admin() OR has_permission('clubs.manage')
)
WITH CHECK (
  is_admin() OR has_permission('clubs.manage')
);

-- Events
DROP POLICY IF EXISTS ev_write ON public.events;

CREATE POLICY ev_write ON public.events
FOR ALL TO authenticated
USING (
  is_admin()
  OR has_permission('events.manage')
  OR (scope_type = 'class' AND leads_class(scope_id))
  OR (scope_type = 'club' AND leads_club(scope_id))
)
WITH CHECK (
  is_admin()
  OR has_permission('events.manage')
  OR (scope_type = 'class' AND leads_class(scope_id))
  OR (scope_type = 'club' AND leads_club(scope_id))
);

-- Announcements
DROP POLICY IF EXISTS an_write ON public.announcements;

CREATE POLICY an_write ON public.announcements
FOR ALL TO authenticated
USING (
  is_admin()
  OR has_permission('announcements.manage')
  OR leads_class(class_id)
)
WITH CHECK (
  is_admin()
  OR has_permission('announcements.manage')
  OR leads_class(class_id)
);

-- Opportunities
DROP POLICY IF EXISTS o_write ON public.opportunities;

CREATE POLICY o_write ON public.opportunities
FOR ALL TO authenticated
USING (
  is_admin() OR has_permission('opportunities.manage')
)
WITH CHECK (
  is_admin() OR has_permission('opportunities.manage')
);

-- Reports
DROP POLICY IF EXISTS rep ON public.reports;

CREATE POLICY rep ON public.reports
FOR ALL TO authenticated
USING (
  is_admin() OR has_permission('reports.view')
)
WITH CHECK (
  is_admin() OR has_permission('reports.view')
);

-- Platform settings
DROP POLICY IF EXISTS set_edit ON public.settings;

CREATE POLICY set_edit ON public.settings
FOR UPDATE TO authenticated
USING (
  is_owner() OR has_permission('system.configure')
)
WITH CHECK (
  is_owner() OR has_permission('system.configure')
);

-- Audit logs
DROP POLICY IF EXISTS al_read ON public.audit_logs;

CREATE POLICY al_read ON public.audit_logs
FOR SELECT TO authenticated
USING (
  is_admin()
  OR has_permission('audit_logs.view')
  OR has_permission('audit.view')
);

NOTIFY pgrst, 'reload schema';
