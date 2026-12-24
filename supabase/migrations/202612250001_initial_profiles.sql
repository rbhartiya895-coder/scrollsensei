begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  elo integer not null default 0,
  streak_days integer not null default 0,
  longest_streak integer not null default 0,
  streak_shields integer not null default 0,
  last_blitz_date date,
  preferred_language text not null default 'en',
  selected_theme text not null default 'shonen-flame',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_nickname_valid check (
    char_length(nickname) between 2 and 24
    and nickname !~ '^[[:space:]]|[[:space:]]$|[[:cntrl:]]'
  ),
  constraint profiles_nonnegative_progress check (
    elo >= 0 and streak_days >= 0 and longest_streak >= 0 and streak_shields >= 0
  ),
  constraint profiles_longest_streak_valid check (longest_streak >= streak_days),
  constraint profiles_language_allowed check (preferred_language in ('en', 'hi', 'hinglish')),
  constraint profiles_theme_allowed check (selected_theme in ('shonen-flame', 'ink-manga', 'shadow-hunter')),
  -- Keep these thresholds aligned with src/config/ranks.json and src/config/themes.ts.
  constraint profiles_theme_unlocked check (
    selected_theme = 'shonen-flame'
    or (selected_theme = 'ink-manga' and elo >= 150)
    or (selected_theme = 'shadow-hunter' and elo >= 800)
  )
);

create function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_profile_updated_at() from public, anon, authenticated;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_profile_updated_at();

alter table public.profiles enable row level security;

-- Remove table-level INSERT and UPDATE before granting individual writable columns.
revoke select, insert, update, delete, truncate, references, trigger
  on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, nickname) on table public.profiles to authenticated;
grant update (nickname, preferred_language, selected_theme) on table public.profiles to authenticated;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_insert_own
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

commit;
