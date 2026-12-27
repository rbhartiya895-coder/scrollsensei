begin;

alter table public.profiles add column avatar text
  constraint profiles_avatar_allowed check (avatar in ('reader', 'spark', 'focus', 'leaf'));

grant insert (preferred_language, avatar), update (avatar) on public.profiles to authenticated;

alter policy profiles_insert_own on public.profiles
  with check (
    id = (select auth.uid())
    and (avatar is not null or (select auth.jwt() ->> 'is_anonymous') = 'true')
  );

alter policy profiles_update_own on public.profiles
  with check (
    id = (select auth.uid())
    and (avatar is not null or (select auth.jwt() ->> 'is_anonymous') = 'true')
  );

create function public.complete_player_onboarding(p_nickname text, p_language text, p_avatar text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or (select auth.jwt() ->> 'is_anonymous') = 'true'
    or p_avatar is null then
    raise exception 'An authenticated permanent player and an avatar are required'
      using errcode = '42501';
  end if;

  insert into public.profiles (id, nickname, preferred_language, avatar)
    values ((select auth.uid()), p_nickname, p_language, p_avatar)
  on conflict (id) do update
    set nickname = excluded.nickname,
        preferred_language = excluded.preferred_language,
        avatar = excluded.avatar
    where profiles.avatar is null;
end;
$$;

revoke all on function public.complete_player_onboarding(text, text, text) from public, anon;
grant execute on function public.complete_player_onboarding(text, text, text) to authenticated;

commit;
