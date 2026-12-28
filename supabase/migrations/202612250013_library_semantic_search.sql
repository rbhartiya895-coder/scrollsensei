begin;

create table public.library_search_embeddings (
  lesson_id uuid not null,
  owner_id uuid not null,
  content_key text not null check (content_key ~ '^[0-9a-f]{64}$'),
  embedding real[] not null check (
    array_ndims(embedding) = 1 and cardinality(embedding) = 768
    and array_position(embedding, null) is null
  ),
  primary key (owner_id, lesson_id),
  foreign key (lesson_id, owner_id) references public.lessons (id, owner_id) on delete cascade
);

create table public.library_search_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null
);

create index library_search_requests_recent_idx on public.library_search_requests (requested_at);

alter table public.library_search_embeddings enable row level security;
alter table public.library_search_requests enable row level security;
revoke all on table public.library_search_embeddings, public.library_search_requests from public, anon, authenticated;
grant select, insert, update on table public.library_search_embeddings to service_role;
grant select, insert, delete on table public.library_search_requests to service_role;

create function public.reserve_library_search(p_owner_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  reserved_at timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(318715, 13);
  reserved_at := pg_catalog.clock_timestamp();

  if not exists (select 1 from public.profiles where id = p_owner_id) then
    return 'profile_required';
  end if;
  if exists (
    select 1 from public.library_search_requests
    where owner_id = p_owner_id and requested_at > reserved_at - interval '30 seconds'
  ) then
    return 'cooldown';
  end if;

  delete from public.library_search_requests where requested_at <= reserved_at - interval '24 hours';
  if (select count(*) from public.library_search_requests where owner_id = p_owner_id) >= 5
    or (select count(*) from public.library_search_requests) >= 50
  then
    return 'daily_limit';
  end if;

  insert into public.library_search_requests (owner_id, requested_at) values (p_owner_id, reserved_at);
  return 'reserved';
end;
$$;

revoke all on function public.reserve_library_search(uuid) from public, anon, authenticated;
grant execute on function public.reserve_library_search(uuid) to service_role;

commit;
