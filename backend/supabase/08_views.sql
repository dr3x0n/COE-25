-- COE25 HUB: read models required by the existing API.
-- Run after 01_schema.sql, 02_security.sql, 03_functions.sql and 07_permissions.sql.
-- All views use security_invoker so the caller's table grants and RLS policies remain in force.

create or replace view public.v_departments
with (security_invoker = true) as
select d.id, d.name, d.head, d.description
from public.departments d;

create or replace view public.v_programmes
with (security_invoker = true) as
select p.id, p.name, p.level, p.department_id, d.name as department,
       public.manages_department(p.department_id) as manageable
from public.programmes p
join public.departments d on d.id = p.department_id;

create or replace view public.v_courses
with (security_invoker = true) as
select c.id, c.code, c.name, c.description, c.programme_id,
       p.name as programme, p.department_id, d.name as department,
       exists (select 1 from public.enrolments e where e.course_id = c.id and e.user_id = auth.uid()) as enrolled,
       public.manages_course(c.id) as manageable
from public.courses c
join public.programmes p on p.id = c.programme_id
join public.departments d on d.id = p.department_id;

create or replace view public.v_materials
with (security_invoker = true) as
select m.id, m.course_id, c.code as course_code, c.name as course,
       m.title, m.kind, m.file_path, m.uploaded_by, m.created_at,
       public.manages_course(m.course_id) as manageable
from public.materials m
join public.courses c on c.id = m.course_id;

create or replace view public.v_assignments
with (security_invoker = true) as
select a.id, a.code, a.course_id, c.code as course_code, c.name as course,
       a.title, a.due, a.instructions,
       exists (select 1 from public.enrolments e where e.course_id = a.course_id and e.user_id = auth.uid()) as enrolled,
       exists (select 1 from public.submissions s where s.assignment_id = a.id and s.user_id = auth.uid()) as submitted,
       public.manages_course(a.course_id) as manageable
from public.assignments a
join public.courses c on c.id = a.course_id;

create or replace view public.v_submissions
with (security_invoker = true) as
select s.id, s.assignment_id, a.code as assignment_code, a.title as assignment,
       a.course_id, c.code as course_code, c.name as course,
       s.user_id, p.full_name as student_name, s.file_path,
       s.submitted_at, s.submitted_at as date
from public.submissions s
join public.assignments a on a.id = s.assignment_id
join public.courses c on c.id = a.course_id
left join public.profiles p on p.id = s.user_id;

create or replace view public.v_timetable
with (security_invoker = true) as
select t.id, t.course_id, c.code as course_code, c.name as course,
       t.day, t.time, t.venue, public.manages_course(t.course_id) as manageable
from public.timetable t
join public.courses c on c.id = t.course_id;

create or replace view public.v_class_members
with (security_invoker = true) as
select cm.id, cm.class_id, cl.name as class, cm.user_id,
       p.full_name as name, a.email, a.registration_number,
       a.student_verified, a.created_at
from public.class_members cm
join public.classes cl on cl.id = cm.class_id
join public.profiles p on p.id = cm.user_id
left join public.accounts a on a.id = cm.user_id;

create or replace view public.v_department_members
with (security_invoker = true) as
select distinct p.id, p.id as user_id, p.full_name as name,
       a.email, a.registration_number, a.student_verified,
       pr.department_id, d.name as department
from public.profiles p
join public.accounts a on a.id = p.id
join public.enrolments e on e.user_id = p.id
join public.courses c on c.id = e.course_id
join public.programmes pr on pr.id = c.programme_id
join public.departments d on d.id = pr.department_id;

create or replace view public.v_club_members
with (security_invoker = true) as
select cm.id, cm.club_id, c.name as club, cm.user_id,
       p.full_name as name, a.email, cm.role, cm.joined
from public.club_members cm
join public.clubs c on c.id = cm.club_id
join public.profiles p on p.id = cm.user_id
left join public.accounts a on a.id = cm.user_id;

create or replace view public.v_clubs
with (security_invoker = true) as
select c.id, c.name, c.summary, c.leader_email, c.approved,
       public.leads_club(c.id) as manageable
from public.clubs c;

create or replace view public.v_users
with (security_invoker = true) as
select p.id, p.full_name as name, a.email,
       coalesce((select string_agg(distinct r.role, ', ' order by r.role)
                 from public.role_assignments r where r.user_id = p.id), 'No role') as roles,
       case when a.suspended then 'Suspended'
            when a.student_verified then 'Verified'
            else 'Unverified' end as status,
       a.registration_number, a.student_verified, a.suspended, a.created_at
from public.profiles p
join public.accounts a on a.id = p.id;

create or replace view public.v_verifications
with (security_invoker = true) as
select v.id, v.user_id, p.full_name as name, a.email,
       v.registration_number, v.document_path, v.status, v.submitted_at
from public.verifications v
join public.profiles p on p.id = v.user_id
left join public.accounts a on a.id = v.user_id;

create or replace view public.v_moderation
with (security_invoker = true) as
select r.id, r.post_id, p.body as post, r.reporter_id,
       reporter.full_name as reporter, r.reason, r.status, NULL::timestamptz as created_at
from public.post_reports r
join public.posts p on p.id = r.post_id
left join public.profiles reporter on reporter.id = r.reporter_id;

create or replace view public.v_audit
with (security_invoker = true) as
select l.id, l.user_id, coalesce(p.full_name, a.email, 'System') as name,
       l.action, l.created_at
from public.audit_logs l
left join public.profiles p on p.id = l.user_id
left join public.accounts a on a.id = l.user_id;

create or replace view public.v_roles
with (security_invoker = true) as
select r.id, r.user_id, p.full_name as name, a.email, r.role,
       r.scope_type, r.scope_id,
       case r.scope_type
         when 'class' then (select x.name from public.classes x where x.id = r.scope_id)
         when 'club' then (select x.name from public.clubs x where x.id = r.scope_id)
         when 'department' then (select x.name from public.departments x where x.id = r.scope_id)
         when 'course' then (select x.code from public.courses x where x.id = r.scope_id)
         else null end as scope_name
from public.role_assignments r
join public.profiles p on p.id = r.user_id
left join public.accounts a on a.id = r.user_id;

create or replace view public.v_posts
with (security_invoker = true) as
select p.id, p.author_id, u.full_name as author, p.body, p.removed, p.created_at
from public.posts p
left join public.profiles u on u.id = p.author_id;

create or replace view public.v_stories
with (security_invoker = true) as
select s.id, s.author_id, p.full_name as author, s.body, s.created_at
from public.stories s
left join public.profiles p on p.id = s.author_id;

create or replace view public.v_conversations
with (security_invoker = true) as
select c.id, c.created_at,
       (select string_agg(p.full_name, ', ' order by p.full_name)
        from public.conversation_members cm
        join public.profiles p on p.id = cm.user_id
        where cm.conversation_id = c.id and cm.user_id <> auth.uid()) as name,
       (select max(m.created_at) from public.messages m where m.conversation_id = c.id) as last_message_at
from public.conversations c
where exists (select 1 from public.conversation_members cm
              where cm.conversation_id = c.id and cm.user_id = auth.uid());

create or replace view public.v_messages
with (security_invoker = true) as
select m.id, m.conversation_id, m.author_id,
       p.full_name as author, m.body, m.created_at
from public.messages m
left join public.profiles p on p.id = m.author_id;

create or replace view public.v_events
with (security_invoker = true) as
select e.id, e.title, e.date, e.venue, e.description, e.status,
       e.scope_type, e.scope_id,
       exists (select 1 from public.event_registrations r
               where r.event_id = e.id and r.user_id = auth.uid()) as registered
from public.events e;

-- PostgREST must refresh its schema cache after these views are installed.
notify pgrst, 'reload schema';

grant select on public.v_departments, public.v_programmes, public.v_courses,
  public.v_materials, public.v_assignments, public.v_submissions, public.v_timetable,
  public.v_class_members, public.v_department_members, public.v_club_members,
  public.v_clubs, public.v_users, public.v_verifications, public.v_moderation,
  public.v_audit, public.v_roles, public.v_posts, public.v_stories,
  public.v_conversations, public.v_messages, public.v_events
  to authenticated;

notify pgrst, 'reload schema';
