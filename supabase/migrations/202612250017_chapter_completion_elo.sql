begin;

-- One receipt per player and source. It survives a deleted lesson, so remaking a chapter cannot earn again.
create table public.chapter_completions (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source_hash text not null,
  lesson_id uuid references public.lessons(id) on delete set null,
  earned_elo integer not null check (earned_elo >= 0),
  previous_elo integer not null check (previous_elo >= 0),
  completed_at timestamptz not null default now(),
  primary key (owner_id, source_hash)
);
create index chapter_completions_lesson_idx on public.chapter_completions (lesson_id);

alter table public.chapter_completions enable row level security;
revoke all on public.chapter_completions from public, anon, authenticated, service_role;
grant select on public.chapter_completions to service_role;

-- Chapters finished before this migration keep their history and earn nothing, including through a remade copy.
insert into public.chapter_completions (owner_id, source_hash, lesson_id, earned_elo, previous_elo)
select distinct on (lesson.owner_id, lesson.source_hash) lesson.owner_id, lesson.source_hash, lesson.id, 0, profile.elo
from public.lessons lesson
join public.profiles profile on profile.id = lesson.owner_id
where (select count(*) from public.lesson_questions question
  join public.lesson_question_answers answer on answer.question_id = question.id
  where question.lesson_id = lesson.id) = 5
order by lesson.owner_id, lesson.source_hash, lesson.id;

-- Same daily goal rules as migration 011, plus the chapter reward.
create or replace function public.record_practice_completion()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  lesson public.lessons%rowtype;
  chapter_elo constant integer := 25;
  current_elo integer;
begin
  select l.* into strict lesson from public.lessons l join public.lesson_questions q on q.lesson_id = l.id
    where q.id = new.question_id;
  if (select count(*) from public.lesson_question_answers a join public.lesson_questions q on q.id = a.question_id
      where q.lesson_id = lesson.id) <> 5 then
    return new;
  end if;

  -- Normal practice writes already own this lock. Serialize any privileged writer too.
  select elo into strict current_elo from public.profiles where id = lesson.owner_id for no key update;

  -- The receipt and the Elo share the transaction of the fifth answer, so a retry cannot pay twice.
  insert into public.chapter_completions (owner_id, source_hash, lesson_id, earned_elo, previous_elo)
    values (lesson.owner_id, lesson.source_hash, lesson.id, chapter_elo, current_elo)
    on conflict (owner_id, source_hash) do nothing;
  if found then
    update public.profiles set elo = elo + chapter_elo where id = lesson.owner_id;
  end if;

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

revoke all on function public.record_practice_completion() from public, anon, authenticated, service_role;

commit;
