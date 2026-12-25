begin;

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  document_job_id uuid references public.document_jobs(id) on delete set null,
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  generation_version integer not null check (generation_version > 0),
  status text not null default 'generating' check (status in ('generating', 'completed', 'failed')),
  failure text check (failure in ('insufficient_source', 'invalid_output', 'unavailable', 'timed_out')),
  title text check (char_length(title) between 1 and 100),
  topic text check (char_length(topic) between 1 and 100),
  narration jsonb check (jsonb_typeof(narration) = 'array' and jsonb_array_length(narration) between 4 and 6),
  takeaways text[] check (cardinality(takeaways) = 3 and array_position(takeaways, null) is null),
  practical_action text check (char_length(practical_action) between 1 and 320),
  provider_model text,
  prompt_tokens integer check (prompt_tokens >= 0),
  completion_tokens integer check (completion_tokens >= 0),
  total_tokens integer check (total_tokens >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  check ((status = 'failed') = (failure is not null)),
  check ((status = 'completed') = (title is not null and topic is not null and narration is not null
    and takeaways is not null and practical_action is not null and provider_model is not null))
);

create unique index lessons_reserved_source_idx on public.lessons (owner_id, source_hash, generation_version)
  where status in ('generating', 'completed');
create unique index lessons_one_active_idx on public.lessons (owner_id) where status = 'generating';
create index lessons_owner_recent_idx on public.lessons (owner_id, created_at desc);
create index lessons_recent_idx on public.lessons (created_at);

create table public.lesson_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  position integer not null check (position between 1 and 5),
  prompt text not null check (char_length(prompt) between 1 and 280),
  choices text[] not null check (cardinality(choices) = 4 and array_position(choices, null) is null),
  correct_index integer not null check (correct_index between 0 and 3),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  explanation text not null check (char_length(explanation) between 1 and 280),
  unique (lesson_id, position)
);

create table public.lesson_question_answers (
  question_id uuid primary key references public.lesson_questions(id) on delete cascade,
  selected_index integer not null check (selected_index between 0 and 3),
  submitted_at timestamptz not null default now()
);

alter table public.lessons enable row level security;
alter table public.lesson_questions enable row level security;
alter table public.lesson_question_answers enable row level security;
revoke all on table public.lessons, public.lesson_questions, public.lesson_question_answers
  from public, anon, authenticated;
grant select, insert, update on table public.lessons to service_role;
grant select, insert on table public.lesson_questions, public.lesson_question_answers to service_role;

create function public.reserve_lesson(p_owner_id uuid, p_source_hash text, p_version integer, p_document_id uuid)
returns table (lesson_id uuid, is_new boolean, refusal text)
language plpgsql
set search_path = ''
as $$
declare
  existing_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(318715, 2);

  if not exists (select 1 from public.profiles where id = p_owner_id) then
    return query select null::uuid, false, 'profile_required'::text;
    return;
  end if;
  if p_document_id is not null and not exists (
    select 1 from public.document_jobs where id = p_document_id and owner_id = p_owner_id and status = 'completed'
  ) then
    return query select null::uuid, false, 'document_unavailable'::text;
    return;
  end if;

  update public.lessons set status = 'failed', failure = 'timed_out'
    where owner_id = p_owner_id and status = 'generating' and expires_at <= now();

  select id into existing_id from public.lessons where owner_id = p_owner_id and source_hash = p_source_hash
    and generation_version = p_version and status in ('generating', 'completed');
  if found then
    return query select existing_id, false, null::text;
    return;
  end if;
  if exists (select 1 from public.lessons where owner_id = p_owner_id and status = 'generating') then
    return query select null::uuid, false, 'active_lesson'::text;
    return;
  end if;
  if (select count(*) from public.lessons where owner_id = p_owner_id
      and created_at > now() - interval '24 hours') >= 3
    or (select count(*) from public.lessons where created_at > now() - interval '24 hours') >= 30 then
    return query select null::uuid, false, 'daily_limit'::text;
    return;
  end if;

  insert into public.lessons (owner_id, document_job_id, source_hash, generation_version)
    values (p_owner_id, p_document_id, p_source_hash, p_version) returning id into existing_id;
  return query select existing_id, true, null::text;
end;
$$;

create function public.complete_lesson(p_owner_id uuid, p_lesson_id uuid, p_lesson jsonb, p_questions jsonb,
  p_model text, p_prompt_tokens integer, p_completion_tokens integer, p_total_tokens integer)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if jsonb_array_length(p_questions) is distinct from 5 then
    raise exception 'A lesson requires five questions';
  end if;
  update public.lessons set status = 'completed', title = p_lesson->>'title', topic = p_lesson->>'topic',
    narration = p_lesson->'narration', takeaways = array(select jsonb_array_elements_text(p_lesson->'takeaways')),
    practical_action = p_lesson->>'practicalAction', provider_model = p_model,
    prompt_tokens = p_prompt_tokens, completion_tokens = p_completion_tokens, total_tokens = p_total_tokens
    where id = p_lesson_id and owner_id = p_owner_id and status = 'generating' and expires_at > now();
  if not found then return false; end if;

  insert into public.lesson_questions (lesson_id, position, prompt, choices, correct_index, difficulty, explanation)
    select p_lesson_id, question.position, question.data->>'prompt',
      array(select jsonb_array_elements_text(question.data->'choices')), (question.data->>'correctIndex')::integer,
      question.data->>'difficulty', question.data->>'explanation'
    from jsonb_array_elements(p_questions) with ordinality as question(data, position);
  return true;
end;
$$;

create function public.answer_lesson_question(p_owner_id uuid, p_lesson_id uuid, p_question_id uuid, p_choice_index integer)
returns table (selected_index integer, correct_index integer, explanation text)
language plpgsql
set search_path = ''
as $$
begin
  insert into public.lesson_question_answers (question_id, selected_index)
    select question.id, p_choice_index from public.lesson_questions question
    join public.lessons lesson on lesson.id = question.lesson_id
    where question.id = p_question_id and lesson.id = p_lesson_id
      and lesson.owner_id = p_owner_id and lesson.status = 'completed'
    on conflict (question_id) do nothing;

  return query select answer.selected_index, question.correct_index, question.explanation
    from public.lesson_question_answers answer join public.lesson_questions question on question.id = answer.question_id
    join public.lessons lesson on lesson.id = question.lesson_id
    where question.id = p_question_id and lesson.id = p_lesson_id
      and lesson.owner_id = p_owner_id and lesson.status = 'completed';
end;
$$;

revoke all on function public.reserve_lesson(uuid, text, integer, uuid),
  public.complete_lesson(uuid, uuid, jsonb, jsonb, text, integer, integer, integer),
  public.answer_lesson_question(uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_lesson(uuid, text, integer, uuid),
  public.complete_lesson(uuid, uuid, jsonb, jsonb, text, integer, integer, integer),
  public.answer_lesson_question(uuid, uuid, uuid, integer) to service_role;

commit;
