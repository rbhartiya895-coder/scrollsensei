begin;

alter table public.profiles
  add column last_learning_date date,
  add column perfect_blitz boolean not null default false;

update public.profiles set last_learning_date = last_blitz_date where last_blitz_date is not null;

create function public.record_learning_day(p_owner_id uuid, p_day date, p_blitz boolean, p_perfect boolean)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  player public.profiles%rowtype;
  last_day date;
  missed integer;
begin
  select * into strict player from public.profiles where id = p_owner_id for no key update;
  last_day := coalesce(player.last_learning_date, player.last_blitz_date);

  if last_day is null or p_day > last_day then
    missed := coalesce(p_day - last_day - 1, 0);
    if missed > player.streak_shields then
      player.streak_days := 1;
    else
      player.streak_days := player.streak_days + 1;
      player.streak_shields := player.streak_shields - missed;
    end if;
    if player.streak_days % 7 = 0 and player.streak_shields < 2 then
      player.streak_shields := player.streak_shields + 1;
    end if;
    player.longest_streak := greatest(player.longest_streak, player.streak_days);
    player.last_learning_date := p_day;
  end if;

  if p_blitz then
    player.last_blitz_date := greatest(player.last_blitz_date, p_day);
    player.perfect_blitz := player.perfect_blitz or p_perfect;
  end if;

  update public.profiles set streak_days = player.streak_days, longest_streak = player.longest_streak,
    streak_shields = player.streak_shields, last_learning_date = player.last_learning_date,
    last_blitz_date = player.last_blitz_date, perfect_blitz = player.perfect_blitz
    where id = p_owner_id;

  return case when p_day < last_day then 0 else player.streak_days end;
end;
$$;

create or replace function public.blitz_streak_multiplier(
  p_owner_id uuid, p_finished_at timestamptz, p_completed boolean, p_perfect boolean)
returns numeric
language plpgsql
set search_path = ''
as $$
declare
  learning_day date := (p_finished_at at time zone 'Asia/Kolkata')::date;
  streak integer;
begin
  if p_completed then
    streak := public.record_learning_day(p_owner_id, learning_day, true, p_perfect);
  else
    -- A timeout earns grading for saved answers without counting as a completed activity.
    select case when learning_day - coalesce(last_learning_date, last_blitz_date) between 0 and streak_shields + 1
      then streak_days else 0 end into strict streak
      from public.profiles where id = p_owner_id;
  end if;
  return 1 + least(streak * 0.05, 0.50);
end;
$$;

create function public.record_practice_completion()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  lesson public.lessons%rowtype;
begin
  select l.* into strict lesson from public.lessons l join public.lesson_questions q on q.lesson_id = l.id
    where q.id = new.question_id;
  if (select count(*) from public.lesson_question_answers a join public.lesson_questions q on q.id = a.question_id
      where q.lesson_id = lesson.id) <> 5 then
    return new;
  end if;

  -- Normal practice writes already own this lock. Serialize any privileged writer too.
  perform 1 from public.profiles where id = lesson.owner_id for no key update;
  if exists (
    select 1 from public.chapter_blitz_attempts
    where owner_id = lesson.owner_id and source_hash = lesson.source_hash and finished_at < deadline_at
  ) or exists (
    select 1 from public.lessons other
    join public.lesson_questions q on q.lesson_id = other.id
    join public.lesson_question_answers a on a.question_id = q.id
    where other.owner_id = lesson.owner_id and other.source_hash = lesson.source_hash and other.id <> lesson.id
    group by other.id having count(*) = 5
  ) then
    return new;
  end if;

  perform public.record_learning_day(lesson.owner_id, (clock_timestamp() at time zone 'Asia/Kolkata')::date, false, false);
  return new;
end;
$$;

create trigger practice_daily_progress
after insert on public.lesson_question_answers
for each row execute function public.record_practice_completion();

revoke all on function public.record_learning_day(uuid, date, boolean, boolean),
  public.record_practice_completion() from public, anon, authenticated, service_role;

commit;
