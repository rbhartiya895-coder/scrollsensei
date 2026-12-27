-- Run against a clean local database or a test project after both Sprint A migrations.
begin;

do $sprint_a_permissions$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  lesson_a uuid := gen_random_uuid();
  lesson_b uuid := gen_random_uuid();
  reservation record;
  first_id uuid;
  api_role text;
begin
  foreach api_role in array array['anon','authenticated'] loop
    if has_table_privilege(api_role, 'public.lesson_ai_requests', 'SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege(api_role, 'public.lesson_voice_notes', 'SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege(api_role, 'public.reserve_lesson_ai(uuid,uuid,text,text)', 'EXECUTE') then
      raise exception 'Sprint A grants leaked to %', api_role;
    end if;
  end loop;
  if (select count(*) from pg_class
      where oid in ('public.lesson_ai_requests'::regclass, 'public.lesson_voice_notes'::regclass)
        and relrowsecurity) <> 2 then
    raise exception 'Sprint A RLS is missing';
  end if;

  insert into auth.users (id, is_anonymous) values (owner_a, true), (owner_b, true);
  insert into public.profiles (id, nickname, preferred_language)
    values (owner_a, 'Reader A', 'or'), (owner_b, 'Reader B', 'hinglish');
  insert into public.lessons (id, owner_id, source_hash, generation_version, status, title, topic,
    narration, takeaways, practical_action, provider_model)
    values (lesson_a, owner_a, repeat('a',64), 1, 'completed', 'Fixture', 'Reading',
      '[{}, {}, {}, {}]', array['a','b','c'], 'Read a page.', 'fixture'),
      (lesson_b, owner_b, repeat('b',64), 1, 'completed', 'Fixture', 'Reading',
      '[{}, {}, {}, {}]', array['a','b','c'], 'Read a page.', 'fixture');

  set local role service_role;

  select * into reservation from public.reserve_lesson_ai(owner_b, lesson_a, 'translation', repeat('a',64));
  if reservation.refusal is distinct from 'lesson_unavailable' then raise exception 'Cross-owner request succeeded'; end if;
  select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'translation', repeat('a',64));
  if reservation.request_id is null then raise exception 'Translation reservation failed'; end if;
  first_id := reservation.request_id;
  select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'translation', repeat('a',64));
  if reservation.refusal is distinct from 'active_job' then raise exception 'Duplicate active request was accepted'; end if;
  update public.lesson_ai_requests set status = 'completed', result = '{}' where id = first_id;
  select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'translation', repeat('a',64));
  if reservation.refusal is distinct from 'cached' then raise exception 'Completed translation cache was ignored'; end if;

  for n in 1..5 loop
    select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'recall', null);
    if reservation.request_id is null then raise exception 'Unexpected recall quota hit'; end if;
    update public.lesson_ai_requests set status = 'completed' where id = reservation.request_id;
  end loop;
  select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'recall', null);
  if reservation.refusal is distinct from 'daily_limit' then raise exception 'Recall quota was not enforced'; end if;
  select * into reservation from public.reserve_lesson_ai(owner_a, lesson_a, 'dictate', null);
  if reservation.request_id is null then raise exception 'Dictate did not get an independent reservation'; end if;
  update public.lesson_ai_requests set status = 'completed' where id = reservation.request_id;
  insert into public.lesson_ai_requests (owner_id, lesson_id, operation, status)
    select owner_a, lesson_a, 'dictate', 'failed' from generate_series(1,59);
  select * into reservation from public.reserve_lesson_ai(owner_b, lesson_b, 'dictate', null);
  if reservation.refusal is distinct from 'daily_limit' then raise exception 'Global Dictate quota was not enforced'; end if;

  insert into public.lesson_voice_notes (lesson_id, owner_id, text) values (lesson_a, owner_a, 'My first note');
  insert into public.lesson_voice_notes (lesson_id, owner_id, text) values (lesson_a, owner_a, 'My edited note')
    on conflict (lesson_id, owner_id) do update set text = excluded.text;
  if not exists (select 1 from public.lesson_voice_notes where lesson_id = lesson_a and owner_id = owner_a and text = 'My edited note') then
    raise exception 'Owner note upsert failed';
  end if;
  begin
    insert into public.lesson_voice_notes (lesson_id, owner_id, text) values (lesson_a, owner_b, 'Wrong owner');
    raise exception 'A non-owner could write a note';
  exception when foreign_key_violation then
    null;
  end;

  raise notice 'ScrollSensei Sprint A permission checks passed';
end;
$sprint_a_permissions$;

rollback;
