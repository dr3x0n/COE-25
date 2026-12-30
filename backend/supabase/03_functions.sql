CREATE OR REPLACE FUNCTION public.me()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'id', a.id,
        'email', a.email,
        'name', p.full_name,
        'email_verified', u.email_confirmed_at IS NOT NULL,
        'student_verified', a.student_verified,
        'suspended', a.suspended,

        'roles',
        CASE
            WHEN u.email_confirmed_at IS NULL OR a.suspended
                THEN '[]'::jsonb
            ELSE COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'role', r.role,
                        'scope',
                        CASE
                            WHEN r.scope_id IS NULL THEN NULL
                            ELSE jsonb_build_object(
                                'type', r.scope_type,
                                'id', r.scope_id,
                                'name',
                                CASE r.scope_type
                                    WHEN 'class' THEN (
                                        SELECT c.name
                                        FROM public.classes c
                                        WHERE c.id = r.scope_id
                                    )
                                    WHEN 'club' THEN (
                                        SELECT c.name
                                        FROM public.clubs c
                                        WHERE c.id = r.scope_id
                                    )
                                    WHEN 'department' THEN (
                                        SELECT d.name
                                        FROM public.departments d
                                        WHERE d.id = r.scope_id
                                    )
                                    WHEN 'course' THEN (
                                        SELECT c.code
                                        FROM public.courses c
                                        WHERE c.id = r.scope_id
                                    )
                                    ELSE NULL
                                END
                            )
                        END
                    )
                    ORDER BY r.role
                )
                FROM public.role_assignments r
                WHERE r.user_id = a.id
                  AND (
                      a.student_verified = TRUE
                      OR r.role NOT IN (
                          'verified_student',
                          'cr',
                          'club_leader'
                      )
                  )
            ), '[]'::jsonb)
        END
    )
    FROM public.accounts a
    JOIN public.profiles p ON p.id = a.id
    JOIN auth.users u ON u.id = a.id
    WHERE a.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.me() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.me() TO authenticated;

NOTIFY pgrst, 'reload schema';