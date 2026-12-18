-- UOCK secure baseline schema. Apply once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  whatsapp text,
  preferred_language text not null default 'English'
    check (preferred_language in ('English','Afaan Oromo','Amharic','Swahili')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','registration_officer','county_coordinator','finance_officer','communications_officer')),
  assigned_at timestamptz not null default now(),
  primary key(user_id,role)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  nationality text not null check (nationality='Ethiopian'),
  self_identifies_as_oromo boolean not null check (self_identifies_as_oromo),
  lives_in_kenya boolean not null check (lives_in_kenya),
  county text not null,
  residential_area text not null,
  consent_given boolean not null check (consent_given),
  consent_version text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','more_information')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

-- Explicit profile relationships allow safe PostgREST joins in the admin UI.
alter table public.applications
  add constraint applications_profile_fk foreign key (user_id)
  references public.profiles(user_id) on delete cascade;

create table public.application_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  note text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  membership_number text unique not null,
  approved_at timestamptz not null default now(),
  active boolean not null default true
);

alter table public.memberships
  add constraint memberships_profile_fk foreign key (user_id)
  references public.profiles(user_id) on delete cascade;

create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check(amount > 0),
  currency text not null default 'KES' check(currency='KES'),
  payment_method text,
  transaction_reference text,
  payment_status text not null default 'pending' check(payment_status in ('pending','verified','rejected')),
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.contributions
  add constraint contributions_profile_fk foreign key (user_id)
  references public.profiles(user_id) on delete cascade;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  language text not null default 'English' check(language in ('English','Afaan Oromo','Amharic','Swahili')),
  published boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  action text not null,
  table_name text not null,
  record_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index applications_status_idx on public.applications(status);
create index applications_county_idx on public.applications(county);
create index contributions_user_idx on public.contributions(user_id);
create index contributions_status_idx on public.contributions(payment_status);

create or replace function public.has_role(required_role text)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from public.user_roles
   where user_id=(select auth.uid()) and role=required_role);
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select public.has_role('super_admin'); $$;

create or replace function public.can_review_applications()
returns boolean language sql stable security definer set search_path=''
as $$ select public.has_role('super_admin') or public.has_role('registration_officer'); $$;

-- Create profile at signup. Client cannot choose role.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.profiles(user_id,full_name)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
 return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Only first super-admin bootstrap is allowed when no super-admin exists.
create or replace function public.bootstrap_first_super_admin(p_user_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is not null then raise exception 'Run this one-time bootstrap from SQL Editor only'; end if;
 if exists(select 1 from public.user_roles where role='super_admin') then
   raise exception 'A super administrator already exists';
 end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'User does not exist'; end if;
 insert into public.user_roles(user_id,role) values(p_user_id,'super_admin');
end;
$$;
revoke all on function public.bootstrap_first_super_admin(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_first_super_admin(uuid) to service_role;

-- Safe role assignment; super-admin only.
create or replace function public.assign_admin_role(p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 if p_role not in ('registration_officer','county_coordinator','finance_officer','communications_officer') then raise exception 'Invalid role'; end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'User not found'; end if;
 insert into public.user_roles(user_id,role) values(p_user_id,p_role)
 on conflict(user_id,role) do nothing;
 insert into public.audit_logs(actor_id,action,table_name,record_id)
 values(auth.uid(),'assign_role','user_roles',p_user_id::text);
end;
$$;

-- Application decisions are performed atomically and create membership only on approval.
create or replace function public.review_application(p_application_id uuid,p_decision text,p_note text default null)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_number text;
begin
 if not public.can_review_applications() then raise exception 'Not authorized'; end if;
 if p_decision not in ('approved','rejected','more_information') then raise exception 'Invalid decision'; end if;
 select user_id into v_user from public.applications where id=p_application_id for update;
 if v_user is null then raise exception 'Application not found'; end if;
 update public.applications set status=p_decision,reviewed_at=now(),reviewed_by=auth.uid()
 where id=p_application_id;
 if p_note is not null and length(trim(p_note))>0 then
   insert into public.application_notes(application_id,note,created_by)
   values(p_application_id,left(p_note,2000),auth.uid());
 end if;
 if p_decision='approved' then
   v_number := 'UOCK-' || to_char(current_date,'YYYY') || '-' ||
     upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
   insert into public.memberships(user_id,membership_number)
   values(v_user,v_number)
   on conflict(user_id) do update set active=true;
 end if;
 insert into public.audit_logs(actor_id,action,table_name,record_id,details)
 values(auth.uid(),'review_'||p_decision,'applications',p_application_id::text,
        jsonb_build_object('note_added',p_note is not null));
end;
$$;

-- Update contribution verification via finance/admin only, with audit.
create or replace function public.verify_contribution(p_contribution_id uuid,p_decision text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not (public.is_super_admin() or public.has_role('finance_officer')) then raise exception 'Not authorized'; end if;
 if p_decision not in ('verified','rejected') then raise exception 'Invalid status'; end if;
 update public.contributions set payment_status=p_decision
 where id=p_contribution_id;
 if not found then raise exception 'Contribution not found'; end if;
 insert into public.audit_logs(actor_id,action,table_name,record_id)
 values(auth.uid(),'contribution_'||p_decision,'contributions',p_contribution_id::text);
end;
$$;

-- RLS on all application tables
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.applications enable row level security;
alter table public.application_notes enable row level security;
alter table public.memberships enable row level security;
alter table public.contributions enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: own profile; admins can see profile only for their duties.
create policy profile_select on public.profiles for select to authenticated
using(user_id=(select auth.uid()) or public.is_super_admin() or public.can_review_applications() or public.has_role('finance_officer'));
create policy profile_update_own on public.profiles for update to authenticated
using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
-- Restrict profile columns available for member updates.
revoke update on public.profiles from authenticated;
grant update(full_name,phone,whatsapp,preferred_language) on public.profiles to authenticated;

-- Roles cannot be self-managed or listed by normal members.
create policy roles_read_self_or_super on public.user_roles for select to authenticated
using(user_id=(select auth.uid()) or public.is_super_admin());

-- Applicants can insert their own pending application only.
create policy applications_insert_own on public.applications for insert to authenticated
with check(user_id=(select auth.uid()) and status='pending' and reviewed_at is null and reviewed_by is null
 and nationality='Ethiopian' and self_identifies_as_oromo=true and lives_in_kenya=true and consent_given=true);
create policy applications_read_own_or_reviewers on public.applications for select to authenticated
using(user_id=(select auth.uid()) or public.can_review_applications());
-- No direct update/delete policy. All decisions via review_application RPC.

-- Private review notes: reviewers only.
create policy notes_reviewers_read on public.application_notes for select to authenticated
using(public.can_review_applications() or public.is_super_admin());
-- Inserts occur only through trusted review function.

-- Memberships visible to member and authorized admins.
create policy memberships_read on public.memberships for select to authenticated
using(user_id=(select auth.uid()) or public.is_super_admin() or public.can_review_applications());
-- No direct insert/update/delete; created by review function.

-- Contributions: members see own; finance/admin see all.
create policy contributions_read on public.contributions for select to authenticated
using(user_id=(select auth.uid()) or public.is_super_admin() or public.has_role('finance_officer'));
create policy contributions_insert_finance on public.contributions for insert to authenticated
with check((public.is_super_admin() or public.has_role('finance_officer')) and recorded_by=(select auth.uid()));
-- No direct update; use verify_contribution RPC.

-- Announcements: public can see published only; communications/admin manage.
create policy announcements_read on public.announcements for select to anon,authenticated
using(published=true or public.is_super_admin() or public.has_role('communications_officer'));
create policy announcements_insert on public.announcements for insert to authenticated
with check((public.is_super_admin() or public.has_role('communications_officer')) and created_by=(select auth.uid()));
create policy announcements_update on public.announcements for update to authenticated
using(public.is_super_admin() or public.has_role('communications_officer'))
with check(public.is_super_admin() or public.has_role('communications_officer'));
create policy announcements_delete on public.announcements for delete to authenticated
using(public.is_super_admin());

-- Audit logs: super admin read only; no client writes.
create policy audit_read_super on public.audit_logs for select to authenticated
using(public.is_super_admin());

-- Grant RPC execution to authenticated; authorization checked inside each function.
grant execute on function public.review_application(uuid,text,text) to authenticated;
grant execute on function public.assign_admin_role(uuid,text) to authenticated;
grant execute on function public.verify_contribution(uuid,text) to authenticated;

-- Prevent accidental public exposure of private tables via broad grants.
revoke all on public.user_roles, public.applications, public.application_notes,
 public.memberships, public.contributions, public.audit_logs from anon;
grant select,update on public.profiles to authenticated;
grant select,insert on public.applications to authenticated;
grant select on public.user_roles, public.application_notes, public.memberships,
 public.contributions, public.audit_logs to authenticated;
grant insert on public.contributions to authenticated;
grant select on public.announcements to anon,authenticated;
grant insert,update,delete on public.announcements to authenticated;
