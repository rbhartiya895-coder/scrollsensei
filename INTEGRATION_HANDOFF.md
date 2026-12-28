# ScrollSensei integration handoff

Codex develops on `feature/codex-integrations`. Claude owns combining frontend and backend work. Codex retains final security review, production migrations and Vercel release. Keep `ENABLE_LIVE_AI=false` on production.

## API contracts

| Feature | Request and response | Frontend requirements |
| --- | --- | --- |
| Library search | `POST /api/library/search` with `{ query }`. Success returns `{ matches: [{ lessonId, title, topic }], searched, scopeLimited }`. | Submit explicitly with same-origin cookies and link results to `/lessons/{lessonId}`. Show empty, limited-scope and paused states. Disclose that the query and selected chapter summary fields go to Sarvam. Keep ordinary browsing available. [Contract](docs/library-semantic-search.md) and [examples](docs/fixtures/library-search.json) |
| Prism review | `POST /api/lessons/{lessonId}/review` with `{ transcript, language }`. Success returns `{ mode: "general" }` or `{ mode: "targeted", takeawayIndex }`. | Offer optional review after the reader confirms or edits their recall. Disclose the transcript and lesson summary transfer to Sarvam. Use the returned zero-based index (0–2) in the displayed takeaway order, including translations. Give a neutral exercise for general review. Keep existing feedback available and keep scores, Elo and progress independent. [Contract and examples](docs/prism-recall-review.md) |
| Dubbed walkthrough | Operator CLI calls Sarvam Dubbing. It collects Hindi WAV and UTF-8 WebVTT. | Once both artifacts pass review, serve them as same-origin static assets with a labeled audio player and accessible transcript. Keep the walkthrough absent until validated assets exist. |

Do not auto-retry paid requests. Present paused, unavailable, cooldown and quota states while preserving the rest of the learning flow. Use fixtures while integrating the UI with live processing paused.

## Flags and migrations

- Search and review require the server-only master flag `ENABLE_LIVE_AI=true` and their specific flags `ENABLE_LIBRARY_SEMANTIC_SEARCH=true` or `ENABLE_PRISM_REVIEW=true`. Keep all three false on production.
- Migration `202612250013_library_semantic_search.sql` adds a service-only owner-scoped lesson embedding cache and atomic quotas. No search query is persisted. Limits are five requests per player and 50 app-wide per rolling 24 hours, with a 30-second per-player cooldown.
- Migration `202612250014_prism_review_quota.sql` adds independent service-only reservations. Limits are three per player and 30 app-wide per rolling 24 hours, with at most one active per player and four globally. This operation stores neither the transcript nor the result.
- Content Studio has no app API, database migration or browser flag. `ENABLE_WALKTHROUGH_DUB=true` only enables explicitly approved local CLI submission. Leave it unset on Vercel.

## Content Studio operator workflow

Scope is one development job, one Hindi target, at most 20 seconds of original speech, no voice cloning and no automatic resubmission. Prepare a rights-cleared original English recording as mono PCM WAV (16 kHz, 16-bit). Use the authorized development Sarvam key and a private output folder outside Git-tracked paths.

```powershell
$env:ENABLE_WALKTHROUGH_DUB = 'true'
npm run dub:walkthrough -- submit "<private output folder>" "<original speech WAV>"
Remove-Item Env:ENABLE_WALKTHROUGH_DUB
npm run dub:walkthrough -- collect "<private output folder>"
```

Submission reserves the folder before creating a job and records its ID before uploading or starting. Collection only checks the existing job and can be repeated until both exports are complete. If submission is ambiguous, inspect the existing job before considering new spend. Upload and download URLs remain private, and only fixed Sarvam HTTPS transfer paths are accepted. The tool exports `walkthrough-hi.wav` and `walkthrough-hi.vtt` for pronunciation, captions and rights review before bundling. [Sarvam Dubbing API](https://docs.sarvam.ai/creative/api/dubbing/overview)

## Evidence and prerequisites

- EmbeddingGemma 2 and Prism both passed approved live checks with synthetic data. Six organizer categories are evidenced on the production baseline. Scoring for the development additions remains unconfirmed. [Organizer rules](https://www.sarvam.ai/year-end-hackathon#points)
- **Content Studio:** The cloned-voice catalog accepted the key. The dubbing workflow has mock coverage. The live job and output review await the original recording.
- **Voice Agents:** Samvaad supports web sessions without a phone number. Project access, a configured development agent, and the dashboard's API access information have yet to be verified. Confirm those and a session spend cap before testing a spoken reading coach. [Samvaad API](https://docs.sarvam.ai/api-reference/conversations) · [Web deployment](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code)
- **Cowork:** The authorized agent catalog returned zero agents. Sarvam documents running an accessible Cowork-authored agent through its CLI. A suitable Cowork agent and an eligible app invocation path are still needed for a briefing from reader-selected notes. Access to Managed Agents alone gives no Cowork usage evidence. [Sarvam CLI](https://docs.sarvam.ai/managed-agents/cli/commands)

## Integrated release checks

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and every SQL permission suite on the migrated isolated database. Verify guest and permanent sessions, cross-owner isolation, and the paused states in the combined UI. Before applying any migration, confirm Supabase production project `crdxdpdhxcgjpujlortk`, the ledger, and the existing schema. Apply 013 then 014 after 012. Codex handles the final security review, canonical Vercel deployment and hosted smoke tests with paid functionality paused.
