-- Raemy Health initial schema
-- Multi-tenant: every row in every domain table carries a clinic_id, and RLS
-- restricts reads/writes to rows whose clinic_id matches a clinic the current
-- auth.uid() belongs to (via the staff table).

set search_path = public;

create extension if not exists "uuid-ossp";

-- ───────────────────────────── clinics ─────────────────────────────
create table clinics (
  id                    uuid primary key default uuid_generate_v4(),
  name                  text not null,
  subdomain             text not null unique,
  logo_url              text,
  primary_color         text not null default '#0B1F3A',
  specialty_type        text not null
    check (specialty_type in (
      'functional_medicine','med_spa','chiropractic',
      'integrative','wellness','behavioral_health'
    )),
  owner_name            text not null,
  owner_email           text not null,
  phone                 text,
  address               text,
  tier                  text not null default 'starter'
    check (tier in ('starter','growth','enterprise')),
  stripe_customer_id    text,
  stripe_subscription_id text,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ───────────────────────────── staff ─────────────────────────────
create table staff (
  id          uuid primary key default uuid_generate_v4(),
  clinic_id   uuid not null references clinics(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text not null,
  role        text not null
    check (role in ('admin','clinical','front_desk','billing')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (clinic_id, user_id)
);

create index staff_user_id_idx on staff (user_id);
create index staff_clinic_id_idx on staff (clinic_id);

-- ───────────────────────────── workflows ─────────────────────────────
create table workflows (
  id            uuid primary key default uuid_generate_v4(),
  clinic_id     uuid not null references clinics(id) on delete cascade,
  workflow_type text not null
    check (workflow_type in (
      'intake_routing','appointment_reminders','prior_auth_tracking',
      'no_show_recovery','billing_followup'
    )),
  is_active     boolean not null default true,
  config        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index workflows_clinic_id_idx on workflows (clinic_id);

-- ───────────────────────────── tasks ─────────────────────────────
create table tasks (
  id           uuid primary key default uuid_generate_v4(),
  clinic_id    uuid not null references clinics(id) on delete cascade,
  task_type    text not null
    check (task_type in ('intake','appointment','prior_auth','follow_up','billing','alert')),
  title        text not null,
  description  text,
  status       text not null default 'pending'
    check (status in ('pending','in_progress','completed','dismissed')),
  priority     text not null default 'normal'
    check (priority in ('urgent','high','normal','low')),
  assigned_to  uuid references staff(id) on delete set null,
  due_date     timestamptz,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index tasks_clinic_id_idx on tasks (clinic_id);
create index tasks_status_idx    on tasks (clinic_id, status);
create index tasks_assigned_idx  on tasks (assigned_to);

-- ───────────────────────────── ai_activity_log ─────────────────────────────
create table ai_activity_log (
  id            uuid primary key default uuid_generate_v4(),
  clinic_id     uuid not null references clinics(id) on delete cascade,
  activity_type text not null,
  description   text not null,
  metadata      jsonb,
  created_at    timestamptz not null default now()
);

create index ai_activity_log_clinic_id_idx on ai_activity_log (clinic_id, created_at desc);

-- ───────────────────────────── updated_at trigger ─────────────────────────────
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger clinics_set_updated_at
  before update on clinics
  for each row execute function set_updated_at();

create trigger workflows_set_updated_at
  before update on workflows
  for each row execute function set_updated_at();

create trigger tasks_set_updated_at
  before update on tasks
  for each row execute function set_updated_at();

-- ───────────────────────────── Row Level Security ─────────────────────────────
-- Helper: returns the set of clinic_ids the current auth.uid() is staff at.
-- Marked SECURITY DEFINER + STABLE so it can be safely called from policies
-- without recursing through staff's own RLS.
create or replace function auth_clinic_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select clinic_id from public.staff
  where user_id = auth.uid() and is_active = true
$$;

alter table clinics         enable row level security;
alter table staff           enable row level security;
alter table workflows       enable row level security;
alter table tasks           enable row level security;
alter table ai_activity_log enable row level security;

-- clinics: a staff member can see + update only their own clinic.
create policy "clinic members read clinics"
  on clinics for select
  using (id in (select auth_clinic_ids()));

create policy "clinic admins update clinics"
  on clinics for update
  using (
    id in (
      select clinic_id from staff
      where user_id = auth.uid() and role = 'admin' and is_active = true
    )
  );

-- staff: members can read everyone in their clinic; admins can write.
create policy "clinic members read staff"
  on staff for select
  using (clinic_id in (select auth_clinic_ids()));

create policy "clinic admins write staff"
  on staff for all
  using (
    clinic_id in (
      select clinic_id from staff
      where user_id = auth.uid() and role = 'admin' and is_active = true
    )
  )
  with check (
    clinic_id in (
      select clinic_id from staff
      where user_id = auth.uid() and role = 'admin' and is_active = true
    )
  );

-- workflows / tasks / ai_activity_log: standard tenant isolation.
create policy "clinic members rw workflows"
  on workflows for all
  using (clinic_id in (select auth_clinic_ids()))
  with check (clinic_id in (select auth_clinic_ids()));

create policy "clinic members rw tasks"
  on tasks for all
  using (clinic_id in (select auth_clinic_ids()))
  with check (clinic_id in (select auth_clinic_ids()));

create policy "clinic members read ai activity"
  on ai_activity_log for select
  using (clinic_id in (select auth_clinic_ids()));

-- AI activity is typically inserted by a server-side worker using the service
-- role key (which bypasses RLS). We still allow clinic members to insert their
-- own clinic's rows in case a client-side action wants to log activity.
create policy "clinic members insert ai activity"
  on ai_activity_log for insert
  with check (clinic_id in (select auth_clinic_ids()));
