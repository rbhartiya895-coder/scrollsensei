begin;

select set_config('scrollsensei_test.search_owner', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.search_other', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.search_lesson', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.search_owner')::uuid, true),
  (current_setting('scrollsensei_test.search_other')::uuid, true);
insert into public.profiles (id, nickname)
  select id, 'Search fixture' from auth.users where id in (
    current_setting('scrollsensei_test.search_owner')::uuid, current_setting('scrollsensei_test.search_other')::uuid
  );
insert into public.lessons (id, owner_id, source_hash, generation_version)
values (current_setting('scrollsensei_test.search_lesson')::uuid,
  current_setting('scrollsensei_test.search_owner')::uuid, repeat('a', 64), 1);

do $$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(api_role, 'public.library_search_embeddings', 'SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege(api_role, 'public.library_search_requests', 'SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege(api_role, 'public.reserve_library_search(uuid)', 'EXECUTE')
    then
      raise exception 'Search privileges escaped the server role';
    end if;
  end loop;
end;
$$;

set local role service_role;
do $$
declare
  own uuid := current_setting('scrollsensei_test.search_owner')::uuid;
  other uuid := current_setting('scrollsensei_test.search_other')::uuid;
  lesson uuid := current_setting('scrollsensei_test.search_lesson')::uuid;
  refusal text;
begin
  insert into public.library_search_embeddings values (lesson, own, repeat('b', 64), array_fill(0.01::real, array[768]));
  begin
    insert into public.library_search_embeddings values (lesson, other, repeat('c', 64), array_fill(0.01::real, array[768]));
    raise exception 'Foreign lesson accepted into cache';
  exception when foreign_key_violation then
    null;
  end;

  if public.reserve_library_search(gen_random_uuid()) <> 'profile_required'
    or public.reserve_library_search(own) <> 'reserved'
    or public.reserve_library_search(own) <> 'cooldown'
    or public.reserve_library_search(other) <> 'reserved'
  then
    raise exception 'Search cooldown or owner isolation is broken';
  end if;

  insert into public.library_search_requests (owner_id, requested_at)
    select other, now() - interval '1 hour' from generate_series(1, 4);
  insert into public.library_search_requests (owner_id, requested_at)
    values (own, now() - interval '25 hours');

  -- The live cooldown still precedes the daily check on a repeated request.
  delete from public.library_search_requests where owner_id = other and requested_at > now() - interval '30 seconds';
  insert into public.library_search_requests (owner_id, requested_at) values (other, now() - interval '1 hour');
  refusal := public.reserve_library_search(other);
  if refusal <> 'daily_limit' or exists (
    select 1 from public.library_search_requests where owner_id = own and requested_at < now() - interval '24 hours'
  ) then
    raise exception 'Search owner quota or rolling expiry is broken';
  end if;

  delete from public.library_search_requests where owner_id = own;
  insert into public.library_search_requests (requested_at)
    select now() - interval '1 hour' from generate_series(1, 50);
  if public.reserve_library_search(own) <> 'daily_limit' then
    raise exception 'Search global cap is broken';
  end if;
end;
$$;

rollback;
