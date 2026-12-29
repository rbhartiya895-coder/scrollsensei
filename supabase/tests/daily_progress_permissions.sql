begin;

select set_config('qa.daily_owner', gen_random_uuid()::text, true);
select set_config('qa.daily_other', gen_random_uuid()::text, true);
insert into auth.users (id, is_anonymous) values
  (current_setting('qa.daily_owner')::uuid, true), (current_setting('qa.daily_other')::uuid, true);
insert into public.profiles (id, nickname) values
  (current_setting('qa.daily_owner')::uuid, 'Daily SQL fixture'), (current_setting('qa.daily_other')::uuid, 'Other daily fixture');

set local role authenticated;
do $$
begin
  if has_column_privilege(current_user, 'public.profiles', 'last_learning_date', 'UPDATE')
    or has_column_privilege(current_user, 'public.profiles', 'perfect_blitz', 'UPDATE')
    or has_function_privilege(current_user, 'public.record_learning_day(uuid,date,boolean,boolean)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.record_learning_day(uuid,date,boolean,boolean)', 'EXECUTE') then
    raise exception 'Daily progression can be forged outside the protected write path';
  end if;
end;
$$;
reset role;

do $$
declare
  owner_id uuid := current_setting('qa.daily_owner')::uuid;
  other_id uuid := current_setting('qa.daily_other')::uuid;
  multiplier numeric;
  player public.profiles%rowtype;
begin
  multiplier := public.blitz_streak_multiplier(owner_id, '2026-12-01 18:29:59+00', true, true);
  if multiplier <> 1.05 then raise exception 'A completed Blitz must credit the first activity day'; end if;
  perform public.blitz_streak_multiplier(owner_id, '2026-12-01 18:29:59.999+00', true, false);
  multiplier := public.blitz_streak_multiplier(owner_id, '2026-12-01 18:30:00+00', true, false);
  select * into player from public.profiles where id = owner_id;
  if multiplier <> 1.10 or player.last_learning_date <> date '2026-12-02'
    or player.streak_days <> 2 or not player.perfect_blitz then
    raise exception 'IST rollover, achievement or same-day deduplication failed';
  end if;

  -- Several consecutive days earn a shield exactly when the streak reaches seven.
  for day_offset in 3..7 loop
    perform public.record_learning_day(owner_id, make_date(2026,12,day_offset), false, false);
  end loop;
  perform public.record_learning_day(owner_id, '2026-12-07', false, false);
  select * into player from public.profiles where id = owner_id;
  if player.streak_days <> 7 or player.streak_shields <> 1 or player.longest_streak <> 7 then
    raise exception 'Seven credited days must earn one shield';
  end if;

  multiplier := public.blitz_streak_multiplier(owner_id, '2026-12-09 06:00:00+00', false, true);
  select * into player from public.profiles where id = owner_id;
  if multiplier <> 1.35 or player.last_learning_date <> date '2026-12-07' or player.streak_shields <> 1 then
    raise exception 'Timeout must respect a covered streak without consuming a shield or advancing the goal';
  end if;
  perform public.record_learning_day(owner_id, '2026-12-09', false, false);
  select * into player from public.profiles where id = owner_id;
  if player.streak_days <> 8 or player.streak_shields <> 0 or player.longest_streak <> 8 then
    raise exception 'The missed day should consume one shield and preserve the streak';
  end if;
  perform public.record_learning_day(owner_id, '2026-12-11', false, false);
  perform public.record_learning_day(owner_id, '2026-12-10', true, false);
  select * into player from public.profiles where id = owner_id;
  if player.streak_days <> 1 or player.longest_streak <> 8 or player.last_learning_date <> date '2026-12-11' then
    raise exception 'An uncovered gap or late event rewrote daily progress incorrectly';
  end if;
  update public.profiles set streak_days = 13, longest_streak = 13, streak_shields = 2 where id = owner_id;
  perform public.record_learning_day(owner_id, '2026-12-12', false, false);
  if (select streak_shields from public.profiles where id = owner_id) <> 2
    or (select streak_days from public.profiles where id = other_id) <> 0 then
    raise exception 'Shield cap or owner isolation failed';
  end if;
end;
$$;

insert into public.lessons (owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
select current_setting('qa.daily_other')::uuid, repeat('f',64), version,
  'completed', 'Daily SQL fixture', 'Test', '[{}, {}, {}, {}]', array['A','B','C'], 'Read.', 'test'
from generate_series(1,2) as version;

insert into public.lesson_questions (lesson_id, position, prompt, choices, correct_index, difficulty, explanation)
select id, position, 'Question?', array['One','Two','Three','Four'], 0, 'easy', 'Explanation.'
from public.lessons cross join generate_series(1,5) as position
where owner_id = current_setting('qa.daily_other')::uuid;

do $$
declare
  fixture_owner uuid := current_setting('qa.daily_other')::uuid;
  today date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  question record;
  player public.profiles%rowtype;
begin
  for question in select q.id, q.lesson_id from public.lesson_questions q join public.lessons l on q.lesson_id = l.id
    where l.owner_id = fixture_owner and l.generation_version = 1 and q.position < 5 order by q.position loop
    perform public.answer_lesson_question(fixture_owner, question.lesson_id, question.id, 0);
  end loop;
  if (select last_learning_date from public.profiles where id = fixture_owner) is not null then
    raise exception 'Partial practice completed the daily goal';
  end if;
  select q.id, q.lesson_id into strict question from public.lesson_questions q join public.lessons l on q.lesson_id = l.id
    where l.owner_id = fixture_owner and l.generation_version = 1 and q.position = 5;
  perform public.answer_lesson_question(fixture_owner, question.lesson_id, question.id, 0);
  select * into player from public.profiles where id = fixture_owner;
  if player.last_learning_date is distinct from today or player.streak_days <> 1 or player.elo <> 25 then
    raise exception 'Five practice answers must complete the goal and earn the chapter reward';
  end if;

  update public.profiles set last_learning_date = today - 1 where id = fixture_owner;
  perform public.answer_lesson_question(fixture_owner, question.lesson_id, question.id, 0);
  for question in select q.id, q.lesson_id from public.lesson_questions q join public.lessons l on q.lesson_id = l.id
    where l.owner_id = fixture_owner and l.generation_version = 2 loop
    perform public.answer_lesson_question(fixture_owner, question.lesson_id, question.id, 0);
  end loop;
  if (select last_learning_date from public.profiles where id = fixture_owner) is distinct from today - 1 then
    raise exception 'Practice retry or a regenerated copy farmed daily progress';
  end if;
end;
$$;

rollback;
