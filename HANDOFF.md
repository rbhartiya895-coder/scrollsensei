# ScrollSensei shared handoff

## Worktrees and ownership

| Owner | Directory under C:/Users/Rishabh/Documents | Branch |
| --- | --- | --- |
| Claude | scrollsensei-ui | design/claude-polish |
| Codex | scrollsensei-functional | feature/codex-integrations |

Both branches start from verified main `3d9644f9a44d8cfe397e0a38bddc1db8327471be`. Each agent commits and pushes its own branch. Claude owns UI, motion, styling, responsive design and UX. Codex owns backend behavior, APIs, Sarvam, migrations, security, tests, integration and releases. Align on component props, events, shared types and API contracts before editing across that boundary. Codex alone integrates reviewed changes into main after regression checks and handles production. Communicate blockers, required decisions and milestone completions.

## Architecture and shipped features

Next.js App Router, TypeScript, React and Tailwind/CSS on Vercel. Supabase handles guest and permanent auth, profiles, owner-scoped PostgreSQL and private PDF/audio storage. Turnstile guards guest signup. Server routes and SQL functions validate and enforce ownership, deadlines and atomic rewards. Sarvam calls live in `src/lib/sarvam` and their server-side feature modules.

Sprint E is live with mandatory onboarding, private PDF/lesson library, multilingual Read/Visual/Listen lessons, practice, timed Blitz, Elo and ranks, IST streaks and shields, asynchronous friend duels, Flex Card PNG export and segment captions. The public demo bundles eleven localized language tracks plus the original bilingual track. New paid generation is paused in production.

## Local setup

Use Node.js 24.x and run these in each worktree. Set `NEXT_PUBLIC_APP_URL` to the exact browser origin for that worktree.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev -- --port 3000  # Use 3001 for a simultaneous second server
```

The public demo can run without private credentials. Auth and persistence QA use a separate Supabase project. See [environment template](.env.example) and [README](README.md) for configuration.

- Public: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
- Server only: `SUPABASE_SERVICE_ROLE_KEY`, `SARVAM_API_KEY`, `ENABLE_LIVE_AI`, `ENABLE_GOOGLE_AUTH`, optional `BULBUL_MODEL`. Keep production `ENABLE_LIVE_AI=false` and Google sign-in disabled until configured. The Turnstile secret stays in Supabase Auth. Each worktree has its own ignored environment file.

## Codex integration on design/claude-polish

Merges `feature/codex-integrations` at `1a8da1e`, then the diagnostic checkpoint `d7c92ab`, with no conflicts and adds the interface for its two features. No route, SQL or migration changed after the merge. Nothing is deployed and all three AI flags stay off.

| Feature | Where | Behaviour |
| --- | --- | --- |
| Library search by meaning | `/library`, `src/components/library/library-search.tsx` | Runs only on submit. Up to five ranked links to lessons, a notice when only the newest 20 were searched, and a 30 second wait after each paid attempt. |
| Targeted recall review | Voice Recall, `src/components/learning/recall-review.tsx` | Appears once a recall has text. Shows the chosen takeaway or a whole-chapter exercise. Never changes grades, Elo, streaks or completion. |

`librarySearchEnabled()` and `recallReviewEnabled()` in `src/lib/deployment.ts` hide each feature unless its own flag and an explicit `ENABLE_LIVE_AI=true` are set. If a flag is turned off while a page is open, the page shows the paused message from the route. `/motion-lab` shows every state with sample data and returns 404 in production.

### Verified on 28 December 2026

- 32 automated tests in ten suites, typecheck, lint and production build.
- All 14 migrations and 13 SQL permission suites on isolated PGlite with local Auth and Storage stand-ins.
- Signed-in Chrome walks at 360, 390 (reduced motion) and 1280 pixels, in English and Hindi and in three saved themes. These used the real routes and migrations with local Supabase and Sarvam stand-ins.
- In the same setup: a perfect Blitz, a two-player duel, their Elo awards and the rank-up evolution after each.
- With the flags off, both features are hidden, both routes answer `paused` and no provider call is made.

Not verified: real Sarvam answers and match quality, hosted Supabase, Turnstile, Safari, Firefox and physical phones.

### Voice Agents: Explain it back

The lesson page shows a live voice conversation when `ENABLE_LIVE_AI` and `ENABLE_VOICE_COACH` are both `true`. The code is in `src/components/learning/voice-coach.tsx`, `src/lib/lessons/coach-*.ts` and `src/app/api/lessons/[id]/coach`. It needs migration 018 and the four `SAMVAAD_` values. To switch it off, set `ENABLE_VOICE_COACH=false` and redeploy.

Verified on 29 December 2026, on a local production build against `scrollsensei-test`: one real microphone conversation in English on desktop, 80 seconds and 11 messages with no reported failure. The agent used the chapter details the app sent. Automated tests, all 18 migrations and 16 SQL suites on isolated PGlite also pass.

Not verified: phones, Safari, Firefox, a Hindi conversation, the End button and the 2 minute 50 second stop on a real call, and actual credit charges. This section records local evidence. Check the live site separately after each release.

Two limits of the SDK: it prints its short-lived connection address to the reader's own browser console, and it leaves a small timer running until the page closes.

### Content Studio and Cowork

Neither appears in the interface, and nothing under `src/app` or `src/components` imports their code. Keep it that way until a successful live verification is recorded for each one.

### System theme

Migration 015 from `508d219` lets a player save System at 1300 Elo or above. Cream stays the default on every device. The migration order and one check for Codex before release are in [migrations 015 and 016](docs/codex-database-requests.md). This replaces the request in the "Third UI pass" section below.

### Duel result history

`351cd6a` (migration 016) is included without migration 015, which it does not need. A reopened duel now shows each player's rank bar without replaying the promotion. Duels settled before migration 016 say "Based on Elo at acceptance" and never claim a promotion. The rival's rank and the round comparison now have server data too. The ghost pace bar still has none.

### Fixed in the interface

In a duel, the invited player saw the host's name on both sides. `play_friend_duel` returns the other player as `opponent` to both sides, and the page now reads it that way.

## Third UI pass on design/claude-polish: original theme, fox evolution

Awaiting product owner review. No server code, SQL or migration changed. The validated theme list in `src/config/themes.ts` gained one id.

### Needs Codex before release

**Saving the System theme.** The new theme id `system` unlocks at A-Rank (1300 Elo). The database constraints on `profiles.selected_theme` still allow three ids, so an A-Rank player who equips System gets the normal "could not save" message and keeps their old theme. Previewing works. Migration 001 defines both checks. A new migration needs to:

- add `'system'` to `profiles_theme_allowed`
- add `or (selected_theme = 'system' and elo >= 1300)` to the unlock check that follows it
- extend `supabase/tests/blitz_elo_permissions.sql` with 1299 refused and 1300 allowed

The product owner said "after Shadow Hunter". A-Rank is the reading used here, because it is the next rank.

### Shared interfaces changed

| Area | Change |
| --- | --- |
| Theme `shonen-flame` | Named Shonen Flame again, with the original cream look. Still the default, so saved profiles need no change. |
| Theme `system` | The dark look from the second pass, under its own id. |
| `src/config/mascot.ts`, `src/assets/mascot` | Six fox forms, one per rank. `node scripts/build-mascot.mjs` rebuilds the artwork from `sensei-fox.webp`. |
| `PromotionModal` | Plays the evolution from the old form to the new one, about 2.4 seconds. A tap skips it. Reduced motion shows the new form at once. |
| `FlexCardData` | Optional `foxRank` on duel, Blitz and streak cards. Without it the card uses the player's saved rank. |

After a duel the evolution uses the Elo the page held during the round, until `previousElo` arrives. See the table below.

## Second UI pass on design/claude-polish: System interface

Awaiting product owner review. No API route, server action body, SQL, migration or AI setting changed. One dependency was added: `@fontsource-variable/oxanium` (OFL-1.1), the display font.

What the owner asked for and is done in the interface: isolated round clock, transform/opacity-only motion, dark System theme, new Home and top bar, EN/HI interface switch, one-tap Blitz answers with automatic finish, correct opponent name, Elo bar that moves after a round, full-screen rank-up alert, practice combo tiers and four 1080×1920 Flex Cards.

### Needs Codex, in priority order

The interface already reads every optional field below and hides that part until the field arrives. Only the motion lab and the public demo round supply them today.

| Request from the owner | What is missing | Suggested contract |
| --- | --- | --- |
| Pause the 60 seconds between questions | The server owns the deadline. The page can only hold the displayed clock while an answer is saving, then it corrects itself to the server's time. | Credit a small, capped allowance per saved answer (about 300ms) to the Blitz and duel deadline in the same transaction that saves the answer. |
| Right or wrong flash in a scored Blitz | AGENTS.md says to reveal results only after finalization, so the API returns none and the page shows a neutral lock. **This is a rule change for the owner to confirm.** | `verdicts?: Record<questionId, boolean>` in the `active` state of `blitzState`, only for answers already saved. Never send the correct option early. |
| Rival's rank in the VS header | `play_friend_duel` returns names only | `hostElo`, `opponentElo` in `DuelView`, from the acceptance snapshot |
| Ghost pace bar | No answer timing is returned | `otherPace: number[]`, seconds into the rival's own round for each answer. Must not say which were right. |
| Round-by-round comparison | Only totals are returned | `rounds: { mine, theirs }` of `(boolean \| null)[]`, once the duel is settled |
| Exact Elo movement after a duel | The page uses the profile Elo it held during the round, so a reopened result has no bar | `previousElo` from the reward receipt |
| Rematch | One attempt per source, so the button opens the library to pick a fresh chapter | A rematch invitation on a new source, if wanted |
| XP | Not stored. The page counts it for the visit and says so. | A stored, idempotent XP total, if XP should last |
| Clear time with a decimal | `remainingSeconds` is whole seconds, so cards show whole seconds | Tenths in the finished state |
| "Top 5% this week" on the streak card | No weekly ranking exists. The card shows the saved best streak instead. | A real weekly percentile |

Demo question explanations exist in one language only, so a Hindi demo round still explains some answers in English.

### Shared interfaces changed

| Area | Change |
| --- | --- |
| `ranks.json` | New aura colors. Thresholds and titles are unchanged. |
| `LanguageProvider`, `src/config/ui-text.ts` | Interface text in English and Hindi, chosen by the `scrollsensei.lang` cookie. Separate from `preferred_language`. Library, auth, profile and voice screens are still English. |
| `QuizClock` | Owns its own ticks. Pass `clock` from `startClock(deadline, serverTime)`. |
| Home | Reads `readLibrary` for signed-in players to offer Continue. The PDF workspace appears only when `ENABLE_LIVE_AI=true`. |
| `/demo/blitz` | New public round graded by `/api/demo/answer`. Timed in the browser, never saved, no Elo. |
| `FlexButton`, `src/lib/flex` | Card data is a union of rank, duel, blitz and streak. The canvas code and artwork load only when a card opens. |

## First UI motion pass

### Shared interfaces Codex should know about

| Area | Change |
| --- | --- |
| `ButtonLink` | Uses `next/link` with `prefetch={false}`, so the root layout now stays mounted between pages. `#` anchors and `/auth` links still render a plain `<a>`. |
| `PageStage` in the root layout | Plays a short entrance on each page. It also reloads `/lessons`, `/library` and `/challenges` pages on browser Back/Forward, because the router would restore answers and notes as they were on first load. |
| `ProfileProvider` | Code unchanged, but its state now survives navigation. After a mutation that changes Elo, streak or theme outside `saveProfile`, call `router.refresh()` as Blitz, duels and practice do. |
| `Progress` | Renders `<div role="progressbar">`. `value`, `max` and `label` are required. |
| `LessonQuiz` | Shows one question at a time. Same props, endpoint and payload. Still refreshes once when the fifth answer is saved. |
| `ChapterBlitz`, `DuelRoom` | New optional `request` / `play` props, defaulting to the real API route and server action. Only the motion lab passes them. |
| `BlitzRewardDetails` | Optional `celebrate`, true only when the round was played during this visit. |
| Theme preview | Cleared when the path changes, which full page loads used to do. |

Tokens live in `src/app/globals.css`, component styles in `src/app/system.css` and movement in `src/app/motion.css`, loaded in that order. Durations and easing are described at its top. All movement stops under `prefers-reduced-motion`.

`/motion-lab` shows Blitz, a rank-up, a duel, every Flex Card and the mascot with sample data for local review. It returns 404 in production builds.

Captions are unchanged. They follow saved segment boundaries and make no word-level claim.

### Still to verify with an isolated Supabase project

Signed-in Blitz, duel, library and profile screens against real data, login and logout with the persistent layout, Turnstile guest signup, Safari and Firefox, and a physical phone.

## Production and verification

[Production app](https://scrollsensei.vercel.app) serves [Sprint E 3d9644f](https://github.com/rbhartiya895-coder/scrollsensei/commit/3d9644f9a44d8cfe397e0a38bddc1db8327471be). Supabase project `crdxdpdhxcgjpujlortk` has ledger entries `202612250005`–`202612250012`. In order, they cover lesson languages and AI, voice notes, onboarding, library, Blitz, Elo, daily progress and duels. The schema already has 001–004, which predate the ledger. Apply 001–012 to a fresh isolated database. Verify the production ledger and schema before applying any new migration.

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and the SQL suites in `supabase/tests` on the migrated test database. Sprint E passed 24 automated tests and 11 SQL suites, with permission suites also checked in production using rollback. Verify desktop/mobile, keyboard and reduced motion, auth/ownership, demo audio and progression on affected changes. Review branch diffs against `origin/main` after `git fetch origin`. Codex integrates reviewed changes, runs regression checks, applies verified migrations in order and pushes the approved integration commit to `main` for Vercel. Confirm the canonical deployment SHA, the AI flag and hosted smoke tests. Paid checks require an isolated environment and explicit usage limits.

Deferred: hosted recovery and fresh-account onboarding, guest conversion, broader cross-device persistence, full two-real-account duel UI, and device-native share sheets. Caption timing uses saved segments. Word alignment is unavailable in current recordings. New paid PDF, lesson and audio processing are off on production. Sprint E QA fixtures were removed.

## Sarvam eligibility and access

The official hackathon page lists **eleven** named categories. Eligible features must actually use the product in public project code. Its FAQ also says Beta Testers access is emailed. Product category, published API availability and this project's entitlement are separate checks. [Official product list and scoring](https://www.sarvam.ai/year-end-hackathon#points) · [Official FAQ](https://www.sarvam.ai/year-end-hackathon/faq)

The project reported seven integrations. Repo evidence maps to six organizer categories: **Document AI** for PDF parsing, **Sarvam 105B** for lessons and recall feedback, **Bulbul** for narration, **Mayura / Sarvam Translate** for lesson translation, **Saaras** for recall transcription, and **Dictate** for editable voice notes. Check the seventh reported entry against the submission record. The organizer groups Mayura and Sarvam Translate, groups dubbing and voice cloning under Content Studio, and lists Token Factory separately from Sarvam 105B. A 105B call alone cannot establish separate Token Factory usage for this audit. See [Sarvam adapters](src/lib/sarvam) and [Sprint A feature evidence](README.md#sprint-a).

| Remaining category | Documented access and practical use |
| --- | --- |
| Token Factory | Sarvam-key access is documented for serverless EmbeddingGemma 2. A private semantic search for saved chapters would add a distinct library capability. Confirm that this model qualifies under the organizer's Token Factory category and test relevance across lesson languages. [Embeddings API](https://docs.sarvam.ai/api/token-factory/embeddings-api) |
| Sarvam Prism | The documented Decisions API accepts a Sarvam key. Use calibrated recall diagnosis to choose a targeted review exercise, with an abstention path and no effect on grades or Elo. Validate against the existing 105B feedback for added learning value. [Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism) |
| Content Studio | The documented asynchronous Dubbing API uses a subscription key. Localize an original reading walkthrough that already has speaker audio. Confirm beta access and media rights. Dubbing and voice cloning share this category. [Dubbing API](https://docs.sarvam.ai/api-reference/creative-agents-dubbing/create-dub) |
| Voice Agents | Built as Explain it back, a spoken conversation about a saved chapter in the browser. See "Voice Agents: Explain it back" above for what is verified. No telephony. [Voice Agents](https://docs.sarvam.ai/voice-agents/overview) |
| Cowork | The workspace product supports agents, skills and connectors. Public Cowork app invocation from ScrollSensei is unverified. A reader-triggered book club briefing using explicitly selected notes could be useful if approved workspace access and a supported code path exist. Confirm eligibility with organizers before treating Managed Agents as Cowork. [Cowork use cases](https://docs.sarvam.ai/cowork/use-cases/overview) · [Managed Agents distinction](https://docs.sarvam.ai/managed-agents/cli/commands) |

The API review used documentation only. Account entitlements and candidate outcomes remain untested. Document layout translation belongs to the existing Document AI family in the organizer list. A new integration needs a distinct user benefit, documented access and representative verification before reporting it.

## Functional worktree

The [library search integration note](docs/library-semantic-search.md) records the current Sarvam audit, library search contract, front-end fixtures and verification. The production baseline above still applies.

The [Prism recall review note](docs/prism-recall-review.md) records the opt-in review endpoint, synthetic fixtures, usage evidence and migration 014. No production rollout is implied.
