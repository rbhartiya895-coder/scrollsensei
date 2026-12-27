begin;

alter table public.chapter_blitz_attempts add column reward jsonb;

create function public.blitz_streak_multiplier(p_owner_id uuid, p_finished_at timestamptz, p_completed boolean, p_perfect boolean)
returns numeric
language sql
set search_path = ''
as $$
  select 1 + least(streak_days * 0.05, 0.50) from public.profiles where id = p_owner_id
$$;
revoke all on function public.blitz_streak_multiplier(uuid, timestamptz, boolean, boolean)
  from public, anon, authenticated, service_role;

create function public.apply_chapter_blitz_reward()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  previous_elo integer;
  base_points integer := new.correct * 20;
  speed_bonus integer := case when new.correct >= 3 then new.remaining_seconds else 0 end;
  perfect_bonus integer := case when new.correct = 5 then 25 else 0 end;
  multiplier numeric;
  gained integer;
  total integer;
begin
  select elo into strict previous_elo
    from public.profiles where id = new.owner_id for no key update;
  multiplier := public.blitz_streak_multiplier(new.owner_id, new.finished_at,
    new.finished_at < new.deadline_at, new.correct = 5);
  gained := round((base_points + speed_bonus + perfect_bonus) * multiplier);

  update public.profiles set elo = elo + gained where id = new.owner_id returning elo into total;
  new.reward := jsonb_build_object(
    'basePoints', base_points, 'speedBonus', speed_bonus, 'perfectBonus', perfect_bonus,
    'multiplier', multiplier, 'earnedElo', gained, 'previousElo', previous_elo, 'totalElo', total
  );
  return new;
end;
$$;
revoke all on function public.apply_chapter_blitz_reward() from public, anon, authenticated, service_role;

-- This transition, its immutable reward receipt and the Elo increment are one transaction.
create trigger chapter_blitz_reward
before update of finished_at on public.chapter_blitz_attempts
for each row when (old.finished_at is null and new.finished_at is not null)
execute function public.apply_chapter_blitz_reward();

alter function public.chapter_blitz(uuid, uuid, text, uuid, integer) rename to chapter_blitz_attempt;
revoke all on function public.chapter_blitz_attempt(uuid, uuid, text, uuid, integer)
  from public, anon, authenticated, service_role;

create function public.chapter_blitz(p_owner_id uuid, p_lesson_id uuid, p_action text,
  p_question_id uuid default null, p_choice_index integer default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  result jsonb := public.chapter_blitz_attempt(p_owner_id, p_lesson_id, p_action, p_question_id, p_choice_index);
  receipt jsonb;
begin
  if result->>'state' is distinct from 'finished' then return result; end if;
  select reward into receipt from public.chapter_blitz_attempts where owner_id = p_owner_id and lesson_id = p_lesson_id;
  return result || jsonb_build_object('reward', receipt);
end;
$$;

revoke all on function public.chapter_blitz(uuid, uuid, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.chapter_blitz(uuid, uuid, text, uuid, integer) to service_role;

commit;
