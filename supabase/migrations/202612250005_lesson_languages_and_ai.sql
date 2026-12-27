begin;

alter table public.profiles drop constraint profiles_language_allowed,
  add constraint profiles_language_allowed check (
    preferred_language in ('en', 'hi', 'bn', 'ta', 'te', 'gu', 'kn', 'ml', 'mr', 'pa', 'or', 'hinglish')
  );
alter table public.lessons add constraint lessons_id_owner_key unique (id, owner_id);

create table public.lesson_ai_requests (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null,
  owner_id uuid not null,
  operation text not null check (operation in ('translation', 'recall', 'feedback', 'dictate')),
  source_hash text check (source_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  result jsonb,
  foreign key (lesson_id, owner_id) references public.lessons (id, owner_id) on delete cascade,
  check ((operation = 'translation') = (source_hash is not null)),
  check ((operation = 'translation' and status = 'completed') = (result is not null)),
  check (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 96000))
);
create index lesson_ai_requests_daily_idx on public.lesson_ai_requests (operation, created_at);
create index lesson_ai_requests_owner_idx on public.lesson_ai_requests (owner_id, operation, created_at);
create unique index lesson_ai_requests_translation_idx
  on public.lesson_ai_requests (owner_id, lesson_id, source_hash) where operation = 'translation' and status = 'completed';

alter table public.lesson_ai_requests enable row level security;
revoke all on public.lesson_ai_requests from public, anon, authenticated;
grant select, insert, update on public.lesson_ai_requests to service_role;

create function public.reserve_lesson_ai(p_owner_id uuid, p_lesson_id uuid, p_operation text, p_source_hash text)
returns table (request_id uuid, refusal text)
language plpgsql
set search_path = ''
as $$
declare
  owner_limit integer;
  global_limit integer;
  concurrent_limit integer;
  new_id uuid;
begin
  case p_operation
    when 'translation' then owner_limit := 3; global_limit := 15; concurrent_limit := 3;
    when 'recall' then owner_limit := 5; global_limit := 60; concurrent_limit := 8;
    when 'feedback' then owner_limit := 5; global_limit := 60; concurrent_limit := 8;
    when 'dictate' then owner_limit := 5; global_limit := 60; concurrent_limit := 8;
    else raise exception 'Unsupported lesson AI operation';
  end case;

  perform pg_catalog.pg_advisory_xact_lock(318716, pg_catalog.hashtext(p_operation));
  if not exists (
    select 1 from public.lessons where id = p_lesson_id and owner_id = p_owner_id and status = 'completed'
  ) then
    return query select null::uuid, 'lesson_unavailable'::text;
    return;
  end if;
  if p_operation = 'translation' and exists (
    select 1 from public.lesson_ai_requests
    where owner_id = p_owner_id and lesson_id = p_lesson_id and source_hash = p_source_hash
      and operation = p_operation and status = 'completed'
  ) then
    return query select null::uuid, 'cached'::text;
    return;
  end if;
  if exists (
    select 1 from public.lesson_ai_requests
    where owner_id = p_owner_id and operation = p_operation and status = 'running' and expires_at > now()
  ) or (select count(*) from public.lesson_ai_requests
        where operation = p_operation and status = 'running' and expires_at > now()) >= concurrent_limit then
    return query select null::uuid, 'active_job'::text;
    return;
  end if;
  if (select count(*) from public.lesson_ai_requests where operation = p_operation and created_at > now() - interval '24 hours') >= global_limit
    or (select count(*) from public.lesson_ai_requests where operation = p_operation and owner_id = p_owner_id
        and created_at > now() - interval '24 hours') >= owner_limit then
    return query select null::uuid, 'daily_limit'::text;
    return;
  end if;
  insert into public.lesson_ai_requests (lesson_id, owner_id, operation, source_hash)
    values (p_lesson_id, p_owner_id, p_operation, p_source_hash) returning id into new_id;
  return query select new_id, null::text;
end;
$$;
revoke all on function public.reserve_lesson_ai(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_lesson_ai(uuid, uuid, text, text) to service_role;

commit;
