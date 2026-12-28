begin;

select set_config('appearance.owner', gen_random_uuid()::text, true);
select set_config('appearance.other', gen_random_uuid()::text, true);

insert into auth.users (id, is_anonymous) values
  (current_setting('appearance.owner')::uuid, false),
  (current_setting('appearance.other')::uuid, false);
insert into public.profiles (id, nickname, avatar, elo, selected_theme) values
  (current_setting('appearance.owner')::uuid, 'Appearance Owner', 'reader', 800, 'shadow-hunter'),
  (current_setting('appearance.other')::uuid, 'Other Reader', 'focus', 0, 'shonen-flame');

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('appearance.owner'), 'role', 'authenticated', 'is_anonymous', false
)::text, true);

do $$
declare
  mode text;
begin
  if (select appearance from public.profiles where id=auth.uid()) is distinct from 'system' then
    raise exception 'New profiles should follow the system appearance';
  end if;
  foreach mode in array array['light', 'dark', 'system'] loop
    update public.profiles set appearance=mode where id=auth.uid();
    if (select appearance from public.profiles where id=auth.uid()) is distinct from mode then
      raise exception 'Appearance did not persist';
    end if;
  end loop;
  if not exists(select 1 from public.profiles where id=auth.uid() and elo=800 and selected_theme='shadow-hunter') then
    raise exception 'Appearance modified progression or the saved rank theme';
  end if;
  update public.profiles set appearance='dark' where id=current_setting('appearance.other')::uuid;
  if found then raise exception 'Cross-owner appearance update succeeded'; end if;
  begin
    update public.profiles set appearance='invalid' where id=auth.uid();
    raise exception 'An invalid appearance was saved';
  exception when check_violation then null;
  end;
end;
$$ language plpgsql;
reset role;

select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('appearance.other'), 'role', 'authenticated', 'is_anonymous', false
)::text, true);
set local role authenticated;
do $$
begin
  if (select appearance from public.profiles where id=auth.uid()) is distinct from 'system' then
    raise exception 'Another account changed the saved appearance';
  end if;
  begin
    update public.profiles set selected_theme='shadow-hunter' where id=auth.uid();
    raise exception 'Appearance relaxed the rank theme constraint';
  exception when check_violation then null;
  end;
end;
$$;
rollback;
