# ScrollSensei integration handoff

Codex hands off `feature/codex-integrations` to Claude for integration with `design/claude-polish`. Codex retains final security review, production migrations and Vercel release. Keep `ENABLE_LIVE_AI=false` in production.

## Ready for frontend integration

| Feature | Request and response | Frontend requirements |
| --- | --- | --- |
| Library search | `POST /api/library/search` with `{ query }`. Success returns `{ matches: [{ lessonId, title, topic }], searched, scopeLimited }`. | Submit explicitly with same-origin cookies. Link each result to `/lessons/{lessonId}`. Show empty, limited-scope and paused states. Tell readers the query and selected chapter summary fields go to Sarvam. Keep ordinary browsing available. [Contract](docs/library-semantic-search.md) and [examples](docs/fixtures/library-search.json) |
| Prism review | `POST /api/lessons/{lessonId}/review` with `{ transcript, language }`. Success returns `{ mode: "general" }` or `{ mode: "targeted", takeawayIndex }`. | Offer this after readers confirm or edit their recall. Disclose that the transcript and lesson summary go to Sarvam. A targeted response refers to the zero-based index (0–2) in the displayed takeaway order, including translations. Offer a neutral exercise for general review. Preserve existing feedback, grades, Elo and progress. [Contract and examples](docs/prism-recall-review.md) |

Both routes require a same-origin authenticated session and server-side access checks. Use fixtures while integrating. Give paused, unavailable, cooldown and quota states meaningful copy and leave the rest of learning available. Avoid automatic retries on paid requests.

## Flags, keys and migrations

- Search requires `ENABLE_LIVE_AI=true` and `ENABLE_LIBRARY_SEMANTIC_SEARCH=true`. Review requires `ENABLE_LIVE_AI=true` and `ENABLE_PRISM_REVIEW=true`. Keep all three false in production. Both use the existing server-only `SARVAM_API_KEY`.
- Migration `202612250013_library_semantic_search.sql` adds a service-only owner-scoped lesson embedding cache and atomic quotas. Limits are five requests per player and 50 app-wide per rolling 24 hours, with a 30-second per-player cooldown. Search queries are transient.
- Migration `202612250014_prism_review_quota.sql` adds independent service-only reservations. Limits are three per player and 30 app-wide per rolling 24 hours, with at most one active per player and four globally. The transcript and result are transient.
- The remaining Sarvam investigations below add no app routes or production flags.

## Ranked System theme contract for Claude

Use `202612250015_ranked_system_theme.sql` as the sole migration 015, followed by the existing `202612250016_duel_result_history.sql`. The earlier unreleased appearance migration is superseded. In a disposable database that already ran the old 015, rebuild from the corrected sequence before using it for verification.

Keep Claude’s existing dark System skin and `selected_theme: "system"` contract. The existing owner-scoped profile action validates System using A-Rank, and both database checks accept it only at 1300 Elo or higher. Shonen Flame remains the cream default at every OS setting. Keep temporary demo previews and the existing other rank thresholds. Claude already has the System CSS and selector. Retain those copies in the combined UI. There are no new profile fields, routes or environment variables.

## Completed duel contract for Claude

Migration `202612250016_duel_result_history.sql` records each player's Elo immediately before settlement under the existing settlement locks. The existing `playDuel(id, { action: "status" })` action returns a historical result to either participant after completion and returns no result to outsiders. Reopening cannot award Elo again. No routes, flags or environment variables were added.

Completed payload example for a Giant Slayer promotion:

```json
{
  "state": "completed",
  "isHost": true,
  "host": "Host",
  "guest": "Friend",
  "opponent": "Friend",
  "hostElo": 0,
  "opponentElo": 300,
  "score": 5,
  "otherScore": 0,
  "award": 85,
  "previousElo": 765,
  "totalElo": 850,
  "eloHistory": "settlement",
  "rounds": { "mine": [true, true, true, true, true], "theirs": [false, false, false, false, false] }
}
```

Feed `previousElo` and `totalElo` into the existing `RankProgress` on every completed view. Use `eloHistory: "settlement"` for promotion detection. For a duel settled before migration 016, show `eloHistory: "acceptance"` as the saved acceptance Elo and match award, labeled “Based on Elo at acceptance”. Suppress promotion claims for that fallback because the exact pre-award rating was not recorded. On reopen, display the completed result without replaying promotion effects. Use `guest` for the guest-side name. `opponent` remains the nickname relative to the viewer, while `hostElo` and `opponentElo` identify the two seats at acceptance. Round entries can be `null` for unanswered questions. No answer keys or question history are returned by this payload.

## Verified development usage

One approved EmbeddingGemma 2 request returned four 768-dimensional vectors and ranked the expected synthetic chapter first. Three approved Prism requests produced one targeted recommendation and two abstentions. All used synthetic input. Production still has the six baseline Sarvam categories. The organizer has not confirmed scoring for the development additions. [Organizer rules](https://www.sarvam.ai/year-end-hackathon#points)

## Deferred provider features

- **Content Studio (resolved 29 Dec 2026).** One authorized English-to-Hindi dubbing job of the 19.41-second original completed through the Dubbing API, with the Ishita preset and voice cloning off. The upload address was an Amazon S3 bucket, `saas-prod-studio-app.s3.amazonaws.com`, which the client now accepts by exact host. No Sarvam page naming that host was found. Two earlier job records were never uploaded or started. The result is bundled as `public/audio/walkthrough-hi.mp3` and `walkthrough-hi.vtt` and played by the Home card in `src/components/home/hindi-walkthrough.tsx`. The app makes no live dubbing calls. Listed pricing puts the job at up to ₹13.34 before tax; workspace billing was not checked. [Dubbing API and pricing](https://docs.sarvam.ai/creative/api/dubbing/overview)
- **Voice Agents.** The key authenticated the deployment listing and SDK runtime URL endpoint. A read-only check later identified the corrected 26.555-second web call. The caller channel contained the synthetic clip, but the transcript contained only an assistant message, with no ASR event in the trace. The development probe now waits for greeting completion and playback drain. Live two-way audio still needs verification before adding a frontend feature. [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)
- **Cowork.** Direct lookup confirmed the private ScrollSensei Study Coach is a Cowork-created agent. The session endpoint last returned `409 CHAT_CONFLICT` with `AGENT_NOT_DEPLOYED`, even after the owner opened Deploy configuration. No prompt was sent. Defer further calls until Sarvam confirms API activation for this agent. [Sarvam CLI](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app)

Read the [support questions and request IDs](docs/sarvam-support-diagnostics.md) for the outstanding products. Keep their frontend status unchanged until each passes live verification.

### Local operator tools

The dubbing CLI uses the existing `SARVAM_API_KEY` and requires `ENABLE_WALKTHROUGH_DUB=true` for submission. Current job status remains readable using `npm run dub:walkthrough -- collect "<private output folder>"`. The CLI reserves the folder before submission and stores the job ID and the short-lived upload link, so keep the folder private. `resume` continues an existing job without creating another, and `inspect` describes the upload address without revealing it. The Home player uses segment times copied from the bundled WebVTT, and `npm run test:walkthrough-dubbing` checks that they match. Do not configure the submission flag on Vercel.

The isolated Samvaad probe uses a private `synthetic.wav`, `ENABLE_SAMVAAD_QA=true`, `ENABLE_LIVE_AI=false`, and server-only `SAMVAAD_API_KEY`, `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID` and `SAMVAAD_APP_ID`. The separate Samvaad key stays in the ignored functional worktree `.env.local`. Leave existing `SARVAM_API_KEY` loading in place. The probe has a one-use local marker. Its test uses a fake socket and never contacts Sarvam.

## Verification and combined release checks

This functional branch passed 33 automated tests, lint, typecheck and the production build with live AI off. All 16 migrations and 14 SQL permission suites passed on isolated PGlite using local Auth and Storage stand-ins.

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and all SQL permission suites against the migrated isolated database. Check guest and permanent sessions, cross-owner isolation and paused states in the combined UI. After the combined branch is reviewed, verify Supabase production project `crdxdpdhxcgjpujlortk` and its migration ledger. Apply 013, 014, 015 and 016 in order after 012. Production baseline is Sprint E `3d9644f`. Codex handles the final security review, migration and Vercel smoke tests. Keep paid operations paused.
