begin;

select set_config('qa.blitz_owner', gen_random_uuid()::text, true);
select set_config('qa.blitz_other', gen_random_uuid()::text, true);
insert into auth.users (id, is_anonymous) values
  (current_setting('qa.blitz_owner')::uuid, true), (current_setting('qa.blitz_other')::uuid, true);
insert into public.profiles (id, nickname) values
  (current_setting('qa.blitz_owner')::uuid, 'Blitz SQL fixture'), (current_setting('qa.blitz_other')::uuid, 'Other fixture');

insert into public.lessons (owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
select current_setting('qa.blitz_owner')::uuid, repeat(source, 64), version,
  'completed', 'Blitz SQL fixture', source, '[{}, {}, {}, {}]', array['A','B','C'], 'Read.', 'test'
from (values ('a',1), ('a',2), ('b',1), ('c',1)) as fixtures(source,version);

insert into public.lesson_questions (lesson_id, position, prompt, choices, correct_index, difficulty, explanation)
select id, position, 'Question?', array['One','Two','Three','Four'], 0, 'easy', 'Explanation.'
from public.lessons cross join generate_series(1,5) as position
where owner_id = current_setting('qa.blitz_owner')::uuid;

select set_config('qa.blitz_main', id::text, true) from public.lessons
  where owner_id = current_setting('qa.blitz_owner')::uuid and topic = 'a' and generation_version = 1;
select set_config('qa.blitz_version', id::text, true) from public.lessons
  where owner_id = current_setting('qa.blitz_owner')::uuid and topic = 'a' and generation_version = 2;
select set_config('qa.blitz_practice', id::text, true) from public.lessons
  where owner_id = current_setting('qa.blitz_owner')::uuid and topic = 'b';
select set_config('qa.blitz_expiry', id::text, true) from public.lessons
  where owner_id = current_setting('qa.blitz_owner')::uuid and topic = 'c';

set local role authenticated;
do $$
begin
  if has_function_privilege(current_user, 'public.chapter_blitz(uuid,uuid,text,uuid,integer)', 'EXECUTE')
    or has_table_privilege(current_user, 'public.chapter_blitz_attempts', 'SELECT,INSERT,UPDATE,DELETE')
    or has_function_privilege('anon', 'public.chapter_blitz(uuid,uuid,text,uuid,integer)', 'EXECUTE') then
    raise exception 'Blitz privileges escaped the server role';
  end if;
end;
$$;

set local role service_role;
do $$
declare
  owner_id uuid := current_setting('qa.blitz_owner')::uuid;
  lesson uuid := current_setting('qa.blitz_main')::uuid;
  version uuid := current_setting('qa.blitz_version')::uuid;
  practice uuid := current_setting('qa.blitz_practice')::uuid;
  expiry uuid := current_setting('qa.blitz_expiry')::uuid;
  question uuid;
  opening jsonb;
  result jsonb;
begin
  if public.chapter_blitz(current_setting('qa.blitz_other')::uuid, lesson, 'start') is not null then
    raise exception 'Another owner could start the attempt';
  end if;
  select id into question from public.lesson_questions where lesson_id = practice and position = 1;
  perform public.answer_lesson_question(owner_id, practice, question, 1);
  if public.chapter_blitz(owner_id, practice, 'start')->>'reason' is distinct from 'practice_revealed' then
    raise exception 'Previously revealed practice answers must disqualify reward play';
  end if;

  opening := public.chapter_blitz(owner_id, lesson, 'start');
  result := public.chapter_blitz(owner_id, lesson, 'start');
  if opening->>'state' is distinct from 'active' or result->>'deadline' is distinct from opening->>'deadline'
    or result ? 'review' or result ? 'correct' then
    raise exception 'Start must be resumable and withhold the answer key';
  end if;
  if public.chapter_blitz(owner_id, version, 'start')->>'reason' is distinct from 'already_attempted' then
    raise exception 'Regenerated chapters must not allow another attempt';
  end if;
  begin
    perform public.chapter_blitz(owner_id, expiry, 'start');
    raise exception 'Second active Blitz was allowed';
  exception when sqlstate 'PT409' then null;
  end;
  select id into question from public.lesson_questions where lesson_id = version and position = 1;
  begin
    perform public.answer_lesson_question(owner_id, version, question, 0);
    raise exception 'Practice exposed an active chapter’s answer';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.chapter_blitz(owner_id, lesson, 'save', question, 0);
    raise exception 'A foreign question was accepted';
  exception when sqlstate 'PT422' then null;
  end;
  if public.chapter_blitz(owner_id, lesson, 'finish') ? 'review' then
    raise exception 'Unfinished Blitz revealed explanations';
  end if;

  for question in select id from public.lesson_questions where lesson_id = lesson order by position loop
    result := public.chapter_blitz(owner_id, lesson, 'save', question, 0);
    if result ? 'review' or result #>> array['selections', question::text] is distinct from '0' then
      raise exception 'Save must return the locked choice without feedback';
    end if;
    result := public.chapter_blitz(owner_id, lesson, 'save', question, 1);
    if result #>> array['selections', question::text] is distinct from '0' then
      raise exception 'A retry changed an already locked answer';
    end if;
  end loop;
  result := public.chapter_blitz(owner_id, lesson, 'finish');
  if result->>'correct' is distinct from '5' or result->>'timedOut' is distinct from 'false'
    or result #>> array['review', question::text, 'explanation'] is distinct from 'Explanation.'
    or public.chapter_blitz(owner_id, lesson, 'start')->>'state' is distinct from 'finished' then
    raise exception 'Completed result must be graded and irrevocable';
  end if;
  perform public.chapter_blitz(owner_id, expiry, 'start');
end;
$$;

reset role;
update public.chapter_blitz_attempts set started_at = now() - interval '61 seconds', deadline_at = now() - interval '1 second'
  where lesson_id = current_setting('qa.blitz_expiry')::uuid;

set local role service_role;
do $$
declare
  lesson uuid := current_setting('qa.blitz_expiry')::uuid;
  result jsonb;
begin
  result := public.chapter_blitz(current_setting('qa.blitz_owner')::uuid, lesson, 'save',
    (select id from public.lesson_questions where lesson_id = lesson and position=1), 0);
  if result->>'timedOut' is distinct from 'true' or result->>'correct' is distinct from '0'
    or result->>'remainingSeconds' is distinct from '0' or result->'selections' is distinct from '{}'::jsonb
    or result->'review' is null then
    raise exception 'Deadline failed to reject a late answer and finalize the saved result';
  end if;
end;
$$;

rollback;
