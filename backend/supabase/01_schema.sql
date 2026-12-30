-- COE25 HUB tables. Run 01, 02, 03 (and 04 for file uploads) in the Supabase SQL editor, once, in order.

create table departments (id uuid primary key default gen_random_uuid(), name text not null unique,
  head text not null default '', description text not null default '');
create table programmes (id uuid primary key default gen_random_uuid(), name text not null unique,
  department_id uuid not null references departments on delete cascade, level text not null default 'Bachelor');
create table courses (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
  programme_id uuid not null references programmes on delete cascade, description text not null default '');
create table classes (id uuid primary key default gen_random_uuid(), name text not null unique,
  programme_id uuid references programmes on delete set null);

-- Visible to other members.
create table profiles (id uuid primary key references auth.users on delete cascade, full_name text not null default '',
  programme text not null default '', year_of_study text not null default '', about text not null default '');
-- Private. Users can change only email_notifications.
create table accounts (id uuid primary key references profiles on delete cascade, email text not null,
  registration_number text not null default '', student_verified boolean not null default false,
  suspended boolean not null default false, email_notifications text not null default 'All', created_at timestamptz not null default now());

create table role_assignments (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  role text not null check (role in ('cr','club_leader','department_admin','lecturer','super_admin','platform_owner')),
  scope_type text check (scope_type in ('class','club','department','course')), scope_id uuid,
  unique nulls not distinct (user_id, role, scope_id),
  check (case role when 'cr' then scope_type = 'class' when 'club_leader' then scope_type = 'club'
    when 'department_admin' then scope_type = 'department' when 'lecturer' then scope_type = 'course'
    else scope_type is null end and (scope_type is null) = (scope_id is null)));

create table verifications (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles on delete cascade,
  registration_number text not null, document_path text not null default '', status text not null default 'pending'
  check (status in ('pending','approved','rejected')), submitted_at timestamptz not null default now());
create unique index one_pending_verification on verifications (user_id) where status = 'pending';

create table enrolments (user_id uuid references profiles on delete cascade, course_id uuid references courses on delete cascade, primary key (user_id, course_id));
create table class_members (id uuid primary key default gen_random_uuid(), class_id uuid not null references classes on delete cascade,
  user_id uuid not null references profiles on delete cascade, unique (class_id, user_id));
create table clubs (id uuid primary key default gen_random_uuid(), name text not null unique, summary text not null default '',
  leader_email text not null default '', approved boolean not null default true);
create table club_members (id uuid primary key default gen_random_uuid(), club_id uuid not null references clubs on delete cascade,
  user_id uuid not null references profiles on delete cascade, role text not null default 'Member', joined date not null default current_date, unique (club_id, user_id));

create table materials (id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade,
  title text not null, kind text not null default 'notes', file_path text not null default '',
  uploaded_by uuid default auth.uid() references profiles on delete set null, created_at timestamptz not null default now());
create table assignments (id uuid primary key default gen_random_uuid(), code text not null unique default upper(substr(md5(gen_random_uuid()::text),1,6)),
  course_id uuid not null references courses on delete cascade, title text not null, due date not null, instructions text not null default '');
create table submissions (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references assignments on delete cascade,
  user_id uuid not null default auth.uid() references profiles on delete cascade, file_path text not null, submitted_at timestamptz not null default now());
create table timetable (id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade,
  day text not null check (day in ('mon','tue','wed','thu','fri')), time text not null, venue text not null default '');
create table calendar_dates (id uuid primary key default gen_random_uuid(), title text not null, date date not null);

create table events (id uuid primary key default gen_random_uuid(), title text not null, date date not null, venue text not null default '',
  description text not null default '', status text not null default 'published' check (status in ('draft','published','cancelled')),
  scope_type text check (scope_type in ('class','club')), scope_id uuid, check ((scope_type is null) = (scope_id is null)));
create table event_registrations (event_id uuid references events on delete cascade, user_id uuid default auth.uid() references profiles on delete cascade, primary key (event_id, user_id));
create table announcements (id uuid primary key default gen_random_uuid(), title text not null, body text not null,
  audience text not null default 'Everyone' check (audience in ('Everyone','Students','Staff','Class')),
  class_id uuid references classes on delete cascade, date date not null default current_date, check ((audience = 'Class') = (class_id is not null)));
create table opportunities (id uuid primary key default gen_random_uuid(), title text not null, summary text not null default '',
  kind text not null default 'internships' check (kind in ('internships','scholarships','competitions')), date date);

create table posts (id uuid primary key default gen_random_uuid(), author_id uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (length(body) between 1 and 4000), removed boolean not null default false, created_at timestamptz not null default now());
create table stories (id uuid primary key default gen_random_uuid(), author_id uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (length(body) between 1 and 1000), created_at timestamptz not null default now());
create table post_reports (id uuid primary key default gen_random_uuid(), post_id uuid not null references posts on delete cascade,
  reporter_id uuid not null default auth.uid() references profiles on delete cascade, reason text not null default 'Reported by a member',
  status text not null default 'open', unique (post_id, reporter_id));
create table groups (id uuid primary key default gen_random_uuid(), name text not null unique, description text not null default '',
  created_by uuid not null default auth.uid() references profiles on delete cascade);
create table group_members (group_id uuid references groups on delete cascade, user_id uuid references profiles on delete cascade, primary key (group_id, user_id));
create table conversations (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());
create table conversation_members (conversation_id uuid references conversations on delete cascade, user_id uuid references profiles on delete cascade, primary key (conversation_id, user_id));
create table messages (id uuid primary key default gen_random_uuid(), conversation_id uuid not null references conversations on delete cascade,
  author_id uuid not null default auth.uid() references profiles on delete cascade, body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp());
create table listings (id uuid primary key default gen_random_uuid(), seller_id uuid not null default auth.uid() references profiles on delete cascade,
  title text not null, category text not null, price numeric not null check (price >= 0), description text not null default '', created_at timestamptz not null default now());
create table bookmarks (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles on delete cascade,
  item_type text not null check (item_type in ('post','opportunity')), item_id uuid not null, title text not null, unique (user_id, item_type, item_id));
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  title text not null, summary text not null default '', read boolean not null default false, created_at timestamptz not null default now());

create table contact_messages (id uuid primary key default gen_random_uuid(), name text not null check (length(name) <= 200),
  email text not null check (length(email) <= 200), message text not null check (length(message) <= 4000), created_at timestamptz not null default now());
create table reports (id uuid primary key default gen_random_uuid(), title text not null, status text not null default 'ready',
  data jsonb not null default '{}', created_at timestamptz not null default now());
create table settings (id int primary key default 1 check (id = 1), platform_name text not null default 'COE25 HUB', support_email text not null default '');
insert into settings default values;
create table audit_logs (id bigint generated always as identity primary key, user_id uuid, action text not null, created_at timestamptz not null default now());
