begin;

select set_config('qa.elo_owner', gen_random_uuid()::text, true);
insert into auth.users (id, is_anonymous) values (current_setting('qa.elo_owner')::uuid, true);
insert into public.profiles (id, nickname, elo, streak_days, longest_streak, last_blitz_date)
  values (current_setting('qa.elo_owner')::uuid, 'Elo SQL fixture', 149, 12, 12, (now() at time zone 'Asia/Kolkata')::date);

insert into public.lessons (owner_id, source_hash, generation_version, status, title, topic,
  narration, takeaways, practical_action, provider_model)
select current_setting('qa.elo_owner')::uuid, repeat(source, 64), 1,
  'completed', 'Elo SQL fixture', source, '[{}, {}, {}, {}]', array['A','B','C'], 'Read.', 'test'
from (values ('a'), ('b'), ('c')) as fixtures(source);

insert into public.chapter_blitz_attempts (lesson_id, owner_id, source_hash, started_at, deadline_at)
select id, owner_id, source_hash, now(), now() + interval '60 seconds'
from public.lessons where owner_id = current_setting('qa.elo_owner')::uuid;

set local role authenticated;
do $$
begin
  if has_column_privilege(current_user, 'public.profiles', 'elo', 'UPDATE')
    or has_function_privilege(current_user, 'public.apply_chapter_blitz_reward()', 'EXECUTE')
    or has_function_privilege('service_role', 'public.chapter_blitz_attempt(uuid,uuid,text,uuid,integer)', 'EXECUTE') then
    raise exception 'An unauthorized role can write Elo or access internal reward operations';
  end if;
end;
$$;
reset role;

do $$
declare
  owner_id uuid := current_setting('qa.elo_owner')::uuid;
  lesson uuid;
  reward jsonb;
begin
  select id into strict lesson from public.lessons l where l.owner_id = current_setting('qa.elo_owner')::uuid and topic = 'a';
  update public.chapter_blitz_attempts set finished_at = started_at + interval '30 seconds',
    remaining_seconds = 30, correct = 5 where lesson_id = lesson returning chapter_blitz_attempts.reward into reward;
  if reward->>'basePoints' <> '100' or reward->>'speedBonus' <> '30' or reward->>'perfectBonus' <> '25'
    or (reward->>'multiplier')::numeric <> 1.50 or reward->>'earnedElo' <> '233'
    or reward->>'previousElo' <> '149' or reward->>'totalElo' <> '382' then
    raise exception 'Perfect Blitz scoring, multiplier cap or rounding failed: %', reward;
  end if;
  if public.chapter_blitz(owner_id, lesson, 'finish')->'reward' is distinct from reward
    or (select elo from public.profiles where id = owner_id) <> 382 then
    raise exception 'Finish retry must return the same receipt and preserve total Elo';
  end if;
  update public.profiles set selected_theme = 'ink-manga' where id = owner_id;
  begin
    update public.profiles set selected_theme = 'shadow-hunter' where id = owner_id;
    raise exception 'An unearned theme was saved';
  exception when check_violation then null;
  end;
  select id into strict lesson from public.lessons l where l.owner_id = current_setting('qa.elo_owner')::uuid and topic = 'b';
  update public.chapter_blitz_attempts set finished_at = started_at + interval '20 seconds',
    remaining_seconds = 40, correct = 2 where lesson_id = lesson returning chapter_blitz_attempts.reward into reward;
  if reward->>'speedBonus' <> '0' or reward->>'perfectBonus' <> '0' or reward->>'earnedElo' <> '60' then
    raise exception 'Bonus was applied below the allowed threshold';
  end if;
  select id into strict lesson from public.lessons l where l.owner_id = current_setting('qa.elo_owner')::uuid and topic = 'c';
  update public.chapter_blitz_attempts set finished_at = started_at + interval '20 seconds',
    remaining_seconds = 40, correct = 3 where lesson_id = lesson returning chapter_blitz_attempts.reward into reward;
  if reward->>'speedBonus' <> '40' or reward->>'perfectBonus' <> '0' or reward->>'earnedElo' <> '150' then
    raise exception 'Speed scoring failed on the three-correct boundary';
  end if;
end;
$$;

rollback;
