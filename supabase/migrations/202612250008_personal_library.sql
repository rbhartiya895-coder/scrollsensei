begin;

alter table public.document_jobs
  add column original_name text check (char_length(original_name) between 1 and 160),
  add column original_saved boolean not null default false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reading-pdfs', 'reading-pdfs', false, 4194304, array['application/pdf']);

create policy "reading PDFs server only" on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'reading-pdfs')
  with check (bucket_id <> 'reading-pdfs');

alter table public.lessons add column read_at timestamptz;

create function public.get_player_library(p_owner_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with recent_books as (
    select id, original_name, original_saved, pages, status, created_at
    from public.document_jobs
    where owner_id = p_owner_id
    order by created_at desc, id desc
    limit 100
  ),
  recent_lessons as (
    select id, title, topic, document_job_id, read_at, status, created_at
    from public.lessons
    where owner_id = p_owner_id and status = 'completed'
    order by created_at desc, id desc
    limit 100
  )
  select jsonb_build_object(
    'books', coalesce((
      select jsonb_agg(to_jsonb(b) - 'created_at' order by b.created_at desc, b.id desc)
      from recent_books b
    ), '[]'::jsonb),
    'lessons', coalesce((
      select jsonb_agg(
        (to_jsonb(l) - 'created_at' - 'status') || jsonb_build_object(
          'answered', (select count(*) from public.lesson_questions q
            join public.lesson_question_answers a on a.question_id = q.id
            where q.lesson_id = l.id)
        ) order by l.created_at desc, l.id desc
      ) from recent_lessons l
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_player_library(uuid) from public, anon, authenticated;
grant execute on function public.get_player_library(uuid) to service_role;

commit;
