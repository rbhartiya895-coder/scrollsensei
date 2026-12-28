# Production release runbook

Status, 28 December 2026: **prepared, not run.** Production still serves Sprint E `3d9644f` according to the handoff. Every step marked **Approval** waits for the product owner.

## What is known about production

Project `crdxdpdhxcgjpujlortk`, read on 28 December 2026. No player rows were read and nothing was written.

| Sign | Result |
| --- | --- |
| `profiles.appearance` and its constraint (withdrawn 015) | Do not exist, and no public table has a dropped column |
| Signs of 013, 014, corrected 015 and 016 | All absent |
| Sprint E baseline (`friend_duels`) | Present |
| Migration ledger | `202612250005` to `202612250012` only |

The missing 013, 015 and 016 objects were first seen through the public API. The ledger and full preflight were then read by a separate read-only session with project access, which reported these results.

**Conclusion:** the withdrawn 015 is not recorded and left no trace. The path is 013, 014, corrected 015, 016. No 017 is needed.

**001 to 004 are not in the ledger**, although their objects exist. `supabase db push` could treat them as missing and rerun them, so do not use it on production. Apply only the four new files, one at a time. Leave 001 to 004 unrecorded: `supabase migration repair` would write to the production ledger and is not needed for this release.

After each file, check that the ledger holds the repository version, such as `202612250013`. Some tools record the time of application instead.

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

## Signed-in test evidence, 28 December 2026

Production build of `design/claude-polish` on localhost, connected to the hosted `scrollsensei-test` project with live AI off. Two synthetic accounts, created as already confirmed. Lessons were test data inserted directly, not generated.

| Area | Result |
| --- | --- |
| Password sign-in, wrong password, onboarding gate, sign-out | Pass |
| Profile, theme, Elo and streak after reload and on a new device | Pass |
| Perfect Blitz: 0 to 190 Elo, D-Rank promotion, no reward on reload | Pass |
| Theme locks at D-Rank, Ink Manga saves, locked System refused by the database | Pass |
| Two-account duel: +60 and +15, rank bar for both on reopen, no second award | Pass |
| Practice 5 of 5, no Elo, one daily credit, chapter then closed to Blitz | Pass |
| Another player or a signed-out visitor using a lesson, its Blitz or audio | Refused |
| Changing Elo or another profile, reading private tables, calling server functions from a browser | Refused |
| PDF upload, lesson, search and recall review with live AI off | Paused |

Not tested yet: guest sign-in and upgrade, email sign-up and recovery, Turnstile, Google sign-in, Sarvam features, Safari, Firefox and physical phones.
