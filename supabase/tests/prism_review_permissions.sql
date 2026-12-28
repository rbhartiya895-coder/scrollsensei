begin;

select set_config('scrollsensei_test.prism_owner', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.prism_other', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.prism_lesson', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.prism_owner')::uuid, true),
  (current_setting('scrollsensei_test.prism_other')::uuid, true);
insert into public.profiles (id, nickname)
  select id, 'Prism fixture' from auth.users where id in (
    current_setting('scrollsensei_test.prism_owner')::uuid, current_setting('scrollsensei_test.prism_other')::uuid
  );
insert into public.lessons (id, owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
values (current_setting('scrollsensei_test.prism_lesson')::uuid, current_setting('scrollsensei_test.prism_owner')::uuid,
  repeat('e',64), 1, 'completed', 'Reading routines', 'Habits', '[{},{},{},{}]',
  array['One','Two','Three'], 'Read.', 'test');

do $$
begin
  if has_function_privilege('authenticated', 'public.reserve_lesson_ai(uuid,uuid,text,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.reserve_lesson_ai(uuid,uuid,text,text)', 'EXECUTE')
    or has_table_privilege('authenticated', 'public.lesson_ai_requests', 'SELECT,INSERT,UPDATE')
  then
    raise exception 'Prism AI operation must be service-only';
  end if;
end;
$$;

set local role service_role;
do $$
declare
  own uuid := current_setting('scrollsensei_test.prism_owner')::uuid;
  other uuid := current_setting('scrollsensei_test.prism_other')::uuid;
  lesson uuid := current_setting('scrollsensei_test.prism_lesson')::uuid;
  reserved uuid;
  refusal_reason text;
begin
  select request_id, refusal into reserved, refusal_reason
    from public.reserve_lesson_ai(other, lesson, 'prism_review', null);
  if reserved is not null or refusal_reason is distinct from 'lesson_unavailable' then
    raise exception 'Foreign chapter must be unavailable';
  end if;
  for attempt in 1..3 loop
    select request_id into reserved from public.reserve_lesson_ai(own, lesson, 'prism_review', null);
    if reserved is null then raise exception 'Prism owner should have three reservations'; end if;

    if attempt = 1 then
      select refusal into refusal_reason from public.reserve_lesson_ai(own, lesson, 'prism_review', null);
      if refusal_reason is distinct from 'active_job' then raise exception 'Competing review was not denied'; end if;
    end if;
    update public.lesson_ai_requests set status = 'failed' where id = reserved;
  end loop;

  select refusal into refusal_reason from public.reserve_lesson_ai(own, lesson, 'prism_review', null);
  if refusal_reason is distinct from 'daily_limit'
    or not exists (
      select 1 from public.reserve_lesson_ai(own, lesson, 'feedback', null) where request_id is not null
    )
  then
    raise exception 'Prism needs a bounded quota independent of existing feedback';
  end if;
end;
$$;

rollback;
