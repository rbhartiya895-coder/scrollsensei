# Database changes needed from Codex

Product owner decision, 28 December 2026: take only the duel rank bar fix from Codex's newer commits. Keep the cream look as the default and System as a ranked theme unlocked at A-Rank. Do not use migration 015 in its current form.

| Migration | State on `design/claude-polish` |
| --- | --- |
| `202612250015_profile_appearance.sql` (`9ce0a9e`) | Not included. Needs replacing with the correction below. |
| `202612250016_duel_result_history.sql` (`351cd6a`) | Included unchanged, with its SQL tests. |

## Corrected migration 015: save the System theme

Migration 001 allows only `shonen-flame`, `ink-manga` and `shadow-hunter` in `profiles.selected_theme`. The interface and `updatePlayerProfile` already accept `system` and check the rank on the server, so the save fails only in the database.

Replace the file with `202612250015_system_theme.sql`:

```sql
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
```

- No `appearance` column, grant or default. The default theme stays `shonen-flame`.
- Existing rows already satisfy the new checks. No route or interface change is needed.
- Tests to add in `supabase/tests/blitz_elo_permissions.sql`: `system` refused at 1299 and saved at 1300, and an unknown theme still refused.
- Rollback: move any `system` rows to `shonen-flame` before restoring the old checks.

Codex also needs to withdraw the rest of `9ce0a9e` from its branch: `appearance.css`, the `data-appearance` attribute, the appearance selector, the schema and profile column list, and `profile_appearance_permissions.sql`. Otherwise a later merge brings them back, and `profileColumns` would request a column that does not exist, which makes every profile unavailable.

## Migration 016 does not depend on 015

016 adds `duel_players.settlement_elo` and replaces `play_friend_duel`. It reads `id`, `nickname`, `avatar` and `elo` from `profiles`, never `appearance` or `selected_theme`. The objects it needs come from migrations 001, 007 and 012.

## Proposed order

After 012, once the target's migration ledger has been read:

1. `013` library semantic search
2. `014` Prism review quota
3. `015` corrected System theme
4. `016` duel result history
5. The combined app

Migrate before releasing the app. The app also works before 015 and 016: System can be previewed but not saved, and a reopened duel has no rank bar.

If the ledger of any database already lists the old 015, do not edit it. Add the correction as `017` there and on the branch, and drop the unused column in a separate reviewed migration. If 016 must ship before the corrected 015 is ready, number the correction `017` too, so that no migration is applied out of order.

**Codex to confirm:** whether the old 015 was applied to any hosted database, and the final file name.

## Evidence

Checked on 28 December 2026 with isolated PGlite and local Supabase stand-ins. Nothing was run against a hosted database.

| Check | Result |
| --- | --- |
| 016 applied with no 015 at all | Applies cleanly, all 13 SQL suites pass |
| Corrected 015 before 016 | Applies cleanly. `system` refused at 1299, saved at 1300, unknown theme refused, default still `shonen-flame` |
| Corrected 015 applied after 016, as `017` would be | All 13 SQL suites pass |
| Signed-in browser, with the corrected 015 | System saves at A-Rank and stays after reload |
| Signed-in browser, 016 only | Reopened duel shows the rank bar for both players and does not replay the promotion |
| Older duel without a settlement rating | Shows "Based on Elo at acceptance" and no promotion |

The corrected 015's own SQL tests are not in the repository yet.
