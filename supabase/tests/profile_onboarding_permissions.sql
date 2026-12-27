-- Run against a test project after migration 007. All fixtures roll back.
begin;

select set_config('scrollsensei_test.permanent', gen_random_uuid()::text, true);
select set_config('scrollsensei_test.upgraded', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('scrollsensei_test.permanent')::uuid, false),
  (current_setting('scrollsensei_test.upgraded')::uuid, true);
insert into public.profiles (id, nickname, preferred_language, elo, selected_theme, streak_days, longest_streak, streak_shields)
values (current_setting('scrollsensei_test.upgraded')::uuid, 'Original Guest', 'hi', 180, 'ink-manga', 2, 3, 1);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', false, 'sub', current_setting('scrollsensei_test.permanent')
)::text, true);

do $$
declare other_id uuid := current_setting('scrollsensei_test.upgraded')::uuid;
begin
  begin
    insert into public.profiles (id, nickname) values (auth.uid(), 'Incomplete');
    raise exception 'Permanent player inserted an incomplete profile';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.profiles (id, nickname, avatar) values (other_id, 'Wrong Owner', 'focus');
    raise exception 'Permanent player inserted a profile for another owner';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.complete_player_onboarding('New Reader', 'bn', 'https://foreign.example/avatar');
    raise exception 'Unrecognized avatar was accepted';
  exception when check_violation then null;
  end;

  perform public.complete_player_onboarding('New Reader', 'bn', 'focus');
  perform public.complete_player_onboarding('Unwanted Retry', 'en', 'spark');
  if not exists (select 1 from public.profiles where id = auth.uid()
    and nickname = 'New Reader' and preferred_language = 'bn' and avatar = 'focus'
    and selected_theme = 'shonen-flame' and elo = 0 and streak_days = 0
    and longest_streak = 0 and streak_shields = 0) then
    raise exception 'New player defaults or idempotent completion failed';
  end if;
  if exists (select 1 from public.profiles where id = other_id) then
    raise exception 'A permanent account could read another owner''s profile';
  end if;

  begin
    update public.profiles set avatar = null where id = auth.uid();
    raise exception 'A permanent account could clear its onboarding state';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', true, 'sub', current_setting('scrollsensei_test.upgraded')
)::text, true);
do $$
begin
  begin
    perform public.complete_player_onboarding('Original Guest', 'hi', 'reader');
    raise exception 'Guest could run permanent onboarding';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- A verified in-place Supabase conversion retains the auth user ID.
select set_config('request.jwt.claims', json_build_object(
  'role', 'authenticated', 'is_anonymous', false, 'sub', current_setting('scrollsensei_test.upgraded')
)::text, true);
do $$
begin
  perform public.complete_player_onboarding('Original Guest', 'hi', 'reader');
  if not exists (select 1 from public.profiles where id = auth.uid()
    and nickname = 'Original Guest' and preferred_language = 'hi' and avatar = 'reader'
    and elo = 180 and selected_theme = 'ink-manga' and streak_days = 2
    and longest_streak = 3 and streak_shields = 1) then
    raise exception 'Completing an upgraded profile changed existing progress';
  end if;
end;
$$;

rollback;
