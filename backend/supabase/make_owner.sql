
-- Assign PLATFORM_OWNER role to the COE25 HUB owner.
INSERT INTO public.role_assignments (user_id, role)
SELECT id, 'platform_owner'
FROM public.accounts
WHERE email = lower('drexonkelvix@gmail.com')
ON CONFLICT DO NOTHING;
