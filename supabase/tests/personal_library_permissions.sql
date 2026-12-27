begin;

select set_config('scrollsensei_test.library_owner', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.library_other', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.library_owner')::uuid, true),
  (current_setting('scrollsensei_test.library_other')::uuid, true);
insert into public.profiles (id, nickname)
  select id, 'Library fixture' from auth.users where id in (
    current_setting('scrollsensei_test.library_owner')::uuid, current_setting('scrollsensei_test.library_other')::uuid
  );
insert into public.document_jobs (owner_id, file_hash, language, original_name)
  values (current_setting('scrollsensei_test.library_owner')::uuid, repeat('b', 64), 'en-IN', 'Study.pdf');
insert into public.lessons (owner_id, document_job_id, source_hash, generation_version, status, title, topic,
    narration, takeaways, practical_action, provider_model, read_at)
  select owner_id, id, repeat('c', 64), 1, 'completed', 'Library lesson', 'Test',
    '[{}, {}, {}, {}]', array['One', 'Two', 'Three'], 'Read.', 'test', now()
  from public.document_jobs where owner_id = current_setting('scrollsensei_test.library_owner')::uuid;
insert into public.lesson_questions (lesson_id, position, prompt, choices, correct_index, difficulty, explanation)
  select id, 1, 'Question?', array['One','Two','Three','Four'], 0, 'easy', 'Explanation.'
  from public.lessons where owner_id = current_setting('scrollsensei_test.library_owner')::uuid;
insert into public.lesson_question_answers (question_id, selected_index)
  select q.id, 0 from public.lesson_questions q join public.lessons l on l.id = q.lesson_id
  where l.owner_id = current_setting('scrollsensei_test.library_owner')::uuid;

set local role authenticated;
do $$
begin
  if has_function_privilege(current_user, 'public.get_player_library(uuid)', 'EXECUTE')
    or has_column_privilege(current_user, 'public.lessons', 'read_at', 'UPDATE') then
    raise exception 'Library privileges escaped the server role';
  end if;
end;
$$;

set local role service_role;
do $$
declare
  own jsonb := public.get_player_library(current_setting('scrollsensei_test.library_owner')::uuid);
  foreign_library jsonb := public.get_player_library(current_setting('scrollsensei_test.library_other')::uuid);
begin
  if own #>> '{books,0,original_name}' <> 'Study.pdf'
    or own #>> '{lessons,0,answered}' <> '1'
    or own #>> '{lessons,0,read_at}' is null
    or own #>> '{lessons,0,document_job_id}' is distinct from own #>> '{books,0,id}'
    or own #> '{lessons,0}' ? 'correct_index'
    or own #> '{books,0}' ? 'extracted_text'
    or foreign_library <> '{"books":[],"lessons":[]}'::jsonb then
    raise exception 'Library scope, progress or response fields are invalid';
  end if;
end;
$$;
reset role;
do $$
begin
  if not exists(select 1 from storage.buckets where id='reading-pdfs' and public=false
    and file_size_limit=4194304 and allowed_mime_types=array['application/pdf']) then
    raise exception 'Personal PDF bucket must remain private and bounded';
  end if;
end;
$$;

rollback;
