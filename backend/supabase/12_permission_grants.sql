
-- COE25: Return permission grants with their role and scope.
-- Keep my_permissions() unchanged for existing frontend compatibility.

CREATE OR REPLACE FUNCTION public.my_permission_grants()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT public.is_active() THEN '[]'::jsonb
    ELSE (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'permission', grants.permission,
            'role', grants.role,
            'scope_id', grants.scope_id,
            'scope_type', grants.scope_type
          )
        ),
        '[]'::jsonb
      )
      FROM (
        SELECT DISTINCT
          rp.permission,
          ra.role,
          ra.scope_id,
          ra.scope_type
        FROM public.role_assignments ra
        JOIN public.role_permissions rp
          ON rp.role = ra.role
        WHERE ra.user_id = auth.uid()

        UNION

        SELECT
          up.permission,
          NULL::text AS role,
          NULL::uuid AS scope_id,
          NULL::text AS scope_type
        FROM public.user_permissions up
        WHERE up.user_id = auth.uid()
      ) AS grants
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.my_permission_grants()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.my_permission_grants()
TO authenticated;

NOTIFY pgrst, 'reload schema';
