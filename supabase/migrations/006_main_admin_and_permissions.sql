-- Urban Wash Migration 006: Main Admin & Granular Admin Module Permissions
-- Adds is_main_admin and admin_permissions to public.profiles,
-- enforces permission checks in Postgres triggers and RLS policies.

alter table public.profiles
  add column if not exists is_main_admin boolean not null default false;

alter table public.profiles
  add column if not exists admin_permissions text[] not null default array[
    'overview',
    'orders',
    'services',
    'users',
    'notifications'
  ]::text[];

-- Ensure existing valid permission keys constraint
alter table public.profiles
  drop constraint if exists profiles_admin_permissions_valid;

alter table public.profiles
  add constraint profiles_admin_permissions_valid
  check (
    admin_permissions <@ array[
      'overview',
      'orders',
      'services',
      'users',
      'notifications'
    ]::text[]
  );

-- Helper: true only when caller is a Main Admin
create or replace function private.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_main_admin = true
  );
$$;

-- Helper: true when caller is Main Admin OR is an admin with the specific permission
create or replace function private.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and (
        is_main_admin = true
        or p_permission = any(admin_permissions)
      )
  );
$$;

revoke all on function private.is_main_admin() from public, anon;
grant execute on function private.is_main_admin() to authenticated;
revoke all on function private.has_admin_permission(text) from public, anon;
grant execute on function private.has_admin_permission(text) to authenticated;

-- Upgrade role/permission escalation protection trigger
create or replace function private.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    -- Only Main Admins can change is_main_admin or admin_permissions
    if new.is_main_admin is distinct from old.is_main_admin
       or new.admin_permissions is distinct from old.admin_permissions then
      if not private.is_main_admin() then
        raise exception 'Only the Main Admin can modify admin access permissions';
      end if;
    end if;

    -- Role change rules
    if new.role is distinct from old.role then
      if not private.is_admin() then
        raise exception 'Only administrators can change user roles';
      end if;

      -- Promoting to admin or changing an existing admin's role requires Main Admin
      if (new.role = 'admin' or old.role = 'admin') and not private.is_main_admin() then
        raise exception 'Only the Main Admin can grant or revoke admin accounts';
      end if;

      -- Non-main admins still need 'users' permission to change customer/rider roles
      if not private.has_admin_permission('users') then
        raise exception 'You do not have permission to manage user roles';
      end if;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- Enforce granular permissions on services mutations
drop policy if exists "Services insertable by admin" on public.services;
create policy "Services insertable by admin"
  on public.services for insert
  to authenticated
  with check ((select private.has_admin_permission('services')));

drop policy if exists "Services updatable by admin" on public.services;
create policy "Services updatable by admin"
  on public.services for update
  to authenticated
  using ((select private.has_admin_permission('services')))
  with check ((select private.has_admin_permission('services')));

drop policy if exists "Services deletable by admin" on public.services;
create policy "Services deletable by admin"
  on public.services for delete
  to authenticated
  using ((select private.has_admin_permission('services')));

-- Enforce granular permission on admin notifications broadcast
drop policy if exists "Notifications insertable by admin" on public.notifications;
create policy "Notifications insertable by admin"
  on public.notifications for insert
  to authenticated
  with check ((select private.has_admin_permission('notifications')));

-- Enforce granular permission on admin order updates
drop policy if exists "Orders updatable by admin, rider, or owner cancel" on public.orders;
create policy "Orders updatable by admin, rider, or owner cancel"
  on public.orders for update
  to authenticated
  using (
    (select private.has_admin_permission('orders'))
    or rider_id = (select auth.uid())
    or (user_id = (select auth.uid()) and status = 'order_placed')
  )
  with check (
    (select private.has_admin_permission('orders'))
    or rider_id = (select auth.uid())
    or (user_id = (select auth.uid()) and status in ('order_placed', 'cancelled'))
  );

-- Bootstrap: ensure at least one Main Admin exists if admins are present
do $$
begin
  if not exists (
    select 1 from public.profiles where role = 'admin' and is_main_admin = true
  ) then
    update public.profiles
    set is_main_admin = true
    where id = (
      select id from public.profiles
      where role = 'admin'
      order by created_at asc
      limit 1
    );
  end if;
end $$;
