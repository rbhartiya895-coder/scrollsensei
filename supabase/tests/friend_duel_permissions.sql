begin;
do $$
declare
  host_id uuid:=gen_random_uuid();
  guest_id uuid:=gen_random_uuid();
  stranger uuid:=gen_random_uuid();
  lesson uuid:=gen_random_uuid();
  duel uuid;
  view jsonb;
  deadline text;
  saved_elo integer;
begin
  if has_function_privilege('authenticated','public.play_friend_duel(uuid,uuid,text,integer,integer)','EXECUTE')
    or has_table_privilege('anon','public.friend_duels','SELECT') then raise exception 'Snapshot exposed'; end if;
  insert into auth.users(id,is_anonymous) values(host_id,false),(guest_id,false),(stranger,false);
  insert into public.profiles(id,nickname,avatar) values(host_id,'Host fixture','reader'),(guest_id,'Friend fixture','focus'),(stranger,'Third fixture','spark');
  insert into public.lessons(id,owner_id,source_hash,generation_version,status,title,topic,narration,takeaways,practical_action,provider_model)
    values(lesson,host_id,repeat('e',64),1,'completed','Private title','Private topic','[{},{},{},{}]',array['A','B','C'],'Private action','fixture');
  insert into public.lesson_questions(lesson_id,position,prompt,choices,correct_index,difficulty,explanation)
    select lesson,i,'Shared question',array['One','Two','Three','Four'],0,'easy','Private explanation' from generate_series(1,5)i;
  begin
    perform public.create_friend_duel(host_id,lesson,false);
    raise exception 'Unconfirmed sharing';
  exception when sqlstate 'PT422' then null; end;
  duel:=public.create_friend_duel(host_id,lesson,true);
  if public.create_friend_duel(host_id,lesson,true)<>duel then raise exception 'Duplicate invite'; end if;
  view:=public.play_friend_duel(guest_id,duel,'status',null,null);
  if view is distinct from '{"state":"invitation"}'::jsonb then raise exception 'Invitation leaked details'; end if;
  begin
    perform public.play_friend_duel(host_id,duel,'accept',null,null);
    raise exception 'Self challenge';
  exception when sqlstate 'PT409' then null; end;
  perform public.play_friend_duel(guest_id,duel,'accept',null,null);
  if public.play_friend_duel(stranger,duel,'status',null,null) is not null then raise exception 'Third player admitted'; end if;
  view:=public.play_friend_duel(host_id,duel,'start',null,null);
  deadline:=view->>'deadline';
  if deadline is null or view ?| array['key','snapshot','lesson','answers','source_hash']
    or public.play_friend_duel(host_id,duel,'start',null,null)->>'deadline' is distinct from deadline then raise exception 'Unsafe start'; end if;
  for pos in 0..4 loop
    view:=public.play_friend_duel(host_id,duel,'answer',pos,0);
  end loop;
  if view->>'state' is distinct from 'submitted' or view ? 'score' then raise exception 'Early score'; end if;
  perform public.play_friend_duel(guest_id,duel,'start',null,null);
  for pos in 0..4 loop
    view:=public.play_friend_duel(guest_id,duel,'answer',pos,0);
  end loop;
  if view->>'state' is distinct from 'completed' or view->>'award' is distinct from '0' or view->>'score' is distinct from '5'
    then raise exception 'Incorrect tie'; end if;
  if (select sum(elo) from public.profiles where id in(host_id,guest_id))<>0 then raise exception 'Tie awarded Elo'; end if;
  if public.duel_winner_award(0,299)<>60 or public.duel_winner_award(0,300)<>85
    or public.duel_winner_award(500,100)<>60 then raise exception 'Giant Slayer boundary'; end if;
  -- A second source tests rating changes between invitation and acceptance.
  update public.lessons set source_hash=repeat('f',64) where id=lesson;
  duel:=public.create_friend_duel(host_id,lesson,true);
  update public.profiles set elo=300 where id=guest_id;
  update public.profiles set elo=0 where id=host_id;
  perform public.play_friend_duel(guest_id,duel,'accept',null,null);
  if (select initial_elo from public.duel_players where duel_players.duel=(select id from public.friend_duels where source_hash=repeat('f',64) and host=host_id) and player=guest_id)<>300 then
    raise exception 'Acceptance rating snapshot failed'; end if;
  update public.profiles set elo=900 where id=host_id;
  perform public.play_friend_duel(host_id,duel,'start',null,null);
  for pos in 0..4 loop perform public.play_friend_duel(host_id,duel,'answer',pos,0); end loop;
  perform public.play_friend_duel(guest_id,duel,'start',null,null);
  for pos in 0..4 loop view:=public.play_friend_duel(guest_id,duel,'answer',pos,1); end loop;
  view:=public.play_friend_duel(host_id,duel,'status',null,null);
  if view->>'award' is distinct from '85' then raise exception 'Giant Slayer payout failed'; end if;
  select elo into saved_elo from public.profiles where id=host_id;
  perform public.play_friend_duel(host_id,duel,'answer',0,1);
  perform public.play_friend_duel(host_id,duel,'status',null,null);
  if saved_elo<>985 or (select elo from public.profiles where id=host_id)<>985
    or (select elo from public.profiles where id=guest_id)<>315 then raise exception 'Duplicate reward'; end if;
  update public.lessons set source_hash=repeat('d',64) where id=lesson;
  duel:=public.create_friend_duel(host_id,lesson,true);
  update public.friend_duels set expires_at=clock_timestamp()-interval '1 second' where id=duel;
  if public.play_friend_duel(guest_id,duel,'accept',null,null)->>'state' is distinct from 'expired' then
    raise exception 'Expired invitation accepted'; end if;
  update public.lessons set source_hash=repeat('c',64) where id=lesson;
  duel:=public.create_friend_duel(host_id,lesson,true);
  perform public.play_friend_duel(guest_id,duel,'accept',null,null);
  perform public.play_friend_duel(host_id,duel,'start',null,null);
  update public.duel_players set deadline=clock_timestamp()-interval '1 second'
    where duel_players.duel=(select id from public.friend_duels where source_hash=repeat('c',64) and host=host_id) and player=host_id;
  view:=public.play_friend_duel(host_id,duel,'answer',0,0);
  if view->>'state' is distinct from 'submitted' or view ? 'score' then raise exception 'Late answer or premature score'; end if;
end;
$$;
rollback;
