# Migrations 015 and 016 on the combined branch

Product owner decision, 28 December 2026: cream stays the default look, System stays a ranked theme unlocked at A-Rank, and Codex's light, dark and system appearance setting is not used.

| Migration | Source | State here |
| --- | --- | --- |
| `202612250015_ranked_system_theme.sql` | `508d219` | Included unchanged, with its SQL suite and unit test |
| `202612250016_duel_result_history.sql` | `351cd6a` | Included unchanged, with its SQL tests |
| `202612250015_profile_appearance.sql` | `9ce0a9e` | Never included. Codex has withdrawn it. |

Only those files were taken from `508d219`. The interface already had the System theme, so its own CSS, selector and theme code are kept.

## Migration 016 does not depend on 015

016 adds `duel_players.settlement_elo` and replaces `play_friend_duel`. It reads `id`, `nickname`, `avatar` and `elo` from `profiles`, never `selected_theme`. The objects it needs come from migrations 001, 007 and 012. It applied cleanly with no 015, and either order gives the same result.

## Migration order

After 012, once the target's migration ledger has been read: 013, 014, 015 (ranked System theme), 016, then the combined app. Codex's handoff gives the same order.

The app also works before 015 and 016 are applied. System can be previewed but not saved, and a reopened duel has no rank bar.

**Codex to confirm before release:** that the withdrawn 015 was never applied to a hosted database. If a ledger lists it, the new 015 would be skipped there, so the correction must be added as `017` instead.

**Rollback of 015:** move any `system` rows to `shonen-flame` before restoring the old checks.

## Evidence

Checked on 28 December 2026 with isolated PGlite and local Supabase stand-ins. Nothing was run against a hosted database.

| Check | Result |
| --- | --- |
| All 16 migrations in order | Apply cleanly, all 14 SQL suites pass |
| 016 with no 015 at all | Applies cleanly, the 13 suites that do not test System pass |
| Signed-in browser, System theme | Locked at 1299 Elo. Saves at 1300 and stays after reload |
| Signed-in browser, reopened duel | Rank bar for both players, no promotion replay, no second award |
| Older duel without a settlement rating | Shows "Based on Elo at acceptance" and no promotion |
| New visitor on a light and a dark device | Cream Shonen Flame on both |
