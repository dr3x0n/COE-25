
CREATE OR REPLACE VIEW public.v_materials
WITH (security_invoker = true) AS
SELECT
    m.id,
    m.course_id,
    c.code AS course_code,
    c.name AS course,
    m.title,
    m.kind,
    m.file_path,
    m.uploaded_by,
    m.created_at,
    public.manages_course(m.course_id) AS manageable,
    EXISTS (
        SELECT 1
        FROM public.enrolments e
        WHERE e.course_id = m.course_id
          AND e.user_id = auth.uid()
    ) AS enrolled
FROM public.materials m
JOIN public.courses c ON c.id = m.course_id
WHERE
    EXISTS (
        SELECT 1
        FROM public.enrolments e
        WHERE e.course_id = m.course_id
          AND e.user_id = auth.uid()
    )
    OR public.manages_course(m.course_id);


CREATE OR REPLACE VIEW public.v_assignments
WITH (security_invoker = true) AS
SELECT
    a.id,
    a.code,
    a.course_id,
    c.code AS course_code,
    c.name AS course,
    a.title,
    a.due,
    a.instructions,
    EXISTS (
        SELECT 1
        FROM public.enrolments e
        WHERE e.course_id = a.course_id
          AND e.user_id = auth.uid()
    ) AS enrolled,
    EXISTS (
        SELECT 1
        FROM public.submissions s
        WHERE s.assignment_id = a.id
          AND s.user_id = auth.uid()
    ) AS submitted,
    public.manages_course(a.course_id) AS manageable
FROM public.assignments a
JOIN public.courses c ON c.id = a.course_id
WHERE
    EXISTS (
        SELECT 1
        FROM public.enrolments e
        WHERE e.course_id = a.course_id
          AND e.user_id = auth.uid()
    )
    OR public.manages_course(a.course_id);

NOTIFY pgrst, 'reload schema';
