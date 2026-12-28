begin;

select set_config('ranked_theme.owner', gen_random_uuid()::text, true);
select set_config('ranked_theme.other', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous)
select fixture::uuid, false from unnest(array[
  current_setting('ranked_theme.owner'), current_setting('ranked_theme.other')
]) fixture;

insert into public.profiles (id, nickname, avatar, elo) values
  (current_setting('ranked_theme.owner')::uuid, 'Theme Owner', 'reader', 1299),
  (current_setting('ranked_theme.other')::uuid, 'Other Reader', 'focus', 1300);

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('ranked_theme.owner'), 'role', 'authenticated', 'is_anonymous', false
)::text, true);

do $$
begin
  if (select selected_theme from public.profiles where id=auth.uid()) is distinct from 'shonen-flame' then
    raise exception 'Default theme is not Shonen Flame';
  end if;
  begin
    update public.profiles set selected_theme='system' where id=auth.uid();
    raise exception 'System saved at 1299 Elo';
  exception when check_violation then null;
  end;
  update public.profiles set selected_theme='shadow-hunter' where id=auth.uid();
  update public.profiles set selected_theme='system' where id=current_setting('ranked_theme.other')::uuid;
  if found then raise exception 'Cross-owner theme update succeeded'; end if;
end;
$$;

reset role;
update public.profiles set elo=1300 where id=current_setting('ranked_theme.owner')::uuid;
set local role authenticated;

do $$
begin
  update public.profiles set selected_theme='system' where id=auth.uid();
  if not found then raise exception 'System did not save at 1300 Elo'; end if;
  begin
    update public.profiles set selected_theme='unknown-theme' where id=auth.uid();
    raise exception 'Unknown theme saved';
  exception when check_violation then null;
  end;
end;
$$;

-- Reestablish the owner identity for a separate read of the saved selection.
reset role;
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('ranked_theme.owner'), 'role', 'authenticated', 'is_anonymous', false
)::text, true);
set local role authenticated;
do $$
begin
  if (select selected_theme from public.profiles where id=auth.uid()) is distinct from 'system' then
    raise exception 'Saved System theme did not survive a fresh profile read';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select selected_theme from public.profiles where id=current_setting('ranked_theme.other')::uuid)
    is distinct from 'shonen-flame' then raise exception 'Other player theme was modified'; end if;
end;
$$;
rollback;
