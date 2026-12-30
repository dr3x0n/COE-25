-- Run once after 06. Safe to run again. Adds admin and moderator roles and granular permissions.
alter table public.role_assignments drop constraint if exists role_assignments_role_check;
alter table public.role_assignments add constraint role_assignments_role_check check (role in
  ('cr','club_leader','department_admin','lecturer','super_admin','platform_owner','admin','moderator'));

create table if not exists public.permissions (key text primary key, description text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.role_permissions (role text not null check (role in ('admin','moderator')),
  permission text not null references public.permissions on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (role, permission));
create table if not exists public.user_permissions (user_id uuid not null references public.profiles on delete cascade,
  permission text not null references public.permissions on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (user_id, permission));
create index if not exists user_permissions_permission on public.user_permissions (permission);

-- First install only, so later revocations are not undone by running this again.
do $$ begin
  if not exists (select 1 from public.permissions) then
    insert into public.permissions (key, description) values ('users.view', 'View users'),
      ('users.suspend', 'Suspend and restore users'), ('posts.moderate', 'Moderate posts'),
      ('reports.view', 'View reports'), ('audit_logs.view', 'View audit logs');
    insert into public.role_permissions (role, permission) select 'admin', key from public.permissions;
    insert into public.role_permissions (role, permission) values ('moderator', 'posts.moderate');
  end if;
end $$;

create or replace function public.has_permission(p text) returns boolean language sql stable security definer set search_path = public as $$
  select is_active() and (is_admin()
    or exists (select 1 from role_assignments a join role_permissions r on r.role = a.role where a.user_id = auth.uid() and r.permission = p)
    or exists (select 1 from user_permissions where user_id = auth.uid() and permission = p)) $$;

-- The screen permissions that the granular keys unlock.
create or replace function public.my_permissions() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct x.screen), '[]'::jsonb) from (values
    ('users.view','users.manage'), ('users.suspend','users.manage'), ('posts.moderate','moderation.manage'),
    ('reports.view','reports.view'), ('audit_logs.view','audit.view')) m(key, app)
  cross join lateral (values (m.app), ('admin.view')) x(screen)
  where has_permission(m.key) $$;

-- Only the platform owner changes permissions. target is 'admin', 'moderator' or a user's email.
create or replace function public.set_permission(target text, perm text, allowed boolean) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform deny(is_owner());
  if not exists (select 1 from permissions where key = perm) then raise exception 'Unknown permission' using errcode = 'P0001'; end if;
  if target in ('admin','moderator') then
    if allowed then insert into role_permissions (role, permission) values (target, perm) on conflict do nothing;
    else delete from role_permissions where role = target and permission = perm; end if;
  else
    select id into uid from accounts where email = lower(target);
    if uid is null then raise exception 'No account has that email' using errcode = 'P0002'; end if;
    if allowed then insert into user_permissions (user_id, permission) values (uid, perm) on conflict do nothing;
    else delete from user_permissions where user_id = uid and permission = perm; end if;
  end if;
  perform log_action((case when allowed then 'granted ' else 'revoked ' end) || perm || ' for ' || lower(target));
end $$;

create or replace view public.v_permissions with (security_invoker = true) as
  select r.role || '|' || r.permission id, r.role holder, r.permission from role_permissions r
  union all select a.email || '|' || u.permission, a.email, u.permission from user_permissions u join accounts a on a.id = u.user_id;

-- Same as before, but driven by users.suspend. Only super admins and the owner may touch privileged accounts.
create or replace function public.set_suspended(u uuid, value boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform deny(has_permission('users.suspend') and u <> auth.uid() and (is_owner() or not exists (
    select 1 from role_assignments where user_id = u and (role in ('super_admin','platform_owner') or (role = 'admin' and not is_admin())))));
  update accounts set suspended = value where id = u;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  perform log_action((case when value then 'suspended user ' else 'restored user ' end) || u);
end $$;

alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_permissions enable row level security;
revoke all on public.permissions, public.role_permissions, public.user_permissions, public.v_permissions from anon, authenticated;
grant select on public.permissions, public.role_permissions, public.user_permissions, public.v_permissions to authenticated;
revoke all on function public.has_permission(text), public.my_permissions(), public.set_permission(text,text,boolean) from public, anon;
grant execute on function public.has_permission(text), public.my_permissions(), public.set_permission(text,text,boolean) to authenticated;

do $$ declare r record; begin
  for r in select * from (values
    ('permissions','x_read','select','is_owner()'), ('role_permissions','x_read','select','is_owner()'),
    ('user_permissions','x_read','select','is_owner()'),
    ('accounts','x_users','select',$q$has_permission('users.view') or has_permission('users.suspend')$q$),
    ('role_assignments','x_users','select',$q$has_permission('users.view')$q$),
    ('posts','x_mod_read','select',$q$has_permission('posts.moderate')$q$),
    ('posts','x_mod','update',$q$has_permission('posts.moderate')$q$),
    ('post_reports','x_mod_read','select',$q$has_permission('posts.moderate')$q$),
    ('post_reports','x_mod','update',$q$has_permission('posts.moderate')$q$),
    ('reports','x_read','select',$q$has_permission('reports.view')$q$),
    ('audit_logs','x_read','select',$q$has_permission('audit_logs.view')$q$)) t(tbl, name, cmd, cond)
  loop
    execute format('drop policy if exists %I on public.%I', r.name, r.tbl);
    execute format('create policy %I on public.%I for %s to authenticated using (%s)', r.name, r.tbl, r.cmd, r.cond);
  end loop;
end $$;
