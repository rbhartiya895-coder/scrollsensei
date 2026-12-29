begin;

select set_config('qa.chapter_owner', gen_random_uuid()::text, true);
select set_config('qa.chapter_other', gen_random_uuid()::text, true);
insert into auth.users (id, is_anonymous) values
  (current_setting('qa.chapter_owner')::uuid, true), (current_setting('qa.chapter_other')::uuid, true);
insert into public.profiles (id, nickname) values
  (current_setting('qa.chapter_owner')::uuid, 'Chapter SQL fixture'), (current_setting('qa.chapter_other')::uuid, 'Other chapter fixture');

do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    if has_table_privilege(role_name, 'public.chapter_completions', 'INSERT, UPDATE, DELETE, TRUNCATE')
      or has_function_privilege(role_name, 'public.record_practice_completion()', 'EXECUTE') then
      raise exception '% can forge a chapter reward', role_name;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.chapter_completions', 'SELECT')
    or has_table_privilege('authenticated', 'public.chapter_completions', 'SELECT')
    or not has_table_privilege('service_role', 'public.chapter_completions', 'SELECT')
    or not (select relrowsecurity from pg_class where oid = 'public.chapter_completions'::regclass) then
    raise exception 'Chapter receipts must be readable by the server only';
  end if;
end;
$$;

-- Owner: chapter a twice (a remade copy), chapter b. Other: chapter a.
insert into public.lessons (owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
select fixture.owner::uuid, fixture.source, fixture.version, 'completed', 'Chapter SQL fixture', 'Test',
  '[{}, {}, {}, {}]', array['A','B','C'], 'Read.', 'test'
from (values
  (current_setting('qa.chapter_owner'), repeat('a',64), 1), (current_setting('qa.chapter_owner'), repeat('a',64), 2),
  (current_setting('qa.chapter_owner'), repeat('b',64), 1), (current_setting('qa.chapter_other'), repeat('a',64), 1)
) as fixture(owner, source, version);

insert into public.lesson_questions (lesson_id, position, prompt, choices, correct_index, difficulty, explanation)
select id, position, 'Question?', array['One','Two','Three','Four'], 0, 'easy', 'Explanation.'
from public.lessons cross join generate_series(1,5) as position
where owner_id in (current_setting('qa.chapter_owner')::uuid, current_setting('qa.chapter_other')::uuid);

create function pg_temp.practise(actor uuid, source text, version integer, upto integer, choice integer) returns integer
language plpgsql as $$
declare
  question record;
begin
  for question in select q.id, q.lesson_id from public.lesson_questions q join public.lessons l on l.id = q.lesson_id
    where l.owner_id = actor and l.source_hash = source and l.generation_version = version and q.position <= upto order by q.position loop
    perform public.answer_lesson_question(actor, question.lesson_id, question.id, choice);
  end loop;
  return (select elo from public.profiles where id = actor);
end;
$$;

do $$
declare
  player uuid := current_setting('qa.chapter_owner')::uuid;
  other uuid := current_setting('qa.chapter_other')::uuid;
  receipt public.chapter_completions%rowtype;
  chapter uuid;
  question record;
begin
  if pg_temp.practise(player, repeat('a',64), 1, 4, 0) <> 0 then raise exception 'Four answers must not earn Elo'; end if;
  if pg_temp.practise(player, repeat('a',64), 1, 5, 1) <> 25 then raise exception 'The fifth answer must earn 25 Elo, right or wrong'; end if;
  if pg_temp.practise(player, repeat('a',64), 1, 5, 0) <> 25 then raise exception 'A retry earned again'; end if;
  if pg_temp.practise(player, repeat('a',64), 2, 5, 0) <> 25 then raise exception 'A remade copy earned again'; end if;
  select * into strict receipt from public.chapter_completions where owner_id = player;
  if receipt.earned_elo <> 25 or receipt.previous_elo <> 0 then raise exception 'Receipt does not match the reward'; end if;

  -- Deleting a lesson keeps its receipt.
  delete from public.lessons where owner_id = player and source_hash = repeat('a',64);
  if (select count(*) from public.chapter_completions where owner_id = player and lesson_id is null) <> 1 then
    raise exception 'Deleting a lesson must keep the receipt';
  end if;

  -- A finished Blitz still leaves the chapter reward, and does not count the day twice.
  select id into strict chapter from public.lessons where owner_id = player and source_hash = repeat('b',64);
  perform public.chapter_blitz(player, chapter, 'start');
  for question in select id from public.lesson_questions where lesson_id = chapter loop
    perform public.chapter_blitz(player, chapter, 'save', question.id, 1);
  end loop;
  perform public.chapter_blitz(player, chapter, 'finish');
  if (select elo from public.profiles where id = player) <> 25 then raise exception 'An all-wrong Blitz must earn nothing'; end if;
  if pg_temp.practise(player, repeat('b',64), 1, 5, 0) <> 50 then raise exception 'A second chapter must earn 25 Elo'; end if;
  if (select streak_days from public.profiles where id = player) <> 1 then raise exception 'One day counted twice'; end if;

  if (select elo from public.profiles where id = other) <> 0
    or pg_temp.practise(other, repeat('a',64), 1, 5, 0) <> 25 then
    raise exception 'Owner isolation failed';
  end if;
end;
$$;

rollback;
