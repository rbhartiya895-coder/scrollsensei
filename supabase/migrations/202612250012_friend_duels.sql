begin;

create table public.friend_duels (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.profiles on delete cascade,
  source_hash text not null,
  snapshot jsonb not null,
  expires_at timestamptz not null default (clock_timestamp() + interval '48 hours'),
  settled boolean not null default false,
  unique(host, source_hash)
);
create table public.duel_players (
  duel uuid not null references public.friend_duels on delete cascade,
  player uuid not null references public.profiles on delete cascade,
  source_hash text not null,
  initial_elo integer not null,
  deadline timestamptz,
  choices jsonb not null default '{}',
  score integer,
  award integer,
  primary key (duel, player),
  unique (player, source_hash)
);
alter table public.friend_duels enable row level security;
alter table public.duel_players enable row level security;
revoke all on public.friend_duels, public.duel_players from public, anon, authenticated, service_role;

-- The practice and Blitz entry points already hold the player lock before inserting.
create function public.guard_duel_source() returns trigger language plpgsql security definer set search_path='' as $$
declare
  owner_key uuid;
  source_key text;
begin
  if tg_table_name = 'chapter_blitz_attempts' then
    owner_key := new.owner_id;
    source_key := new.source_hash;
  else
    select l.owner_id,l.source_hash into owner_key,source_key from public.lesson_questions q
      join public.lessons l on l.id=q.lesson_id where q.id=new.question_id;
  end if;
  if exists(select 1 from public.duel_players p join public.friend_duels d on d.id=p.duel
    where p.player=owner_key and p.source_hash=source_key and
    (tg_table_name='chapter_blitz_attempts' or (not d.settled and d.expires_at>clock_timestamp()))) then
    raise sqlstate 'PT409' using message='This chapter is reserved for a friend duel.';
  end if;
  return new;
end;
$$;
create trigger duel_protect_practice before insert on public.lesson_question_answers
for each row execute function public.guard_duel_source();
create trigger duel_protect_blitz before insert on public.chapter_blitz_attempts
for each row execute function public.guard_duel_source();

create function public.duel_eligible(actor uuid, source text) returns boolean
language sql stable set search_path='' as $$
  select not exists(select 1 from public.chapter_blitz_attempts where owner_id=actor and source_hash=source)
    and not exists(select 1 from public.duel_players where player=actor and source_hash=source)
    and not exists(select 1 from public.lesson_question_answers a join public.lesson_questions q on q.id=a.question_id
      join public.lessons l on l.id=q.lesson_id where l.owner_id=actor and l.source_hash=source)
$$;

create function public.create_friend_duel(actor uuid, lesson uuid, confirmed boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  source text;
  existing uuid;
  questions jsonb;
  rating integer;
begin
  if confirmed is distinct from true then raise sqlstate 'PT422' using message='Confirm sharing the quiz first.'; end if;
  select p.elo into strict rating from public.profiles p join auth.users u on u.id=p.id
    where p.id=actor and p.avatar is not null and not u.is_anonymous for no key update of p;
  select source_hash into strict source from public.lessons where id=lesson and owner_id=actor and status='completed';
  select id into existing from public.friend_duels where host=actor and source_hash=source;
  if found then return existing; end if;
  if not public.duel_eligible(actor,source) then raise sqlstate 'PT409' using message='Choose a fresh chapter for this duel.'; end if;
  select jsonb_agg(jsonb_build_object('prompt',prompt,'options',choices,'key',correct_index) order by position)
    into questions from public.lesson_questions where lesson_id=lesson;
  if jsonb_array_length(questions) is distinct from 5 then raise exception 'Incomplete quiz'; end if;
  insert into public.friend_duels(host,source_hash,snapshot) values(actor,source,questions) returning id into existing;
  insert into public.duel_players(duel,player,source_hash,initial_elo) values(existing,actor,source,rating);
  return existing;
end;
$$;
revoke all on function public.guard_duel_source(),public.duel_eligible(uuid,text),
  public.create_friend_duel(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.create_friend_duel(uuid,uuid,boolean) to service_role;

create function public.duel_winner_award(winner_elo integer, loser_elo integer) returns integer
language sql immutable set search_path='' as $$
  select case when loser_elo - winner_elo >= 300 then 85 else 60 end
$$;
revoke all on function public.duel_winner_award(integer,integer) from public,anon,authenticated,service_role;

create function public.play_friend_duel(actor uuid, invitation uuid, operation text, question_position integer, selected integer)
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
    update public.duel_players set award=0 where duel=invitation;
    if me.score<>rival.score and me.choices<>'{}'::jsonb and rival.choices<>'{}'::jsonb then
      if me.score>rival.score then winner:=me; loser:=rival; else winner:=rival; loser:=me; end if;
      update public.duel_players set award=case when player=winner.player then
        public.duel_winner_award(winner.initial_elo,loser.initial_elo) else 15 end where duel=invitation;
      update public.profiles p set elo=p.elo+dp.award from public.duel_players dp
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
  if status='active' then
    select count(*) into idx from jsonb_object_keys(me.choices);
    packet:=packet || jsonb_build_object('prompt',d.snapshot->idx->>'prompt','options',d.snapshot->idx->'options',
      'position',idx,'deadline',me.deadline,'serverTime',t);
  elsif status='completed' then
    packet:=packet || jsonb_build_object('score',me.score,'otherScore',rival.score,'award',me.award);
  end if;
  return packet;
end;
$$;
revoke all on function public.play_friend_duel(uuid,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.play_friend_duel(uuid,uuid,text,integer,integer) to service_role;

commit;
