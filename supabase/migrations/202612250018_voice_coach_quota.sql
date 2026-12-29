begin;

alter table public.lesson_ai_requests drop constraint lesson_ai_requests_operation_check,
  add constraint lesson_ai_requests_operation_check
  check (operation in ('translation', 'recall', 'feedback', 'dictate', 'prism_review', 'voice_coach'));

create or replace function public.reserve_lesson_ai(p_owner_id uuid, p_lesson_id uuid, p_operation text, p_source_hash text)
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
    when 'prism_review' then owner_limit := 3; global_limit := 30; concurrent_limit := 4;
    when 'voice_coach' then owner_limit := 1; global_limit := 10; concurrent_limit := 2;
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
  insert into public.lesson_ai_requests (lesson_id, owner_id, operation, source_hash, expires_at)
    values (p_lesson_id, p_owner_id, p_operation, p_source_hash,
      now() + case when p_operation = 'voice_coach' then interval '4 minutes' else interval '2 minutes' end) returning id into new_id;
  return query select new_id, null::text;
end;
$$;

commit;
