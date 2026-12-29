begin;

select set_config('scrollsensei_test.coach_owner', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.coach_other', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.coach_lesson', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.coach_owner')::uuid, true),
  (current_setting('scrollsensei_test.coach_other')::uuid, true);
insert into public.profiles (id, nickname)
  select id, 'Coach fixture' from auth.users where id in (
    current_setting('scrollsensei_test.coach_owner')::uuid, current_setting('scrollsensei_test.coach_other')::uuid
  );
insert into public.lessons (id, owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
values (current_setting('scrollsensei_test.coach_lesson')::uuid, current_setting('scrollsensei_test.coach_owner')::uuid,
  repeat('c',64), 1, 'completed', 'Reading routines', 'Habits', '[{},{},{},{}]',
  array['One','Two','Three'], 'Read.', 'test');

do $$
begin
  if has_function_privilege('authenticated', 'public.reserve_lesson_ai(uuid,uuid,text,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.reserve_lesson_ai(uuid,uuid,text,text)', 'EXECUTE')
    or has_table_privilege('authenticated', 'public.lesson_ai_requests', 'SELECT,INSERT,UPDATE')
  then
    raise exception 'Voice coach operation must be service-only';
  end if;
end;
$$;

set local role service_role;
do $$
declare
  own uuid := current_setting('scrollsensei_test.coach_owner')::uuid;
  other uuid := current_setting('scrollsensei_test.coach_other')::uuid;
  lesson uuid := current_setting('scrollsensei_test.coach_lesson')::uuid;
  reserved uuid;
  refusal_reason text;
begin
  select request_id, refusal into reserved, refusal_reason
    from public.reserve_lesson_ai(other, lesson, 'voice_coach', null);
  if reserved is not null or refusal_reason is distinct from 'lesson_unavailable' then
    raise exception 'Foreign chapter must be unavailable';
  end if;
  select request_id into reserved from public.reserve_lesson_ai(own, lesson, 'voice_coach', null);
  if reserved is null then raise exception 'A player should have one coach session'; end if;
  if not exists (
    select 1 from public.lesson_ai_requests
    where id = reserved and expires_at = created_at + interval '4 minutes'
  ) then raise exception 'A coach session should hold its place for four minutes'; end if;

  select refusal into refusal_reason from public.reserve_lesson_ai(own, lesson, 'voice_coach', null);
  if refusal_reason is distinct from 'active_job' then raise exception 'Competing coach session was not denied'; end if;
  update public.lesson_ai_requests set status = 'failed' where id = reserved;

  select refusal into refusal_reason from public.reserve_lesson_ai(own, lesson, 'voice_coach', null);
  if refusal_reason is distinct from 'daily_limit'
    or not exists (
      select 1 from public.reserve_lesson_ai(own, lesson, 'feedback', null) where request_id is not null
    )
  then
    raise exception 'The voice coach needs a bounded quota independent of existing feedback';
  end if;
end;
$$;

rollback;
