# Production release runbook

Status, 29 December 2026, 13:50 IST: **database, app and email codes released, live AI switched on, first paid run not yet checked.** All three production steps are approved.

| Step | State |
| --- | --- |
| Backup | Snapshot in schema `release_backup_20261228`, same project, no API access. Does not protect against losing the project |
| Migrations 013, 014, corrected 015, 016 | Applied, ledger `202612250005` to `0016`, player data unchanged |
| App | `260c806` on `main` with live AI, library search and Prism on. To pause all AI, roll back to `dpl_HUKSo8DvC6DBUXvtTdWnziAt9M7q` (`fba7aac`, older layout) and set `ENABLE_LIVE_AI=false` |
| Email | Custom SMTP is on, per the product owner. The three templates send a code. The product owner was asked to set 8 digits and 900 seconds; the saved values are not confirmed |
| Passed live | Signed-out pages, demo lesson, narration, Tamil, quiz, theme locks, refused signed-out and cross-site requests. In production records: sign-up by code with a completed profile, reset code accepted, guest creation, guest upgrade by the earlier email link |
| Open | First paid upload, lesson and narration; guest upgrade by code; saving a new password after a reset code; signed-in features and progress restoration; Safari, Firefox and physical phones |
| Library search, Prism | On since 29 December 2026, 10:18 UTC, deployment `dpl_CUh57ucVyLYK6pjmhGe1UFf8VxNW` (`260c806`). The product owner approved this knowing that the Sarvam retention period for the workspace and Model APIs is unconfirmed. Both passed on the test project with the new layout; a signed-in run on production is not yet checked. To undo, roll back to `dpl_eVqRVj9UGBPsZU9ys61ZX9rDTTMD` and set both flags to false |

The product owner says "Deploy to production" is off in the Supabase GitHub integration. The push of `fba7aac` started no migration run, which agrees. Before that, each push tried migration 001 and failed safely.

The sections below are the plan as written before the release.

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

Migrations go before the app. They add to the Sprint E schema and widen existing checks. The Sprint E build was run against the migrated test database: sign-in, profile, library, Blitz and a two-account duel all work.

## 4. Production app. **Approval**

1. Check Vercel variables by name. `SARVAM_API_KEY` is not listed there yet and is needed before step 5. `ENABLE_LIVE_AI`, `ENABLE_LIBRARY_SEMANTIC_SEARCH` and `ENABLE_PRISM_REVIEW` stay `false`.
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

| Guest sign-in, saved session, own library, and no access to another lesson | Pass |
| All 14 SQL permission suites on the hosted test project | Pass, run by a separate session |

Not tested: sending the guest upgrade email, email sign-up and recovery, Turnstile with this build, Google sign-in, Safari, Firefox and physical phones.

## Live Sarvam evidence, 28 December 2026

Same build with live AI on locally, using original text, a bundled synthetic voice clip and `scrollsensei-test`. No provider call failed.

| Category | Check | Result |
| --- | --- | --- |
| Document AI | English and Hindi PDFs, 2 pages each | Text extracted in about 9 seconds |
| Sarvam 105B | One lesson from each PDF, and recall feedback | Valid lessons with five questions, feedback caught the planted mistake |
| Mayura | English and Hindi lessons into Tamil and Bengali | Pass |
| Bulbul v4 Flash | Two original and two translated tracks | Play in the browser, 78 to 103 seconds long |
| Saaras v4 | Clip through the browser recorder | Exact expected transcript |
| Dictate | Same clip | Cleaned text, saved note survives reload |
| Token Factory | One English and one Hindi search | Hindi query put the matching English chapter first |
| Prism | Mixed and single-gap recalls | General advice, then the correct takeaway |

**Usage: about ₹24 before GST**, calculated from saved usage and published prices, not read from the Sarvam dashboard. Translation ₹11.27 (5,636 characters), Bulbul ₹10.46 (5,230 characters), Document AI ₹2.00 (4 pages), everything else about ₹0.35.

Fixed during this run: the narration Play and Pause label was unreadable in Ink Manga, Shadow Hunter and System. A contrast scan of six pages in all four themes found no other failure.

Minor: narration runs 78 to 103 seconds, shorter than the two minutes the product describes. One refused lesson request took about 21 seconds to show its limit message. Four direct database checks of the same limit answered in under 0.4 seconds, so it was not reproduced.

## Update 260c806, live 29 December 2026

Deployment `dpl_eVqRVj9UGBPsZU9ys61ZX9rDTTMD`, approved by the product owner. No migration and no new environment variable. Signed-out pages, menu, tour, sample lesson and refused signed-out requests passed live at 390 and 1280 pixels. A signed-in lesson on production is not yet checked.

- One-language lessons. `lessonVersions` stores English as version 2 and Hindi as version 3 of the same source, so Blitz and duel limits still count the source once.
- A lesson without a translation shows a notice and never plays its original audio under another language's name.
- Lesson writing: first-try acceptance rose from 3 of 9 (English) and 3 of 7 (English and Hindi) to 25 of 27 across the three formats, measured with sarvam-105b on 29 December 2026 with three short passages. Each paid lesson can now use up to three model calls instead of two.
- New Home, menu, library, avatars, Elo guide and app tour.
- Known limit: translating an older English and Hindi lesson into English can repeat points, because both halves often tell the same facts. A new English lesson reads better.

Rollback: `dpl_FsQQTC4PZd3hAyyzzwFUmA4XyXbS`. Lessons saved as version 2 or 3 stay readable there, though its page treats every lesson as bilingual.

## Live update 8ce83f0

Live since 29 December 2026 as `dpl_B7j8VzyfaXthVVR14AShUfVrsZCh`, on the product owner's yes. No migration and no new environment variable. Undo: `dpl_CUh57ucVyLYK6pjmhGe1UFf8VxNW`.

The push to `main` started no production build, and the cause is unknown. The deployment was created by hand from `main`. A commit's green Vercel status can belong to its branch preview. Treat a release as live only when Vercel lists a production deployment of that commit serving the domain.

- Translating a bilingual lesson first merges both halves into one English explanation with sarvam-105b, up to three tries, then translates that for other languages. Each reply must state which source passages it covers, and near-repeats are refused. Merging passed 8 of 8 real runs in 9 calls on two lessons.
- English translations of bilingual lessons use a new cache version, so the older repeated ones are replaced only when the player asks again. Other saved translations stay.
- Recall feedback speaks to the reader as "you" and credits only what the transcript says. Third-person English replies are retried once.
- Sentences no longer split after titles such as "Mr.".

After a rollback to `260c806`, a translation saved by this version with fewer than four passages shows an error until the app is updated again. Originals are not affected.

## Live update 4bf9237: Elo for finishing a chapter

Live since 29 December 2026 as `dpl_ANhxUhAARrTJn2PubtM3wi1FGyed`, on the product owner's yes. Migration 017 was applied first and all 14 profiles were unchanged. Undo the app: `dpl_B7j8VzyfaXthVVR14AShUfVrsZCh`. A real payment on production has not been seen yet.

- Migration `202612250017_chapter_completion_elo.sql` adds `chapter_completions` and replaces `record_practice_completion()`. The fifth practice answer pays a flat 25 Elo once per player and source, in the same transaction.
- Chapters finished earlier get a zero receipt and pay nothing. The product owner chose this. No profile changes.
- Order: before-count of profiles and total Elo, migration, check that every finished chapter has a receipt and Elo is unchanged, then the app. An answer that lands while the migration runs could miss its receipt, so look for finished chapters without one.
- The app works without the table: lessons open and show no chapter reward.
- App rollback: the database keeps paying 25 Elo while the older text says practice pays none. To stop paying, restore the function from migration 011 in a new migration. Keep the receipts.

Verified on `scrollsensei-test`: four chapters across three test players paid 25 once, four answers paid nothing, a reload paid nothing more, and reaching 150 Elo opened the rank-up. All 15 SQL suites and an upgrade test pass on isolated PGlite.
