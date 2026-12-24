-- Run as the SQL Editor's database role after applying the profiles migration.
-- Only fresh fixture rows are used. All changes roll back, including the auth users.
begin;

select set_config('scrollsensei_test.user_a', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.user_b', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous)
values (current_setting('scrollsensei_test.user_a')::uuid, true),
       (current_setting('scrollsensei_test.user_b')::uuid, true);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);

do $$
begin
  begin
    perform id from public.profiles;
    raise exception 'Unauthenticated role can read profiles';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.profiles (id, nickname) values (current_setting('scrollsensei_test.user_a')::uuid, 'No Session');
    raise exception 'Unauthenticated role can insert profiles';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', true, 'sub', current_setting('scrollsensei_test.user_a')
)::text, true);

do $$
declare
  user_a uuid := current_setting('scrollsensei_test.user_a')::uuid;
  user_b uuid := current_setting('scrollsensei_test.user_b')::uuid;
  protected_column text;
begin
  if auth.uid() is distinct from user_a then
    raise exception 'Unexpected fixture identity for guest A';
  end if;
  if has_table_privilege(current_user, 'public.profiles', 'INSERT')
     or has_table_privilege(current_user, 'public.profiles', 'UPDATE')
     or has_table_privilege(current_user, 'public.profiles', 'DELETE') then
    raise exception 'Authenticated role has a forbidden table grant';
  end if;

  foreach protected_column in array array[
    'elo', 'streak_days', 'longest_streak', 'streak_shields', 'last_blitz_date', 'created_at', 'updated_at'
  ] loop
    if has_column_privilege(current_user, 'public.profiles', protected_column, 'INSERT')
       or has_column_privilege(current_user, 'public.profiles', protected_column, 'UPDATE') then
      raise exception 'Authenticated role can write protected column %', protected_column;
    end if;
  end loop;

  begin
    insert into public.profiles (id, nickname) values (user_b, 'Wrong owner');
    raise exception 'Guest A can create guest B''s profile';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.profiles (id, nickname, elo, streak_shields) values (user_a, 'Guest A', 1900, 3);
    raise exception 'Guest A can set initial progression';
  exception when insufficient_privilege then
    null;
  end;

  insert into public.profiles (id, nickname) values (user_a, 'Guest A')
  on conflict (id) do nothing;

  insert into public.profiles (id, nickname) values (user_a, 'Duplicate name')
  on conflict (id) do nothing;
  if found or (select count(*) from public.profiles where id = user_a) <> 1 then
    raise exception 'Retry inserted a duplicate profile';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = user_a and nickname = 'Guest A' and elo = 0 and streak_days = 0 and longest_streak = 0
      and streak_shields = 0 and last_blitz_date is null
      and preferred_language = 'en' and selected_theme = 'shonen-flame'
  ) then
    raise exception 'New profile defaults are wrong or retry changed the saved profile';
  end if;

  update public.profiles set nickname = 'Sensei A', preferred_language = 'hinglish', selected_theme = 'shonen-flame'
  where id = user_a;
  if not exists (select 1 from public.profiles where id = user_a and nickname = 'Sensei A' and preferred_language = 'hinglish') then
    raise exception 'Own profile preferences were not saved';
  end if;

  begin
    update public.profiles set elo = 1900 where id = user_a;
    raise exception 'Guest A can award Elo';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.profiles set streak_shields = 3 where id = user_a;
    raise exception 'Guest A can award shields';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.profiles set id = user_b where id = user_a;
    raise exception 'Guest A can change profile ownership';
  exception when insufficient_privilege then
    null;
  end;
  begin
    delete from public.profiles where id = user_a;
    raise exception 'Guest A can delete a profile';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.profiles set selected_theme = 'ink-manga' where id = user_a;
    raise exception 'E-Rank guest can persist a locked theme';
  exception when check_violation then
    null;
  end;
  begin
    update public.profiles set selected_theme = 'unknown-theme' where id = user_a;
    raise exception 'Guest A can persist an unknown theme';
  exception when check_violation then
    null;
  end;
  begin
    update public.profiles set nickname = ' ' where id = user_a;
    raise exception 'Guest A can persist an invalid nickname';
  exception when check_violation then
    null;
  end;
  begin
    update public.profiles set preferred_language = 'invalid' where id = user_a;
    raise exception 'Guest A can persist an invalid language';
  exception when check_violation then
    null;
  end;
end;
$$;

select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', true, 'sub', current_setting('scrollsensei_test.user_b')
)::text, true);

do $$
declare
  user_a uuid := current_setting('scrollsensei_test.user_a')::uuid;
  user_b uuid := current_setting('scrollsensei_test.user_b')::uuid;
begin
  if auth.uid() is distinct from user_b then
    raise exception 'Unexpected fixture identity for guest B';
  end if;
  insert into public.profiles (id, nickname) values (user_b, 'Guest B');
  if (select count(*) from public.profiles) <> 1 or exists (select 1 from public.profiles where id = user_a) then
    raise exception 'Guest B can read guest A''s profile';
  end if;

  update public.profiles set nickname = 'Wrong owner' where id = user_a;
  if found then
    raise exception 'Guest B can update guest A''s profile';
  end if;
end;
$$;

select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', true, 'sub', current_setting('scrollsensei_test.user_a')
)::text, true);

do $$
begin
  if not exists (
    select 1 from public.profiles where id = auth.uid() and nickname = 'Sensei A'
      and elo = 0 and streak_shields = 0 and selected_theme = 'shonen-flame'
  ) then
    raise exception 'Guest A''s saved profile was changed by a denied operation';
  end if;
  if exists (select 1 from public.profiles where id = current_setting('scrollsensei_test.user_b')::uuid) then
    raise exception 'Guest A can read guest B''s profile';
  end if;
  raise notice 'ScrollSensei profile permission checks passed';
end;
$$;

rollback;
