# Database changes needed from Codex

Two issues found during the combined-branch review come from the database, not the interface. Neither change is in `supabase/migrations`, because Codex owns migrations and their order. The production ledger must be checked before either is applied.

Both drafts were run on isolated PGlite after migrations 001 to 014. See [Evidence](#evidence).

## Status after Codex commit 7ccca47

Codex pushed migrations 015 and 016 while this review was running. They were read but are not merged here.

- **Request 2 is covered by migration 016.** It records the same value as `settlement_elo` and returns `previousElo`. Do not apply the draft below as well. Older duels return the acceptance Elo marked `acceptance`, which the interface must label or hide.
- **Request 1 is still open.** Migration 015 adds a separate `light | dark | system` appearance, where `system` follows the device. The `system` theme here is a different thing: the dark look the product owner asked for as an unlock after Shadow Hunter. The integration handoff asks for it to be removed from the ranked themes. Keep it until the product owner decides.
- **Default appearance.** Migration 015 defaults every player to `system`, so a device in dark mode would no longer show the original cream look. The product owner asked for that look to stay the default.

## 1. Save the System theme

**Symptom.** A player at A-Rank (1300 Elo) can preview System, but saving it shows the normal save error and keeps the old theme.

**Cause.** Migration 001 creates two checks on `profiles.selected_theme`. Both list only `shonen-flame`, `ink-manga` and `shadow-hunter`. The interface and `updatePlayerProfile` already accept `system` and check the rank on the server, so the update reaches the table and is refused there.

**Change.**

```sql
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
```

No grant, policy, route or interface change is needed. Existing rows already satisfy the new checks.

**Tests to add** in `supabase/tests/blitz_elo_permissions.sql`: `system` refused at 1299 and saved at 1300, and an unknown theme still refused.

**Rollback.** Move any `system` rows to `shonen-flame` before restoring the old checks.

A-Rank is the interface's reading of "after Shadow Hunter". If the product owner picks another rank, change 1300 here and `unlockRank` in `src/config/themes.ts` together.

## 2. Return the Elo from before a duel award

**Symptom.** The rank bar appears right after a live duel but is missing when the finished duel is reopened.

**Cause.** The bar needs the Elo from just before the award. During a live round the page uses the profile it already holds. A reopened page has only the result, and `play_friend_duel` does not return the earlier Elo.

`duel_players.initial_elo` cannot be used. It is the snapshot from acceptance, up to 48 hours earlier, and a Blitz in between changes the player's Elo. Current Elo minus the award is wrong for the same reason after any later round.

**Change.** Record the value when the duel settles, then return it to that player only.

First add a column:

```sql
alter table public.duel_players add column elo_before integer check (elo_before >= 0);
```

Then recreate `play_friend_duel` with two edits. The participating profiles are already locked at this point.

Edit A, replace this line in the settlement block:

```sql
    update public.duel_players set award=0 where duel=invitation;
```

with:

```sql
    update public.duel_players dp set award=0, elo_before=p.elo from public.profiles p
      where dp.duel=invitation and p.id=dp.player;
```

Edit B, replace this line in the `completed` packet:

```sql
    packet:=packet || jsonb_build_object('score',me.score,'otherScore',rival.score,'award',me.award);
```

with:

```sql
    packet:=packet || jsonb_build_object('score',me.score,'otherScore',rival.score,'award',me.award)
      || jsonb_strip_nulls(jsonb_build_object('previousElo',me.elo_before));
```

Keep the function's `security definer`, empty `search_path` and service-role-only grant. `DuelView.previousElo` already exists and the interface already uses it, so no TypeScript change is needed.

**Duels that finished before this change** have no recorded value. The field is left out and the bar stays hidden, which is correct. Do not estimate it.

**Tests to add** in `supabase/tests/friend_duel_permissions.sql`: each player gets their own `previousElo`, it does not change on repeated `status` calls or after a later Elo change, a tie returns it with a zero award, and it is absent before the duel is completed.

**Not covered.** The player who finishes first and comes back later sees the bar but not the rank-up animation, because the page only plays it for a round finished on that visit. Playing it once on return would need a stored "result seen" marker, if the product owner wants it.

## Evidence

Checked on 28 December 2026 with local Supabase stand-ins. Nothing was run against a hosted database.

| Check | Without the changes | With both changes |
| --- | --- | --- |
| Save System at 1300 Elo, then reload | Save error, theme stays Shonen Flame | Saved, still System after reload |
| Save System at 1299 Elo | Locked in the interface | Locked in the interface and refused by the database |
| Reopen a finished duel, host and invited player | No rank bar | Rank bar for both, with each player's own Elo |
| `previousElo` after a Blitz between acceptance and settlement | Not returned | The Elo from just before the award |
| `previousElo` after a later Elo change, and on a tie | Not returned | Unchanged, and returned with a zero award |
| Existing 13 SQL suites | Pass | Pass |

The new SQL tests listed above are not written yet.
