-- Private file buckets (Supabase only).
insert into storage.buckets (id, name, public, file_size_limit) values
  ('verification', 'verification', false, 5242880), ('submissions', 'submissions', false, 10485760), ('resources', 'resources', false, 10485760)
  on conflict (id) do nothing;
create policy own_upload on storage.objects for insert to authenticated with check (
  bucket_id in ('verification','submissions') and (storage.foldername(name))[1] = auth.uid()::text and public.is_active());
create policy resource_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.role_assignments r where r.user_id = auth.uid() and r.role in ('lecturer','department_admin','super_admin','platform_owner')));
create policy read_own on storage.objects for select to authenticated using (
  (storage.foldername(name))[1] = auth.uid()::text or public.is_admin()
  or (bucket_id = 'resources' and public.is_student())
  or (bucket_id = 'submissions' and exists (select 1 from public.submissions s where s.file_path = name)));
