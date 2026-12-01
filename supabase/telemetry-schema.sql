-- Persistent, privacy-minimized workspace telemetry for Vercel deployments.
-- Conversion files and file contents are never written to these tables.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.workspace_telemetry_secret (
  singleton boolean primary key default true check (singleton),
  secret_sha256 text not null
);

create table if not exists private.workspace_telemetry_totals (
  singleton boolean primary key default true check (singleton),
  files_converted bigint not null default 0 check (files_converted >= 0),
  bytes_processed bigint not null default 0 check (bytes_processed >= 0),
  privacy_respect_count bigint not null default 0 check (privacy_respect_count >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists private.workspace_telemetry_events (
  id text primary key,
  event_type text not null check (event_type in ('conversion', 'visitor', 'search', 'crawler', 'privacy', 'ad')),
  occurred_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  check (pg_column_size(payload) <= 16384)
);

insert into private.workspace_telemetry_totals (singleton)
values (true)
on conflict (singleton) do nothing;

alter table private.workspace_telemetry_secret enable row level security;
alter table private.workspace_telemetry_totals enable row level security;
alter table private.workspace_telemetry_events enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;

create or replace function public.record_workspace_telemetry(
  p_secret text,
  p_event_type text,
  p_id text,
  p_timestamp_ms bigint,
  p_payload jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_rows integer;
  keep_limit integer;
  payload_bytes bigint;
begin
  if p_secret is null or length(p_secret) < 32
    or not exists (
      select 1
      from private.workspace_telemetry_secret s
      where s.singleton = true
        and s.secret_sha256 = encode(extensions.digest(convert_to(p_secret, 'UTF8'), 'sha256'), 'hex')
    ) then
    raise exception 'unauthorized telemetry request' using errcode = '42501';
  end if;

  if p_event_type not in ('conversion', 'visitor', 'search', 'crawler', 'privacy', 'ad')
    or p_id is null or length(p_id) < 1 or length(p_id) > 160
    or p_payload is null then
    raise exception 'invalid telemetry event' using errcode = '22023';
  end if;

  payload_bytes := pg_column_size(p_payload);
  if payload_bytes > 16384 then
    raise exception 'telemetry event exceeds size limit' using errcode = '22023';
  end if;

  insert into private.workspace_telemetry_events (id, event_type, occurred_at, payload)
  values (
    p_id,
    p_event_type,
    case when p_timestamp_ms is null then now() else to_timestamp(p_timestamp_ms / 1000.0) end,
    p_payload
  )
  on conflict (id) do nothing;
  get diagnostics inserted_rows = row_count;

  if inserted_rows = 0 then
    return true;
  end if;

  if p_event_type = 'conversion' and coalesce((p_payload ->> 'success')::boolean, false) then
    update private.workspace_telemetry_totals
    set files_converted = files_converted + 1,
        bytes_processed = bytes_processed + greatest(0, coalesce((p_payload ->> 'sizeBytes')::bigint, 0)),
        updated_at = now()
    where singleton = true;
  elsif p_event_type = 'privacy' then
    update private.workspace_telemetry_totals
    set privacy_respect_count = privacy_respect_count + 1,
        updated_at = now()
    where singleton = true;
  end if;

  keep_limit := case p_event_type
    when 'conversion' then 5000
    when 'visitor' then 2500
    when 'search' then 1000
    when 'crawler' then 600
    when 'privacy' then 1000
    when 'ad' then 10000
  end;

  delete from private.workspace_telemetry_events e
  where e.id in (
    select ranked.id
    from (
      select id, row_number() over (order by occurred_at desc, id desc) as row_number
      from private.workspace_telemetry_events
      where event_type = p_event_type
    ) ranked
    where ranked.row_number > keep_limit
  );

  return true;
end;
$$;

create or replace function public.read_workspace_telemetry(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_secret is null or length(p_secret) < 32
    or not exists (
      select 1
      from private.workspace_telemetry_secret s
      where s.singleton = true
        and s.secret_sha256 = encode(extensions.digest(convert_to(p_secret, 'UTF8'), 'sha256'), 'hex')
    ) then
    raise exception 'unauthorized telemetry request' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'stats', jsonb_build_object(
      'filesConverted', t.files_converted,
      'bytesProcessed', t.bytes_processed,
      'sessionFilesConverted', t.files_converted,
      'updatedAt', t.updated_at
    ),
    'privacyRespectCount', t.privacy_respect_count,
    'conversions', coalesce((
      select jsonb_agg(x.payload order by x.occurred_at desc)
      from (select payload, occurred_at from private.workspace_telemetry_events where event_type = 'conversion' order by occurred_at desc limit 1000) x
    ), '[]'::jsonb),
    'visits', coalesce((
      select jsonb_agg(x.payload order by x.occurred_at desc)
      from (select payload, occurred_at from private.workspace_telemetry_events where event_type = 'visitor' order by occurred_at desc limit 1500) x
    ), '[]'::jsonb),
    'searches', coalesce((
      select jsonb_agg(x.payload order by x.occurred_at desc)
      from (select payload, occurred_at from private.workspace_telemetry_events where event_type = 'search' order by occurred_at desc limit 500) x
    ), '[]'::jsonb),
    'crawlers', coalesce((
      select jsonb_agg(x.payload order by x.occurred_at desc)
      from (select payload, occurred_at from private.workspace_telemetry_events where event_type = 'crawler' order by occurred_at desc limit 300) x
    ), '[]'::jsonb),
    'ads', coalesce((
      select jsonb_agg(x.payload order by x.occurred_at desc)
      from (select payload, occurred_at from private.workspace_telemetry_events where event_type = 'ad' order by occurred_at desc limit 10000) x
    ), '[]'::jsonb)
  ) into result
  from private.workspace_telemetry_totals t
  where t.singleton = true;

  return coalesce(result, '{}'::jsonb);
end;
$$;

revoke all on function public.record_workspace_telemetry(text, text, text, bigint, jsonb) from public;
revoke all on function public.read_workspace_telemetry(text) from public;
grant execute on function public.record_workspace_telemetry(text, text, text, bigint, jsonb) to anon, authenticated;
grant execute on function public.read_workspace_telemetry(text) to anon, authenticated;
