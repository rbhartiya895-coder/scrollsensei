-- Run against an isolated database after both migrations. Fixtures roll back.
begin;

select set_config('scrollsensei_test.doc_a', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.doc_b', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.doc_c', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous)
values (current_setting('scrollsensei_test.doc_a')::uuid, true),
       (current_setting('scrollsensei_test.doc_b')::uuid, true),
       (current_setting('scrollsensei_test.doc_c')::uuid, true);

insert into public.profiles (id, nickname)
values (current_setting('scrollsensei_test.doc_a')::uuid, 'Reader A'),
       (current_setting('scrollsensei_test.doc_b')::uuid, 'Reader B'),
       (current_setting('scrollsensei_test.doc_c')::uuid, 'Reader C');

do $$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(api_role, 'public.document_jobs', 'SELECT')
      or has_table_privilege(api_role, 'public.document_jobs', 'INSERT')
      or has_table_privilege(api_role, 'public.document_jobs', 'UPDATE')
      or has_function_privilege(api_role, 'public.reserve_document_job(uuid,text,text)', 'EXECUTE')
      or has_function_privilege(api_role, 'public.claim_document_poll(uuid,uuid)', 'EXECUTE') then
      raise exception 'Unexpected PDF job grant for %', api_role;
    end if;
  end loop;
end;
$$;

set local role service_role;

do $$
declare
  owner_a uuid := current_setting('scrollsensei_test.doc_a')::uuid;
  owner_b uuid := current_setting('scrollsensei_test.doc_b')::uuid;
  owner_c uuid := current_setting('scrollsensei_test.doc_c')::uuid;
  first_id uuid;
  second_id uuid;
  outcome record;
begin
  select * into outcome from public.reserve_document_job(gen_random_uuid(), repeat('a', 64), 'en-IN');
  if outcome.refusal is distinct from 'profile_required' then raise exception 'Profile requirement failed'; end if;

  select * into outcome from public.reserve_document_job(owner_a, repeat('a', 64), 'en-IN');
  if outcome.is_new is distinct from true then raise exception 'Initial reservation failed'; end if;
  first_id := outcome.job_id;
  select * into outcome from public.reserve_document_job(owner_a, repeat('a', 64), 'en-IN');
  if outcome.is_new is distinct from false or outcome.job_id is distinct from first_id then
    raise exception 'Duplicate upload reserved a second job';
  end if;

  select * into outcome from public.reserve_document_job(owner_b, repeat('a', 64), 'en-IN');
  if outcome.is_new is distinct from true or outcome.job_id = first_id then
    raise exception 'An owner reused another player''s job';
  end if;
  second_id := outcome.job_id;
  update public.document_jobs set status = 'failed', failure = 'uncertain' where id = second_id;
  select * into outcome from public.reserve_document_job(owner_b, repeat('a', 64), 'en-IN');
  if outcome.is_new is distinct from false or outcome.job_id is distinct from second_id then
    raise exception 'Uncertain submission lost its reservation';
  end if;

  select * into outcome from public.reserve_document_job(owner_a, repeat('b', 64), 'en-IN');
  if outcome.refusal is distinct from 'active_job' then raise exception 'Active-job limit failed'; end if;

  update public.document_jobs set status = 'processing', provider_job_id = gen_random_uuid() where id = first_id;
  if public.claim_document_poll(owner_b, first_id) is not null then raise exception 'A different owner claimed the job'; end if;
  if public.claim_document_poll(owner_a, first_id) is null then raise exception 'The owner could not claim the job'; end if;
  if public.claim_document_poll(owner_a, first_id) is not null then raise exception 'The same poll was claimed twice'; end if;

  update public.document_jobs set status = 'completed', pages = 1, extracted_text = '# Verified text' where id = first_id;
  select * into outcome from public.reserve_document_job(owner_a, repeat('a', 64), 'en-IN');
  if outcome.is_new is distinct from false or outcome.job_id is distinct from first_id then
    raise exception 'Completed upload lost its reservation';
  end if;

  for n in 1..2 loop
    select * into outcome from public.reserve_document_job(owner_a, repeat(n::text, 64), 'hi-IN');
    if outcome.is_new is distinct from true then raise exception 'An available upload was refused'; end if;
    update public.document_jobs set status = 'failed', failure = 'partial' where id = outcome.job_id;
  end loop;
  select * into outcome from public.reserve_document_job(owner_a, repeat('c', 64), 'hi-IN');
  if outcome.refusal is distinct from 'daily_limit' then raise exception 'Player daily limit failed'; end if;

  insert into public.document_jobs (owner_id, file_hash, language, status, failure)
  select owner_b, lpad(to_hex(n), 64, '0'), 'en-IN', 'failed', 'failed' from generate_series(1, 60) as n;
  select * into outcome from public.reserve_document_job(owner_c, repeat('c', 64), 'en-IN');
  if outcome.refusal is distinct from 'daily_limit' then raise exception 'App daily limit failed'; end if;
end;
$$;

reset role;
rollback;
