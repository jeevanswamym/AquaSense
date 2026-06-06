-- AquaSense Supabase schema
-- Run this in Supabase SQL Editor, then set the Netlify environment variables
-- described in docs/USER_GUIDE.md.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  unique_user_id text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_unique_id text not null references public.profiles(unique_user_id) on delete cascade,
  device_id text not null unique,
  name text not null default 'AquaSense Prototype',
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sensor_readings (
  id bigint generated always as identity primary key,
  device_id text not null references public.devices(device_id) on delete cascade,
  user_unique_id text not null references public.profiles(unique_user_id) on delete cascade,
  rgb_red integer not null,
  rgb_green integer not null,
  rgb_blue integer not null,
  rgb_clear integer,
  temperature_c numeric(8, 2) not null,
  tds_ppm numeric(10, 2) not null,
  chlorophyll_percent numeric(6, 2) not null,
  latitude numeric(10, 6),
  longitude numeric(10, 6),
  gps_satellites integer,
  created_at timestamptz not null default now()
);

create index if not exists sensor_readings_user_time_idx
  on public.sensor_readings(user_unique_id, created_at desc);

create index if not exists devices_user_idx
  on public.devices(user_unique_id);

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.sensor_readings enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, unique_user_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', 'AquaSense user'),
    upper(replace(coalesce(new.raw_user_meta_data->>'unique_user_id', new.id::text), ' ', '-'))
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        unique_user_id = excluded.unique_user_id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can read own devices" on public.devices;
create policy "Users can read own devices"
  on public.devices for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.unique_user_id = devices.user_unique_id
    )
  );

drop policy if exists "Users can read own readings" on public.sensor_readings;
create policy "Users can read own readings"
  on public.sensor_readings for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.unique_user_id = sensor_readings.user_unique_id
    )
  );
