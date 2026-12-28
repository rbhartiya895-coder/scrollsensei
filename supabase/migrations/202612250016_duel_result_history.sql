begin;

-- Previous duels have only acceptance ratings. Keep that recorded baseline identifiable.
alter table public.duel_players add column settlement_elo integer
  constraint duel_players_settlement_elo_nonnegative check (settlement_elo >= 0);

create or replace function public.play_friend_duel(actor uuid, invitation uuid, operation text, question_position integer, selected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  d public.friend_duels%rowtype;
  me public.duel_players%rowtype;
  rival public.duel_players%rowtype;
  t timestamptz;
  idx integer;
  winner public.duel_players%rowtype;
  loser public.duel_players%rowtype;
  packet jsonb;
  status text;
begin
  if operation not in ('status','accept','start','answer') or operation is null then return null; end if;
  select * into d from public.friend_duels where id=invitation for update;
  if not found then return null; end if;
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=actor and p.avatar is not null and not u.is_anonymous) then return null; end if;

  -- Lock participating profiles in UUID order before checking eligibility or writing Elo.
  perform p.id from public.profiles p where p.id=actor or exists(select 1 from public.duel_players dp
    where dp.duel=invitation and dp.player=p.id) order by p.id for no key update;
  t:=clock_timestamp();
  select * into me from public.duel_players where duel=invitation and player=actor;
  if operation='accept' and actor=d.host then raise sqlstate 'PT409' using message='A friend must accept this invitation.'; end if;
  if me.player is null then
    if d.settled or exists(select 1 from public.duel_players where duel=invitation and player<>d.host) then return null; end if;
    if d.expires_at <= t then return jsonb_build_object('state','expired'); end if;
    if operation <> 'accept' then return jsonb_build_object('state','invitation'); end if;
    if d.expires_at < t+interval '60 seconds' or not public.duel_eligible(actor,d.source_hash) then
      raise sqlstate 'PT409' using message='This chapter or invitation is no longer eligible.';
    end if;
    update public.duel_players dp set initial_elo=p.elo from public.profiles p
      where dp.duel=invitation and dp.player=p.id;
    insert into public.duel_players(duel,player,source_hash,initial_elo)
      select invitation,actor,d.source_hash,elo from public.profiles where id=actor returning * into me;
  end if;

  select * into rival from public.duel_players where duel=invitation and player<>actor;
  if operation='start' and rival.player is not null and me.deadline is null and d.expires_at>=t+interval '60 seconds' then
    update public.duel_players set deadline=t+interval '60 seconds' where duel=invitation and player=actor returning * into me;
  end if;
  select count(*) into idx from jsonb_object_keys(me.choices);
  if operation='answer' and me.deadline>t and idx=question_position and selected between 0 and 3 and idx<5 and me.score is null and not d.settled and d.expires_at>t then
    update public.duel_players set choices=choices || jsonb_build_object(idx::text,selected)
      where duel=invitation and player=actor returning * into me;
  end if;

  -- Finalize both players on the next sync, including an opponent whose tab closed.
  update public.duel_players p set score=(
    select count(*) from jsonb_array_elements(d.snapshot) with ordinality q(item,n)
      where (p.choices->>((n-1)::text))::integer=(item->>'key')::integer
  ) where p.duel=invitation and p.score is null and (p.deadline<=t or
    (select count(*) from jsonb_object_keys(p.choices))=5);

  select * into me from public.duel_players where duel=invitation and player=actor;
  select * into rival from public.duel_players where duel=invitation and player<>actor;
  if not d.settled and d.expires_at>t and me.score is not null and rival.score is not null then
    -- Snapshot actual Elo under the existing ordered player locks, including zero-award results.
    update public.duel_players dp set award=0, settlement_elo=p.elo
      from public.profiles p where dp.duel=invitation and dp.player=p.id;
    if me.score<>rival.score and me.choices<>'{}'::jsonb and rival.choices<>'{}'::jsonb then
      if me.score>rival.score then winner:=me; loser:=rival; else winner:=rival; loser:=me; end if;
      update public.duel_players set award=case when player=winner.player then
        public.duel_winner_award(winner.initial_elo,loser.initial_elo) else 15 end where duel=invitation;
      update public.profiles p set elo=dp.settlement_elo+dp.award from public.duel_players dp
        where dp.duel=invitation and dp.player=p.id;
    end if;
    update public.friend_duels set settled=true where id=invitation returning * into d;
    select * into me from public.duel_players where duel=invitation and player=actor;
  end if;

  status:=case when d.settled then 'completed' when d.expires_at<=t then 'expired'
    when rival.player is null then 'waiting' when me.score is not null then 'submitted'
    when me.deadline is null then 'accepted' else 'active' end;
  packet:=jsonb_build_object('state',status,'isHost',actor=d.host,'host',(select nickname from public.profiles where id=d.host),
    'opponent',(select nickname from public.profiles where id=rival.player));
  if rival.player is not null then
    packet:=packet || jsonb_build_object(
      'guest',(select nickname from public.profiles where id=case when actor=d.host then rival.player else me.player end),
      'hostElo',case when actor=d.host then me.initial_elo else rival.initial_elo end,
      'opponentElo',case when actor=d.host then rival.initial_elo else me.initial_elo end);
  end if;
  if status='active' then
    select count(*) into idx from jsonb_object_keys(me.choices);
    packet:=packet || jsonb_build_object('prompt',d.snapshot->idx->>'prompt','options',d.snapshot->idx->'options',
      'position',idx,'deadline',me.deadline,'serverTime',t);
  elsif status='completed' then
    packet:=packet || jsonb_build_object(
      'score',me.score,'otherScore',rival.score,'award',me.award,
      'previousElo',coalesce(me.settlement_elo,me.initial_elo),
      'totalElo',coalesce(me.settlement_elo,me.initial_elo)+me.award,
      'eloHistory',case when me.settlement_elo is null then 'acceptance' else 'settlement' end,
      'rounds',(select jsonb_build_object(
        'mine',jsonb_agg((me.choices->>((n-1)::text))::integer=(item->>'key')::integer order by n),
        'theirs',jsonb_agg((rival.choices->>((n-1)::text))::integer=(item->>'key')::integer order by n)
      ) from jsonb_array_elements(d.snapshot) with ordinality as questions(item,n))
    );
  end if;
  return packet;
end;
$$;
revoke all on function public.play_friend_duel(uuid,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.play_friend_duel(uuid,uuid,text,integer,integer) to service_role;

commit;
