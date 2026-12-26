begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-audio', 'lesson-audio', false, 12582912, array['audio/wav']);

-- Keep this bucket inaccessible via direct browser Storage API calls, even if
-- an existing project policy grants broader access to other buckets.
create policy "lesson audio server only" on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'lesson-audio')
  with check (bucket_id <> 'lesson-audio');

create table public.lesson_audio (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  model text not null check (model in ('bulbul:v4-flash', 'bulbul:v3')),
  status text not null default 'generating' check (status in ('generating', 'ready', 'failed')),
  metadata jsonb,
  failure text check (failure in ('unavailable', 'rate_limited', 'timeout', 'invalid_audio', 'storage')),
  submitted_characters integer check (submitted_characters between 1 and 24000),
  provider_calls integer check (provider_calls between 1 and 19),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '150 seconds'),
  check ((status = 'failed') = (failure is not null)),
  check ((status = 'ready') = (metadata is not null and submitted_characters is not null and provider_calls is not null))
);

create unique index lesson_audio_cache_idx on public.lesson_audio (owner_id, lesson_id, source_hash)
  where status in ('generating', 'ready');
create unique index lesson_audio_active_owner_idx on public.lesson_audio (owner_id) where status = 'generating';
create index lesson_audio_recent_owner_idx on public.lesson_audio (owner_id, created_at desc);
create index lesson_audio_recent_idx on public.lesson_audio (created_at);
create index lesson_audio_lesson_idx on public.lesson_audio (lesson_id);

alter table public.lesson_audio enable row level security;
revoke all on table public.lesson_audio from public, anon, authenticated;
grant select, insert, update on table public.lesson_audio to service_role;

create function public.reserve_lesson_audio(p_owner_id uuid, p_lesson_id uuid, p_source_hash text, p_model text)
returns table (audio_id uuid, is_new boolean, refusal text)
language plpgsql
set search_path = ''
as $$
declare
  existing_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(318715, 3);
  if not exists (select 1 from public.lessons
      where id = p_lesson_id and owner_id = p_owner_id and status = 'completed') then
    return query select null::uuid, false, 'lesson_unavailable'::text;
    return;
  end if;
  update public.lesson_audio set status = 'failed', failure = 'timeout'
    where owner_id = p_owner_id and status = 'generating' and expires_at <= now();
  select id into existing_id from public.lesson_audio
    where owner_id = p_owner_id and lesson_id = p_lesson_id and source_hash = p_source_hash
      and status in ('generating', 'ready');
  if found then
    return query select existing_id, false, null::text;
    return;
  end if;
  if exists (select 1 from public.lesson_audio where owner_id = p_owner_id and status = 'generating')
    or (select count(*) from public.lesson_audio where status = 'generating' and expires_at > now()) >= 4 then
    return query select null::uuid, false, 'active_job'::text;
    return;
  end if;
  if (select count(*) from public.lesson_audio where owner_id = p_owner_id
      and created_at > now() - interval '24 hours') >= 2
    or (select count(*) from public.lesson_audio where created_at > now() - interval '24 hours') >= 20 then
    return query select null::uuid, false, 'daily_limit'::text;
    return;
  end if;
  insert into public.lesson_audio (owner_id, lesson_id, source_hash, model)
    values (p_owner_id, p_lesson_id, p_source_hash, p_model) returning id into existing_id;
  return query select existing_id, true, null::text;
end;
$$;

revoke all on function public.reserve_lesson_audio(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_lesson_audio(uuid, uuid, text, text) to service_role;
commit;
