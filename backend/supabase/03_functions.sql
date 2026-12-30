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
        'roles', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'role', r.role,
                    'scope', CASE
                        WHEN r.scope_id IS NULL THEN NULL
                        ELSE jsonb_build_object(
                            'type', r.scope_type,
                            'id', r.scope_id,
                            'name', CASE r.scope_type
                                WHEN 'class' THEN (SELECT name FROM public.classes WHERE id = r.scope_id)
                                WHEN 'club' THEN (SELECT name FROM public.clubs WHERE id = r.scope_id)
                                WHEN 'department' THEN (SELECT name FROM public.departments WHERE id = r.scope_id)
                                WHEN 'course' THEN (SELECT code FROM public.courses WHERE id = r.scope_id)
                                ELSE NULL
                            END
                        )
                    END
                )
            )
            FROM public.role_assignments r
            WHERE r.user_id = a.id
        ), '[]'::jsonb)
    )
    FROM public.accounts a
    JOIN public.profiles p ON p.id = a.id
    JOIN auth.users u ON u.id = a.id
    WHERE a.id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.me() TO authenticated;

NOTIFY pgrst, 'reload schema';