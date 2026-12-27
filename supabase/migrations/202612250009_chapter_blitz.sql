begin;

create table public.chapter_blitz_attempts (
  lesson_id uuid primary key references public.lessons(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source_hash text not null,
  started_at timestamptz not null,
  deadline_at timestamptz not null,
  selections jsonb not null default '{}'::jsonb,
  finished_at timestamptz,
  correct integer check (correct between 0 and 5),
  remaining_seconds integer check (remaining_seconds between 0 and 60),
  unique (owner_id, source_hash),
  check (deadline_at = started_at + interval '60 seconds'),
  check ((finished_at is null and correct is null and remaining_seconds is null)
    or (finished_at between started_at and deadline_at and correct is not null and remaining_seconds is not null))
);

create index chapter_blitz_active_idx on public.chapter_blitz_attempts (owner_id, deadline_at)
  where finished_at is null;

alter table public.chapter_blitz_attempts enable row level security;
revoke all on public.chapter_blitz_attempts from public, anon, authenticated, service_role;

-- All answer-revealing and timed operations acquire the same player lock first.
create or replace function public.answer_lesson_question(p_owner_id uuid, p_lesson_id uuid, p_question_id uuid, p_choice_index integer)
returns table (selected_index integer, correct_index integer, explanation text)
language plpgsql security definer
set search_path = ''
as $$
declare
  source text;
begin
  perform 1 from public.profiles where id = p_owner_id for no key update;
  if not found then return; end if;

  select lesson.source_hash into source from public.lessons lesson
    where lesson.id = p_lesson_id and lesson.owner_id = p_owner_id and lesson.status = 'completed';
  if not found then return; end if;

  if exists (select 1 from public.chapter_blitz_attempts attempt
    where attempt.owner_id = p_owner_id and attempt.source_hash = source
      and attempt.finished_at is null and attempt.deadline_at > clock_timestamp()) then
    raise sqlstate 'PT409' using message = 'Finish Chapter Blitz before checking practice answers.';
  end if;

  insert into public.lesson_question_answers (question_id, selected_index)
    select question.id, p_choice_index from public.lesson_questions question
    where question.id = p_question_id and question.lesson_id = p_lesson_id
    on conflict (question_id) do nothing;

  return query select answer.selected_index, question.correct_index, question.explanation
    from public.lesson_question_answers answer join public.lesson_questions question on question.id = answer.question_id
    where question.id = p_question_id and question.lesson_id = p_lesson_id;
end;
$$;

create function public.chapter_blitz(p_owner_id uuid, p_lesson_id uuid, p_action text,
  p_question_id uuid default null, p_choice_index integer default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  source text;
  attempt public.chapter_blitz_attempts%rowtype;
  observed_at timestamptz;
  result jsonb;
  review jsonb;
  answered_count integer;
begin
  if p_action is null or p_action not in ('status', 'start', 'save', 'finish') then
    raise sqlstate 'PT422' using message = 'Invalid Chapter Blitz action.';
  end if;
  perform 1 from public.profiles where id = p_owner_id for no key update;
  if not found then return null; end if;

  select lesson.source_hash into source from public.lessons lesson
    where lesson.id = p_lesson_id and lesson.owner_id = p_owner_id and lesson.status = 'completed';
  if not found then return null; end if;

  observed_at := clock_timestamp();
  select * into attempt from public.chapter_blitz_attempts where owner_id = p_owner_id and source_hash = source;
  if found and attempt.lesson_id <> p_lesson_id then
    return jsonb_build_object('state', 'ineligible', 'reason', 'already_attempted');
  elsif not found then
    if exists (
      select 1 from public.lessons lesson
      join public.lesson_questions question on question.lesson_id = lesson.id
      join public.lesson_question_answers answer on answer.question_id = question.id
      where lesson.owner_id = p_owner_id and lesson.source_hash = source
    ) then
      return jsonb_build_object('state', 'ineligible', 'reason', 'practice_revealed');
    end if;
    if (select count(*) from public.lesson_questions where lesson_id = p_lesson_id) <> 5 then
      return jsonb_build_object('state', 'ineligible', 'reason', 'missing_questions');
    end if;
    if p_action <> 'start' then return jsonb_build_object('state', 'ready'); end if;
    if exists (
      select 1 from public.chapter_blitz_attempts
      where owner_id = p_owner_id and finished_at is null and deadline_at > observed_at
    ) then
      raise sqlstate 'PT409' using message = 'You already have a Chapter Blitz in progress.';
    end if;

    observed_at := clock_timestamp();
    insert into public.chapter_blitz_attempts (lesson_id, owner_id, source_hash, started_at, deadline_at)
      values (p_lesson_id, p_owner_id, source, observed_at, observed_at + interval '60 seconds')
      returning * into attempt;
  end if;

  if attempt.finished_at is null then
    if p_action = 'save' and observed_at < attempt.deadline_at then
      if p_choice_index is null or p_choice_index not between 0 and 3 or not exists (
        select 1 from public.lesson_questions where id = p_question_id and lesson_id = p_lesson_id
      ) then
        raise sqlstate 'PT422' using message = 'Choose an answer from this lesson.';
      end if;
      -- Each question accepts its first server-confirmed selection, including across tabs.
      if not attempt.selections ? p_question_id::text then
        update public.chapter_blitz_attempts
          set selections = selections || jsonb_build_object(p_question_id::text, p_choice_index)
          where lesson_id = p_lesson_id returning * into attempt;
      end if;
    end if;

    select count(*) into answered_count from jsonb_object_keys(attempt.selections);
    if observed_at >= attempt.deadline_at or (p_action = 'finish' and answered_count = 5) then
      update public.chapter_blitz_attempts set
        finished_at = least(observed_at, attempt.deadline_at),
        remaining_seconds = floor(extract(epoch from greatest(attempt.deadline_at - observed_at, interval '0'))),
        correct = (select count(*) from public.lesson_questions question where question.lesson_id = p_lesson_id
          and (attempt.selections ->> question.id::text)::integer = question.correct_index)
        where lesson_id = p_lesson_id returning * into attempt;
    end if;
  end if;

  result := jsonb_build_object('state', case when attempt.finished_at is null then 'active' else 'finished' end,
    'selections', attempt.selections, 'deadline', attempt.deadline_at, 'serverTime', clock_timestamp());
  if attempt.finished_at is null then return result; end if;
  select jsonb_object_agg(id, jsonb_build_object('correctIndex', correct_index, 'explanation', explanation)) into review
    from public.lesson_questions where lesson_id = p_lesson_id;
  return result || jsonb_build_object('review', review, 'correct', attempt.correct,
    'remainingSeconds', attempt.remaining_seconds, 'timedOut', attempt.finished_at = attempt.deadline_at);
end;
$$;

revoke all on function public.chapter_blitz(uuid, uuid, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.chapter_blitz(uuid, uuid, text, uuid, integer) to service_role;

commit;
