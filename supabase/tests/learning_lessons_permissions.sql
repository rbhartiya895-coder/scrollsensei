-- Run after all three migrations. Every fixture is rolled back.
begin;

select set_config('scrollsensei_test.lesson_a', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.lesson_b', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.lesson_c', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.lesson_pdf', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.lesson_a')::uuid, true),
  (current_setting('scrollsensei_test.lesson_b')::uuid, true),
  (current_setting('scrollsensei_test.lesson_c')::uuid, true);
insert into public.profiles (id, nickname) select id, 'Lesson fixture' from auth.users where id in (
  current_setting('scrollsensei_test.lesson_a')::uuid, current_setting('scrollsensei_test.lesson_b')::uuid,
  current_setting('scrollsensei_test.lesson_c')::uuid
);
insert into public.document_jobs (id, owner_id, file_hash, language, status, provider_job_id, extracted_text, pages)
values (current_setting('scrollsensei_test.lesson_pdf')::uuid, current_setting('scrollsensei_test.lesson_a')::uuid,
  repeat('a', 64), 'en-IN', 'completed', gen_random_uuid(), 'A completed original reading passage.', 1);

do $$
declare
  api_role text;
  table_name text;
  function_name text;
begin
  foreach table_name in array array['lessons', 'lesson_questions', 'lesson_question_answers'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || table_name)::regclass) then
      raise exception 'RLS missing on %', table_name;
    end if;
    foreach api_role in array array['anon','authenticated'] loop
      if has_table_privilege(api_role, 'public.' || table_name, 'SELECT, INSERT, UPDATE, DELETE')
        or has_any_column_privilege(api_role, 'public.' || table_name, 'SELECT, INSERT, UPDATE') then
        raise exception 'Direct lesson data access for % on %', api_role, table_name;
      end if;
    end loop;
  end loop;
  foreach function_name in array array['public.reserve_lesson(uuid,text,integer,uuid)',
    'public.complete_lesson(uuid,uuid,jsonb,jsonb,text,integer,integer,integer)',
    'public.answer_lesson_question(uuid,uuid,uuid,integer)'] loop
    if has_function_privilege('anon', function_name, 'EXECUTE')
      or has_function_privilege('authenticated', function_name, 'EXECUTE')
      or not has_function_privilege('service_role', function_name, 'EXECUTE') then
      raise exception 'Incorrect RPC privileges for %', function_name;
    end if;
  end loop;
end;
$$;

set local role service_role;
do $$
declare
  owner_a uuid := current_setting('scrollsensei_test.lesson_a')::uuid;
  owner_b uuid := current_setting('scrollsensei_test.lesson_b')::uuid;
  owner_c uuid := current_setting('scrollsensei_test.lesson_c')::uuid;
  document_id uuid := current_setting('scrollsensei_test.lesson_pdf')::uuid;
  first_lesson uuid;
  second_lesson uuid;
  first_question uuid;
  result record;
  lesson jsonb := '{"title":"A reading group","topic":"Community reading","narration":[{"language":"en","text":"First"},{"language":"hi","text":"दूसरा"},{"language":"en","text":"Third"},{"language":"hi","text":"चौथा"}],"takeaways":["Read","Discuss","Question"],"practicalAction":"Bring a question."}';
  questions jsonb;
  failure_observed boolean := false;
begin
  select * into result from public.reserve_lesson(gen_random_uuid(), repeat('a', 64), 1, null);
  if result.refusal is distinct from 'profile_required' then raise exception 'Profile requirement failed'; end if;
  select * into result from public.reserve_lesson(owner_b, repeat('a', 64), 1, document_id);
  if result.refusal is distinct from 'document_unavailable' then raise exception 'PDF owner check failed'; end if;
  select * into result from public.reserve_lesson(owner_a, repeat('a', 64), 1, document_id);
  if not result.is_new then raise exception 'Initial reservation failed'; end if;
  first_lesson := result.lesson_id;
  select * into result from public.reserve_lesson(owner_a, repeat('a', 64), 1, null);
  if result.is_new or result.lesson_id is distinct from first_lesson then raise exception 'In-flight duplicate was not reused'; end if;
  select * into result from public.reserve_lesson(owner_a, repeat('b', 64), 1, null);
  if result.refusal is distinct from 'active_lesson' then raise exception 'Active lesson limit failed'; end if;
  select * into result from public.reserve_lesson(owner_b, repeat('a', 64), 1, null);
  if not result.is_new or result.lesson_id is not distinct from first_lesson then raise exception 'Cached result crossed owners'; end if;
  second_lesson := result.lesson_id;

  select jsonb_agg(jsonb_build_object('prompt', 'Question ' || n, 'choices', array['First','Second','Third','Fourth'],
    'correctIndex', 1, 'difficulty', 'easy', 'explanation', 'The second choice is correct.'))
    into questions from generate_series(1, 5) as n;
  if public.complete_lesson(owner_b, first_lesson, lesson, questions, 'fixture-model', 5, 7, 12) then
    raise exception 'A different owner completed the lesson';
  end if;
  begin
    perform public.complete_lesson(owner_a, first_lesson, lesson,
      jsonb_set(questions, '{4,correctIndex}', '17'), 'fixture-model', 5, 7, 12);
  exception when check_violation then
    failure_observed := true;
  end;
  if not failure_observed or (select status from public.lessons where id = first_lesson) <> 'generating'
    or exists (select 1 from public.lesson_questions where lesson_id = first_lesson) then
    raise exception 'Failed completion persisted a partial lesson';
  end if;
  if not public.complete_lesson(owner_a, first_lesson, lesson, questions, 'fixture-model', 5, 7, 12) then
    raise exception 'The owner could not complete the lesson';
  end if;
  if (select count(*) from public.lesson_questions where lesson_id = first_lesson) <> 5 then raise exception 'Questions missing'; end if;
  select * into result from public.reserve_lesson(owner_a, repeat('a', 64), 1, document_id);
  if result.is_new or result.lesson_id is distinct from first_lesson then raise exception 'Completed generation was not reused'; end if;

  select id into first_question from public.lesson_questions where lesson_id = first_lesson and position = 1;
  if exists (select 1 from public.answer_lesson_question(owner_b, first_lesson, first_question, 1))
    or exists (select 1 from public.answer_lesson_question(owner_a, second_lesson, first_question, 1))
    or exists (select 1 from public.lesson_question_answers where question_id = first_question) then
    raise exception 'Cross-owner or cross-lesson answer access';
  end if;
  select * into result from public.answer_lesson_question(owner_a, first_lesson, first_question, 0);
  if result.selected_index is distinct from 0 or result.correct_index is distinct from 1 then raise exception 'Server grading failed'; end if;
  select * into result from public.answer_lesson_question(owner_a, first_lesson, first_question, 1);
  if result.selected_index is distinct from 0 then raise exception 'A retry overwrote the first answer'; end if;

  update public.lessons set expires_at = now() - interval '1 second' where id = second_lesson;
  if public.complete_lesson(owner_b, second_lesson, lesson, questions, 'fixture-model', 5, 7, 12) then raise exception 'Expired write accepted'; end if;
  select * into result from public.reserve_lesson(owner_b, repeat('a', 64), 1, null);
  if not result.is_new or result.lesson_id is not distinct from second_lesson
    or (select state.failure from public.lessons state where id = second_lesson) is distinct from 'timed_out' then
    raise exception 'Expired generation did not release its reservation';
  end if;

  insert into public.lessons (owner_id, source_hash, generation_version, status, failure)
  values (owner_a, repeat('b', 64), 1, 'failed', 'invalid_output'), (owner_a, repeat('c', 64), 1, 'failed', 'unavailable');
  select * into result from public.reserve_lesson(owner_a, repeat('d', 64), 1, null);
  if result.refusal is distinct from 'daily_limit' then raise exception 'Player daily limit failed'; end if;
  insert into public.lessons (owner_id, source_hash, generation_version, status, failure)
    select owner_b, lpad(to_hex(n), 64, '0'), 1, 'failed', 'unavailable' from generate_series(1, 30) as n;
  select * into result from public.reserve_lesson(owner_c, repeat('a', 64), 1, null);
  if result.refusal is distinct from 'daily_limit' then raise exception 'App daily limit failed'; end if;
  raise notice 'ScrollSensei lesson permission checks passed';
end;
$$;

rollback;
