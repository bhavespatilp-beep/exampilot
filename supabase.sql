create table public.students (
  id uuid primary key references auth.users(id) on delete cascade,
  dob date not null,
  parent_email text,
  exam text not null,
  level text not null,
  exam_date date,
  hours int,
  chapters jsonb not null default '[]',
  plan jsonb,
  day date,
  used int not null default 0
);
create table public.syllabus (key text primary key, chapters jsonb not null);
create table public.reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer text not null,
  created_at timestamptz not null default now()
);
-- Only our server (secret key) can read or write these tables
alter table public.students enable row level security;
alter table public.syllabus enable row level security;
alter table public.reports enable row level security;
grant select, insert, update, delete on public.students, public.syllabus, public.reports to service_role;
