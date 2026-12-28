begin;

alter table public.profiles add column appearance text not null default 'system'
  constraint profiles_appearance_allowed check (appearance in ('light', 'dark', 'system'));

grant update (appearance) on public.profiles to authenticated;

commit;
