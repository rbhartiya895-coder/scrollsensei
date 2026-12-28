-- Read only. Run before and after migrations 013-016. Each row is one sign of one migration.
select sign, present from (values
  ('001-012 baseline: friend_duels table', to_regclass('public.friend_duels') is not null),
  ('013: library_search_embeddings table', to_regclass('public.library_search_embeddings') is not null),
  ('013: reserve_library_search function', to_regprocedure('public.reserve_library_search(uuid)') is not null),
  ('014: prism_review allowed', exists (
    select 1 from pg_constraint where conrelid = to_regclass('public.lesson_ai_requests')
      and conname = 'lesson_ai_requests_operation_check' and pg_get_constraintdef(oid) like '%prism_review%')),
  ('015 corrected: System theme allowed', exists (
    select 1 from pg_constraint where conrelid = to_regclass('public.profiles')
      and conname = 'profiles_theme_allowed' and pg_get_constraintdef(oid) like '%system%')),
  ('015 corrected: System theme needs 1300 Elo', exists (
    select 1 from pg_constraint where conrelid = to_regclass('public.profiles')
      and conname = 'profiles_theme_unlocked' and pg_get_constraintdef(oid) like '%1300%')),
  ('015 WITHDRAWN: profiles.appearance column', exists (
    select 1 from pg_attribute where attrelid = to_regclass('public.profiles')
      and attname = 'appearance' and not attisdropped)),
  ('015 WITHDRAWN: profiles_appearance_allowed constraint', exists (
    select 1 from pg_constraint where conrelid = to_regclass('public.profiles')
      and conname = 'profiles_appearance_allowed')),
  ('016: duel_players.settlement_elo column', exists (
    select 1 from pg_attribute where attrelid = to_regclass('public.duel_players')
      and attname = 'settlement_elo' and not attisdropped))
) as checks(sign, present);

-- The ledger. Compare names as well as versions: two different files used version 202612250015.
select version, name from supabase_migrations.schema_migrations order by version;
