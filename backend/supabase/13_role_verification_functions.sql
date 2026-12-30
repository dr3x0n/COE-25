
-- COE25 HUB
-- Fix 19: Secure role assignment and student verification.

-- ==========================================
-- 1. ROLE ASSIGNMENT
-- ==========================================

CREATE OR REPLACE FUNCTION public.assign_role(
    target_email text,
    new_role text,
    scope text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_id uuid;
    target_verified boolean;
    target_confirmed timestamptz;
    scope_uuid uuid;
    required_scope_type text;
    owner_authorized boolean;
BEGIN
    -- Require role-management permission.
    IF NOT public.has_permission('roles.manage') THEN
        RAISE EXCEPTION 'Permission denied: roles.manage required'
            USING ERRCODE = '42501';
    END IF;

    -- Only the Platform Owner can assign privileged global roles.
    owner_authorized := public.is_owner();

    IF new_role NOT IN (
        'cr',
        'club_leader',
        'department_admin',
        'lecturer',
        'admin',
        'moderator',
        'super_admin'
    ) THEN
        RAISE EXCEPTION 'Invalid or restricted role';
    END IF;

    IF new_role IN ('admin', 'moderator', 'super_admin')
       AND NOT owner_authorized THEN
        RAISE EXCEPTION 'Only the Platform Owner can assign this role'
            USING ERRCODE = '42501';
    END IF;

    -- Resolve target account.
    SELECT a.id, a.student_verified, u.email_confirmed_at
    INTO target_id, target_verified, target_confirmed
    FROM public.accounts a
    JOIN auth.users u ON u.id = a.id
    WHERE lower(a.email) = lower(trim(target_email))
      AND NOT a.suspended;

    IF target_id IS NULL THEN
        RAISE EXCEPTION 'Active account not found';
    END IF;

    IF target_confirmed IS NULL THEN
        RAISE EXCEPTION 'Target email is not verified';
    END IF;

    IF target_id = auth.uid() THEN
        RAISE EXCEPTION 'You cannot assign a role to yourself';
    END IF;

    -- Resolve required scope type.
    required_scope_type := CASE new_role
        WHEN 'cr' THEN 'class'
        WHEN 'club_leader' THEN 'club'
        WHEN 'department_admin' THEN 'department'
        WHEN 'lecturer' THEN 'course'
        ELSE NULL
    END;

    IF required_scope_type IS NULL THEN
        IF scope IS NOT NULL AND trim(scope) <> '' THEN
            RAISE EXCEPTION 'This role must not have a scope';
        END IF;

        scope_uuid := NULL;
    ELSE
        IF scope IS NULL OR trim(scope) = '' THEN
            RAISE EXCEPTION 'A scope is required for role %', new_role;
        END IF;

        BEGIN
            scope_uuid := trim(scope)::uuid;
        EXCEPTION WHEN invalid_text_representation THEN
            RAISE EXCEPTION 'Invalid scope ID';
        END;

        -- Verify that the selected scope exists.
        IF required_scope_type = 'class'
           AND NOT EXISTS (
               SELECT 1 FROM public.classes
               WHERE id = scope_uuid
           ) THEN
            RAISE EXCEPTION 'Class not found';

        ELSIF required_scope_type = 'club'
           AND NOT EXISTS (
               SELECT 1 FROM public.clubs
               WHERE id = scope_uuid
           ) THEN
            RAISE EXCEPTION 'Club not found';

        ELSIF required_scope_type = 'department'
           AND NOT EXISTS (
               SELECT 1 FROM public.departments
               WHERE id = scope_uuid
           ) THEN
            RAISE EXCEPTION 'Department not found';

        ELSIF required_scope_type = 'course'
           AND NOT EXISTS (
               SELECT 1 FROM public.courses
               WHERE id = scope_uuid
           ) THEN
            RAISE EXCEPTION 'Course not found';
        END IF;
    END IF;

    -- Leadership roles require verified students.
    IF new_role IN ('cr', 'club_leader')
       AND NOT target_verified THEN
        RAISE EXCEPTION 'Student must be verified before receiving this role';
    END IF;

    INSERT INTO public.role_assignments (
        user_id,
        role,
        scope_type,
        scope_id
    )
    VALUES (
        target_id,
        new_role,
        required_scope_type,
        scope_uuid
    )
    ON CONFLICT (user_id, role, scope_id) DO NOTHING;

    PERFORM public.log_action(
        'Assigned role ' || new_role ||
        ' to ' || lower(trim(target_email))
    );
END;
$$;


-- ==========================================
-- 2. STUDENT VERIFICATION REVIEW
-- ==========================================

CREATE OR REPLACE FUNCTION public.review_verification(
    v uuid,
    approve boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    verification_row public.verifications%ROWTYPE;
BEGIN
    -- Require verification-review permission.
    IF NOT public.has_permission('verification.review') THEN
        RAISE EXCEPTION 'Permission denied: verification.review required'
            USING ERRCODE = '42501';
    END IF;

    -- Prevent self-approval or self-rejection.
    SELECT *
    INTO verification_row
    FROM public.verifications
    WHERE id = v
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Verification request not found';
    END IF;

    IF verification_row.user_id = auth.uid() THEN
        RAISE EXCEPTION 'You cannot review your own verification';
    END IF;

    IF verification_row.status <> 'pending' THEN
        RAISE EXCEPTION 'This verification request has already been reviewed';
    END IF;

    -- Update verification request.
    UPDATE public.verifications
    SET status = CASE
        WHEN approve THEN 'approved'
        ELSE 'rejected'
    END
    WHERE id = v;

    -- Update student verification only after approval.
    IF approve THEN
        UPDATE public.accounts
        SET
            student_verified = TRUE,
            registration_number = verification_row.registration_number
        WHERE id = verification_row.user_id;
    ELSE
        UPDATE public.accounts
        SET student_verified = FALSE
        WHERE id = verification_row.user_id;
    END IF;

    PERFORM public.log_action(
        CASE
            WHEN approve THEN 'Approved student verification '
            ELSE 'Rejected student verification '
        END || v::text
    );
END;
$$;


-- ==========================================
-- 3. FUNCTION ACCESS
-- ==========================================

REVOKE ALL ON FUNCTION public.assign_role(text, text, text)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.review_verification(uuid, boolean)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.assign_role(text, text, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.review_verification(uuid, boolean)
TO authenticated;

NOTIFY pgrst, 'reload schema';
