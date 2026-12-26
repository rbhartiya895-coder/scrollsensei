-- Run the entire file in one SQL Editor execution after applying the audio migration.
-- The quota checks need no active jobs and at least six available daily reservations.
begin;

do $audio_permissions$
declare
  owner_ids uuid[];
  lesson_ids uuid[];
  role_name text;
  outcome record;
  first_id uuid;
  recent_count integer;
begin
  set local search_path = pg_catalog;

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_table_privilege(role_name, 'public.lesson_audio', 'SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege(role_name, 'public.reserve_lesson_audio(uuid,uuid,text,text)', 'EXECUTE') then
      raise exception 'Audio metadata grants leaked to %', role_name;
    end if;
  end loop;
  if not exists (select 1 from storage.buckets where id = 'lesson-audio' and not public
      and file_size_limit = 12582912 and allowed_mime_types = array['audio/wav'])
    or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'lesson audio server only' and permissive = 'RESTRICTIVE' and cmd = 'ALL'
      and roles @> array['anon','authenticated']::name[]) then
    raise exception 'Audio bucket privacy or file bounds failed';
  end if;

  -- Keep fixture IDs in this block so the role switch needs no temporary schema or table grant.
  owner_ids := array(select gen_random_uuid() from generate_series(1, 5));
  lesson_ids := array(select gen_random_uuid() from generate_series(1, 5));
  insert into auth.users (id, is_anonymous)
    select owner_id, true from unnest(owner_ids) as fixture(owner_id);
  insert into public.profiles (id, nickname)
    select owner_ids[n], 'Fixture ' || n from generate_subscripts(owner_ids, 1) as n;
  insert into public.lessons (id, owner_id, source_hash, generation_version, status, title, topic,
    narration, takeaways, practical_action, provider_model)
    select lesson_ids[n], owner_ids[n], repeat('a', 64), 1, 'completed', 'Fixture', 'Reading',
      '[{}, {}, {}, {}]', array['a','b','c'], 'Read a page.', 'fixture'
    from generate_subscripts(owner_ids, 1) as n;

  set local role service_role;
  if current_user <> 'service_role' then raise exception 'Could not switch to service_role'; end if;

  select * into outcome from public.reserve_lesson_audio(owner_ids[2], lesson_ids[1], repeat('a',64),'bulbul:v4-flash');
  if outcome.refusal is distinct from 'lesson_unavailable' then raise exception 'Cross-owner reserve succeeded'; end if;

  -- The reservation RPC now holds the same transaction lock used by live quota checks.
  select count(*) into recent_count from public.lesson_audio
    where created_at > now() - interval '24 hours';
  -- Leave one global slot open when checking the per-player daily limit.
  if recent_count > 14 or exists (
    select 1 from public.lesson_audio where status = 'generating' and expires_at > now()
  ) then
    raise exception 'Quota checks need no active jobs and at least six available daily reservations';
  end if;

  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('a',64),'bulbul:v4-flash');
  if outcome.is_new is distinct from true or outcome.audio_id is null then raise exception 'Reservation failed'; end if;
  first_id := outcome.audio_id;
  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('a',64),'bulbul:v3');
  if outcome.is_new is distinct from false or outcome.audio_id is distinct from first_id then
    raise exception 'Concurrent duplicate was not reused';
  end if;
  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('b',64),'bulbul:v4-flash');
  if outcome.refusal is distinct from 'active_job' then raise exception 'Player active limit failed'; end if;

  for n in 2..4 loop
    select * into outcome from public.reserve_lesson_audio(owner_ids[n], lesson_ids[n],
      repeat('a',64),'bulbul:v4-flash');
    if outcome.is_new is distinct from true then raise exception 'Expected an active fixture reservation'; end if;
  end loop;
  select * into outcome from public.reserve_lesson_audio(owner_ids[5], lesson_ids[5],
    repeat('a',64),'bulbul:v4-flash');
  if outcome.refusal is distinct from 'active_job' then raise exception 'Global active limit failed'; end if;

  update public.lesson_audio set status = 'ready', metadata = '{}', submitted_characters = 200, provider_calls = 2 where id = first_id;
  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('a',64),'bulbul:v4-flash');
  if outcome.is_new is distinct from false or outcome.audio_id is distinct from first_id then
    raise exception 'Ready cache missed';
  end if;
  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('b',64),'bulbul:v4-flash');
  if outcome.is_new is distinct from true then raise exception 'Second audio reservation failed'; end if;
  update public.lesson_audio set expires_at = now() - interval '1 second' where id = outcome.audio_id;
  select * into outcome from public.reserve_lesson_audio(owner_ids[1], lesson_ids[1], repeat('c',64),'bulbul:v4-flash');
  if outcome.refusal is distinct from 'daily_limit' then raise exception 'Player daily limit failed'; end if;
  if not exists (select 1 from public.lesson_audio where owner_id = owner_ids[1] and failure = 'timeout') then
    raise exception 'Expired job was not closed';
  end if;

  insert into public.lesson_audio (owner_id, lesson_id, source_hash, model, status, failure)
    select owner_ids[2], lesson_ids[2], lpad(n::text,64,'0'), 'bulbul:v4-flash', 'failed', 'unavailable'
    from generate_series(1, 15 - recent_count) as n;
  select * into outcome from public.reserve_lesson_audio(owner_ids[5], lesson_ids[5],
    repeat('a',64),'bulbul:v4-flash');
  if outcome.refusal is distinct from 'daily_limit' then raise exception 'Global daily limit failed'; end if;

  -- Roll back the block's writes and role switch even if only this block is run.
  raise sqlstate 'SS001';
exception when sqlstate 'SS001' then
  raise notice 'ScrollSensei lesson audio permission checks passed';
end;
$audio_permissions$;

rollback;
