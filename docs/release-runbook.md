# Production release runbook

Status, 28 December 2026: **prepared, not run.** Production still serves Sprint E `3d9644f` according to the handoff. Every step marked **Approval** waits for the product owner.

## What is known about production

Project `crdxdpdhxcgjpujlortk`, read on 28 December 2026 through the public API with the publishable key the live site already ships. No rows were read and nothing was written.

| Sign | Result |
| --- | --- |
| `profiles.appearance` (withdrawn 015) | Column does not exist |
| `library_search_*` tables (013) | Not found |
| `duel_players.settlement_elo` (016) | Column does not exist |
| 014, corrected 015, function bodies | Not visible this way |
| Migration ledger | **Not read.** Needs project access |

So the withdrawn 015 is not in the current schema. The ledger must still be read, because a listed `202612250015` would make the corrected 015 be skipped.

## 1. Preflight, read only

Run [release_preflight.sql](../supabase/checks/release_preflight.sql).

- Expected: the baseline row is true, all others false, and the ledger ends at `202612250012`.
- Ledger has no `202612250015`: apply 013, 014, corrected 015, 016.
- Ledger lists `202612250015`: do not edit the ledger or rerun 015. Add the correction as a new `202612250017` migration, rehearse it, then apply 013, 014, 016, 017.
- Anything else unexpected: stop.

## 2. Test environment

A separate Supabase project with migrations 001-016, email and anonymous sign-in, and its own Turnstile setup. Never point tests at production. Run all 14 SQL suites, then the signed-in journeys: guest and permanent sign-in, PDF upload, lesson, translation, narration, practice, Blitz, progression, a two-account duel, library search, recall review, and access from another account.

## 3. Production database. **Approval**

1. Confirm a recent backup or take an export.
2. Apply the missing migrations in order, one at a time. Each file is its own transaction.
3. Rerun the preflight. Compare profile count and total Elo before and after.

Migrations go before the app. They add to the Sprint E schema and widen existing checks. Sprint E running on the migrated database has not been tested yet.

## 4. Production app. **Approval**

1. Check Vercel variables by name. `ENABLE_LIVE_AI`, `ENABLE_LIBRARY_SEMANTIC_SEARCH` and `ENABLE_PRISM_REVIEW` stay `false`.
2. Push the reviewed commit to `main`, which Vercel deploys.
3. Confirm the deployed commit, then check Home, demo, sign-in, a saved lesson, Profile themes and a duel.

## 5. Live AI. **Separate approval**

Turn on `ENABLE_LIVE_AI` first, run one upload, lesson and narration, and check credits used. Then turn on library search and recall review. Daily app-wide caps are in the README.

## Rollback

- **Live AI:** set the flag to `false` and redeploy.
- **App:** promote the previous Vercel deployment. Players who saved System must be moved to `shonen-flame` first, because Sprint E does not know that theme.
- **Database:** leave 013, 014 and 016 in place, since they only add. Reverse 015 only after moving `system` rows to `shonen-flame`.

## Rehearsal evidence

On isolated PGlite, a database at 012 with two players was upgraded through 013-016. Every preflight sign changed as expected and both profiles were unchanged. The preflight also detected the withdrawn 015 when it was applied on purpose. All 14 SQL suites pass. Hosted Supabase has not been used.
