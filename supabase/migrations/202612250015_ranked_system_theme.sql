begin;

alter table public.profiles
  drop constraint profiles_theme_allowed,
  drop constraint profiles_theme_unlocked,
  add constraint profiles_theme_allowed check (
    selected_theme in ('shonen-flame', 'ink-manga', 'shadow-hunter', 'system')
  ),
  add constraint profiles_theme_unlocked check (
    selected_theme = 'shonen-flame'
    or (selected_theme = 'ink-manga' and elo >= 150)
    or (selected_theme = 'shadow-hunter' and elo >= 800)
    or (selected_theme = 'system' and elo >= 1300)
  );

commit;
