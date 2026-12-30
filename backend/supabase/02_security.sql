-- Authorisation lives here. It applies even if someone skips the API and calls Supabase directly.

-- ---------- helpers ----------
create function is_active() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts a join auth.users u on u.id = a.id
                 where a.id = auth.uid() and not a.suspended and u.email_confirmed_at is not null) $$;
create function is_student() returns boolean language sql stable security definer set search_path = public as $$
  select is_active() and exists (select 1 from accounts where id = auth.uid() and student_verified) $$;
create function has_role(r text, s uuid default null) returns boolean language sql stable security definer set search_path = public as $$
  select is_active() and exists (select 1 from role_assignments where user_id = auth.uid() and role = r
    and (s is null or scope_id = s) and (role not in ('cr','club_leader') or is_student())) $$;
create function is_owner() returns boolean language sql stable as $$ select has_role('platform_owner') $$;
create function is_admin() returns boolean language sql stable as $$ select has_role('super_admin') or has_role('platform_owner') $$;
create function manages_department(d uuid) returns boolean language sql stable as $$ select is_admin() or (d is not null and has_role('department_admin', d)) $$;
create function manages_programme(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select manages_department((select department_id from programmes where id = p)) $$;
create function manages_course(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_admin() or (c is not null and (has_role('lecturer', c)
    or manages_programme((select programme_id from courses where id = c)))) $$;
create function teaches_or_admins(c uuid) returns boolean language sql stable as $$ select is_admin() or has_role('lecturer', c) $$;
create function leads_class(c uuid) returns boolean language sql stable as $$ select c is not null and has_role('cr', c) $$;
create function leads_club(c uuid) returns boolean language sql stable as $$ select c is not null and has_role('club_leader', c) $$;
create function in_class(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members where class_id = c and user_id = auth.uid()) $$;
create function in_conversation(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = c and user_id = auth.uid()) $$;
create function submission_course(a uuid) returns uuid language sql stable security definer set search_path = public as $$
  select course_id from assignments where id = a $$;
-- Leaders may see private details only of people in what they lead.
create function leads_user(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members m where m.user_id = u and leads_class(m.class_id))
      or exists (select 1 from enrolments e join courses c on c.id = e.course_id join programmes p on p.id = c.programme_id
                 where e.user_id = u and has_role('department_admin', p.department_id)) $$;

-- ---------- new accounts ----------
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120));
  insert into accounts (id, email, registration_number) values (new.id, lower(new.email),
    left(coalesce(new.raw_user_meta_data->>'registration_number', ''), 40));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ---------- row level security ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

grant select on departments, programmes, courses, classes, events, opportunities, settings to anon;
grant select (id, name, summary, approved) on clubs to anon;
grant insert (name, email, message) on contact_messages to anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke select on contact_messages from authenticated;
grant insert, update, delete on departments, programmes, courses, classes, clubs, club_members, class_members, materials,
  assignments, timetable, calendar_dates, events, announcements, opportunities, reports to authenticated;
grant insert, delete on enrolments, event_registrations, group_members, bookmarks to authenticated;
grant insert, delete on posts, stories, listings, groups to authenticated;
grant insert on verifications, submissions, post_reports, messages to authenticated;
grant update (removed) on posts to authenticated;
grant update (status) on post_reports to authenticated;
grant update (read) on notifications to authenticated;
grant update (platform_name, support_email) on settings to authenticated;
grant update (full_name, programme, year_of_study, about) on profiles to authenticated;
grant update (email_notifications) on accounts to authenticated;

create policy p_read on profiles for select to authenticated using (id = auth.uid() or is_student() or is_admin() or leads_user(id)
  or exists (select 1 from role_assignments r where r.user_id = auth.uid()));
create policy p_own on profiles for update to authenticated using (id = auth.uid());
create policy a_read on accounts for select to authenticated using (id = auth.uid() or is_admin() or leads_user(id));
create policy a_own on accounts for update to authenticated using (id = auth.uid());
create policy r_read on role_assignments for select to authenticated using (user_id = auth.uid() or is_admin());

create policy v_read on verifications for select to authenticated using (user_id = auth.uid() or is_admin());
create policy v_add on verifications for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and is_active()
  and (document_path = '' or split_part(document_path, '/', 1) = auth.uid()::text));

create policy d_read on departments for select using (true);
create policy d_add on departments for insert to authenticated with check (is_admin());
create policy d_edit on departments for update to authenticated using (manages_department(id));
create policy d_del on departments for delete to authenticated using (is_admin());
create policy pg_read on programmes for select using (true);
create policy pg_write on programmes for all to authenticated using (manages_department(department_id)) with check (manages_department(department_id));
create policy c_read on courses for select using (true);
create policy c_add on courses for insert to authenticated with check (manages_programme(programme_id));
create policy c_edit on courses for update to authenticated using (manages_course(id)) with check (manages_course(id) or manages_programme(programme_id));
create policy c_del on courses for delete to authenticated using (manages_programme(programme_id));
create policy cl_read on classes for select using (true);
create policy cl_write on classes for all to authenticated using (is_admin()) with check (is_admin());

create policy e_read on enrolments for select to authenticated using (user_id = auth.uid() or manages_course(course_id));
create policy e_add on enrolments for insert to authenticated with check (user_id = auth.uid() and is_student());
create policy e_del on enrolments for delete to authenticated using (user_id = auth.uid() or is_admin());
create policy cm_read on class_members for select to authenticated using (user_id = auth.uid() or leads_class(class_id) or is_admin());
create policy cm_write on class_members for all to authenticated using (is_admin()) with check (is_admin());

create policy club_read on clubs for select using (approved or is_admin() or leads_club(id));
create policy club_write on clubs for all to authenticated using (is_admin()) with check (is_admin());
create policy clm_read on club_members for select to authenticated using (user_id = auth.uid() or leads_club(club_id) or is_admin());
create policy clm_write on club_members for all to authenticated using (leads_club(club_id) or is_admin()) with check (leads_club(club_id) or is_admin());

create policy m_read on materials for select to authenticated using (is_student() or manages_course(course_id));
create policy m_write on materials for all to authenticated using (manages_course(course_id)) with check (manages_course(course_id));
create policy as_read on assignments for select to authenticated using (is_student() or manages_course(course_id));
create policy as_write on assignments for all to authenticated using (teaches_or_admins(course_id)) with check (teaches_or_admins(course_id));
create policy s_read on submissions for select to authenticated using (user_id = auth.uid() or teaches_or_admins(submission_course(assignment_id)));
create policy s_add on submissions for insert to authenticated with check (user_id = auth.uid() and is_student()
  and split_part(file_path, '/', 1) = auth.uid()::text
  and exists (select 1 from enrolments e where e.user_id = auth.uid() and e.course_id = submission_course(assignment_id)));
create policy tt_read on timetable for select to authenticated using (is_student() or manages_course(course_id));
create policy tt_write on timetable for all to authenticated using (manages_course(course_id)) with check (manages_course(course_id));
create policy cal_read on calendar_dates for select to authenticated using (is_active());
create policy cal_write on calendar_dates for all to authenticated using (is_admin()) with check (is_admin());

-- Published platform events are public. Class events are for the class, club events for students.
create policy ev_read on events for select using (
  (scope_type is null and (status = 'published' or is_admin()))
  or (scope_type = 'class' and (in_class(scope_id) or leads_class(scope_id) or is_admin()))
  or (scope_type = 'club' and (is_student() or is_admin())));
create policy ev_write on events for all to authenticated
  using (is_admin() or (scope_type = 'class' and leads_class(scope_id)) or (scope_type = 'club' and leads_club(scope_id)))
  with check (is_admin() or (scope_type = 'class' and leads_class(scope_id)) or (scope_type = 'club' and leads_club(scope_id)));
create policy er_read on event_registrations for select to authenticated using (user_id = auth.uid() or is_admin());
create policy er_add on event_registrations for insert to authenticated with check (user_id = auth.uid() and is_student()
  and exists (select 1 from events ev where ev.id = event_id and ev.status = 'published'));
create policy er_del on event_registrations for delete to authenticated using (user_id = auth.uid());

create policy an_read on announcements for select to authenticated using (is_admin() or (audience = 'Class' and (in_class(class_id) or leads_class(class_id)))
  or (audience = 'Everyone' and is_active()) or (audience = 'Students' and is_student())
  or (audience = 'Staff' and exists (select 1 from role_assignments r where r.user_id = auth.uid() and r.role not in ('cr','club_leader'))));
create policy an_write on announcements for all to authenticated using (is_admin() or leads_class(class_id)) with check (is_admin() or leads_class(class_id));

create policy o_read on opportunities for select using (true);
create policy o_write on opportunities for all to authenticated using (is_admin()) with check (is_admin());

create policy po_read on posts for select to authenticated using ((is_student() and not removed) or is_admin());
create policy po_add on posts for insert to authenticated with check (author_id = auth.uid() and is_student() and not removed);
create policy po_mod on posts for update to authenticated using (is_admin());
create policy po_del on posts for delete to authenticated using (author_id = auth.uid());
create policy st_read on stories for select to authenticated using (is_student() and created_at > now() - interval '24 hours');
create policy st_add on stories for insert to authenticated with check (author_id = auth.uid() and is_student());
create policy st_del on stories for delete to authenticated using (author_id = auth.uid() or is_admin());
create policy pr_read on post_reports for select to authenticated using (reporter_id = auth.uid() or is_admin());
create policy pr_add on post_reports for insert to authenticated with check (reporter_id = auth.uid() and is_student() and status = 'open');
create policy pr_mod on post_reports for update to authenticated using (is_admin());

create policy g_read on groups for select to authenticated using (is_student());
create policy g_add on groups for insert to authenticated with check (created_by = auth.uid() and is_student());
create policy g_del on groups for delete to authenticated using (created_by = auth.uid() or is_admin());
create policy gm_read on group_members for select to authenticated using (user_id = auth.uid());
create policy gm_add on group_members for insert to authenticated with check (user_id = auth.uid() and is_student());
create policy gm_del on group_members for delete to authenticated using (user_id = auth.uid());

create policy co_read on conversations for select to authenticated using (in_conversation(id) and is_student());
create policy com_read on conversation_members for select to authenticated using (in_conversation(conversation_id) and is_student());
create policy ms_read on messages for select to authenticated using (in_conversation(conversation_id) and is_student());
create policy ms_add on messages for insert to authenticated with check (author_id = auth.uid() and in_conversation(conversation_id) and is_student());

create policy l_read on listings for select to authenticated using (is_student() or is_admin());
create policy l_add on listings for insert to authenticated with check (seller_id = auth.uid() and is_student());
create policy l_del on listings for delete to authenticated using (seller_id = auth.uid() or is_admin());
create policy b_own on bookmarks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and is_student());
create policy n_read on notifications for select to authenticated using (user_id = auth.uid());
create policy n_edit on notifications for update to authenticated using (user_id = auth.uid());

create policy cont_add on contact_messages for insert with check (true);
create policy rep on reports for all to authenticated using (is_admin()) with check (is_admin());
create policy set_read on settings for select using (true);
create policy set_edit on settings for update to authenticated using (is_owner());
create policy al_read on audit_logs for select to authenticated using (is_admin());
