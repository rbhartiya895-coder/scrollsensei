begin;

create table public.document_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  language text not null check (language ~ '^[a-z]{2,3}-IN$'),
  provider_job_id uuid unique,
  status text not null default 'submitting'
    check (status in ('submitting', 'processing', 'completed', 'failed')),
  failure text check (failure in ('rejected', 'failed', 'partial', 'empty', 'invalid_output',
    'timed_out', 'uncertain', 'unavailable')),
  extracted_text text check (octet_length(extracted_text) between 1 and 524288),
  pages integer check (pages between 1 and 20),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  next_poll_at timestamptz not null default now(),
  check ((status = 'completed') = (extracted_text is not null and pages is not null)),
  check ((extracted_text is null) = (pages is null)),
  check ((status = 'failed') = (failure is not null)),
  check (status not in ('processing', 'completed') or provider_job_id is not null)
);

create index document_jobs_owner_recent_idx on public.document_jobs (owner_id, created_at desc);
create index document_jobs_owner_file_idx on public.document_jobs (owner_id, file_hash, language, created_at desc);
create index document_jobs_recent_idx on public.document_jobs (created_at);

alter table public.document_jobs enable row level security;
revoke all on table public.document_jobs from public, anon, authenticated;
grant select, insert, update on table public.document_jobs to service_role;
grant select (id) on table public.profiles to service_role;

create function public.reserve_document_job(p_owner_id uuid, p_file_hash text, p_language text)
returns table (job_id uuid, is_new boolean, refusal text)
language plpgsql
set search_path = ''
as $$
declare
  existing_id uuid;
begin
  -- Serialize the daily spend check and insert across all app instances.
  perform pg_catalog.pg_advisory_xact_lock(318715, 1);

  if not exists (select 1 from public.profiles where id = p_owner_id) then
    return query select null::uuid, false, 'profile_required'::text;
    return;
  end if;

  select id into existing_id from public.document_jobs
  where owner_id = p_owner_id and file_hash = p_file_hash and language = p_language
    and (status <> 'failed' or failure in ('uncertain', 'timed_out'))
  order by created_at desc limit 1;
  if found then
    return query select existing_id, false, null::text;
    return;
  end if;

  if exists (select 1 from public.document_jobs where owner_id = p_owner_id
    and ((status = 'processing' and expires_at > now())
      or (status = 'submitting' and created_at > now() - interval '25 seconds'))) then
    return query select null::uuid, false, 'active_job'::text;
    return;
  end if;

  if (select count(*) from public.document_jobs where owner_id = p_owner_id
      and created_at > now() - interval '24 hours') >= 3
    or (select count(*) from public.document_jobs where created_at > now() - interval '24 hours') >= 60 then
    return query select null::uuid, false, 'daily_limit'::text;
    return;
  end if;

  insert into public.document_jobs (owner_id, file_hash, language)
  values (p_owner_id, p_file_hash, p_language) returning id into existing_id;
  return query select existing_id, true, null::text;
end;
$$;

revoke all on function public.reserve_document_job(uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_document_job(uuid, text, text) to service_role;

create function public.claim_document_poll(p_owner_id uuid, p_job_id uuid)
returns timestamptz
language sql
set search_path = ''
as $$
  update public.document_jobs
  set next_poll_at = now() + interval '40 seconds'
  where id = p_job_id and owner_id = p_owner_id and status = 'processing'
    and next_poll_at <= now() and expires_at > now()
  returning next_poll_at;
$$;

revoke all on function public.claim_document_poll(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_document_poll(uuid, uuid) to service_role;

commit;
