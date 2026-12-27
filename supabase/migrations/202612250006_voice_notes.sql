begin;

create table public.lesson_voice_notes (
  lesson_id uuid not null,
  owner_id uuid not null,
  text text not null check (char_length(btrim(text)) between 1 and 3000),
  updated_at timestamptz not null default now(),
  primary key (lesson_id, owner_id),
  foreign key (lesson_id, owner_id) references public.lessons (id, owner_id) on delete cascade
);

alter table public.lesson_voice_notes enable row level security;
revoke all on public.lesson_voice_notes from public, anon, authenticated;
grant select, insert, update on public.lesson_voice_notes to service_role;

commit;
