-- Account data schema for Convert Bytes.
-- Identity and passwords remain in Supabase Auth; this schema stores only app features.
-- No uploaded source/output file bytes are stored here.

create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint admin_users_email_lowercase check (email = lower(email))
);

insert into public.admin_users (email)
values ('tikfyp60@gmail.com')
on conflict (email) do nothing;

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_email_lowercase check (email = lower(email))
);

create table if not exists public.user_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  from_format text not null check (char_length(from_format) between 1 and 16),
  to_format text not null check (char_length(to_format) between 1 and 16),
  notes text check (notes is null or char_length(notes) <= 120),
  created_at timestamptz not null default now()
);

create table if not exists public.user_conversion_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null default 'file' check (char_length(filename) <= 200),
  from_format text not null check (char_length(from_format) between 1 and 16),
  to_format text not null check (char_length(to_format) between 1 and 16),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  success boolean not null default false,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  engine_used text not null default 'converter' check (char_length(engine_used) <= 80),
  error text check (error is null or char_length(error) <= 160),
  created_at timestamptz not null default now()
);

create table if not exists public.user_webhooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (char_length(url) <= 2048),
  events text[] not null default array['conversion.completed']::text[],
  created_at timestamptz not null default now(),
  last_status_code integer,
  last_triggered_at timestamptz
);

create table if not exists public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Default key' check (char_length(label) <= 80),
  key_prefix text not null check (char_length(key_prefix) between 1 and 24),
  key_hash text not null unique check (char_length(key_hash) = 64),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists user_presets_owner_created_idx
  on public.user_presets (user_id, created_at desc);
create index if not exists user_conversion_history_owner_created_idx
  on public.user_conversion_history (user_id, created_at desc);
create index if not exists user_webhooks_owner_created_idx
  on public.user_webhooks (user_id, created_at desc);
create index if not exists user_api_keys_owner_created_idx
  on public.user_api_keys (user_id, created_at desc);

alter table public.admin_users enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_presets enable row level security;
alter table public.user_conversion_history enable row level security;
alter table public.user_webhooks enable row level security;
alter table public.user_api_keys enable row level security;

create policy "admin can read own admin grant"
  on public.admin_users for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create policy "profiles owner or admin can read"
  on public.user_profiles for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

create policy "users create own profile"
  on public.user_profiles for insert to authenticated
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

create policy "users update own profile or admin updates"
  on public.user_profiles for update to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  with check (
    (
      user_id = auth.uid()
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

create policy "presets owner or admin can read"
  on public.user_presets for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
create policy "users create own presets"
  on public.user_presets for insert to authenticated
  with check (user_id = auth.uid());
create policy "users update own presets"
  on public.user_presets for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "users delete own presets"
  on public.user_presets for delete to authenticated
  using (user_id = auth.uid());

create policy "history owner or admin can read"
  on public.user_conversion_history for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
create policy "users create own conversion history"
  on public.user_conversion_history for insert to authenticated
  with check (user_id = auth.uid());
create policy "users delete own conversion history"
  on public.user_conversion_history for delete to authenticated
  using (user_id = auth.uid());

create policy "webhooks owner or admin can read"
  on public.user_webhooks for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
create policy "users create own webhooks"
  on public.user_webhooks for insert to authenticated
  with check (user_id = auth.uid());
create policy "users update own webhooks"
  on public.user_webhooks for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "users delete own webhooks"
  on public.user_webhooks for delete to authenticated
  using (user_id = auth.uid());

create policy "api key owner or admin can read"
  on public.user_api_keys for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
create policy "users create own api keys"
  on public.user_api_keys for insert to authenticated
  with check (user_id = auth.uid());
create policy "users update own api keys"
  on public.user_api_keys for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "users delete own api keys"
  on public.user_api_keys for delete to authenticated
  using (user_id = auth.uid());

grant select on public.admin_users to authenticated;
grant select, insert, update on public.user_profiles to authenticated;
grant select, insert, update, delete on public.user_presets to authenticated;
grant select, insert, delete on public.user_conversion_history to authenticated;
grant select, insert, update, delete on public.user_webhooks to authenticated;
grant select, insert, update, delete on public.user_api_keys to authenticated;
