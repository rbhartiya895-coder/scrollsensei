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
- There are no additional app routes, schemas, component contracts or production flags for the three investigations below.

## Appearance contract for Claude

Migration `202612250015_profile_appearance.sql` adds `profiles.appearance` with `light | dark | system` and defaults existing and new profiles to `system`. Write it through `saveProfile({ appearance })` or `useTheme().selectAppearance(value)`. The server action remains same-origin and owner-scoped. The profile response always includes the saved value. There are no environment changes.

The System swatch at A-Rank on Claude's `c2b893d` attempts to write `selected_theme: "system"`, which the database rejects. Remove that option from the ranked skin list and put System beside Light and Dark in the appearance control. Keep `selected_theme` for the existing three unlocked skins. Keep locked-skin previews temporary. On the combined layout, preserve `data-theme` and put the persisted value in `data-appearance` on the root element in SSR and after a successful save. The functional branch includes a small reference selector and `appearance.css`; adapt them to your existing dialog and token CSS. System uses browser `color-scheme: light dark` with `light-dark()` tokens so it reacts to OS changes without writing the resolved device color back to the profile.

## Verified development usage

One approved EmbeddingGemma 2 request returned four 768-dimensional vectors and ranked the expected synthetic chapter first. Three approved Prism requests produced one targeted recommendation and two abstentions. All used synthetic input. Production still has the six baseline Sarvam categories. The organizer has not confirmed scoring for the development additions. [Organizer rules](https://www.sarvam.ai/year-end-hackathon#points)

## Deferred provider features

- **Content Studio.** The authorized 19.41-second original was prepared as 16 kHz mono PCM WAV. Both the first and the one authorized replacement English-to-Hindi job record were created with the Ishita preset and voice cloning disabled. The signed URL failed the local destination check both times, including after adding explicit Azure Blob SAS support. Neither recording upload nor processing was started. The replacement status returned HTTP 200, `not_started` and no upload URL (request ID `20261228_445aa021-d4da-48ce-ab17-c71034ffcb23`). No Hindi audio or subtitles exist for the frontend. At ₹40/minute, 20 billable seconds would cost at most ₹13.34 before tax. Workspace billing was not independently checked. Sarvam needs to confirm the destination and how to recover the signed link for the existing job before further spend. [Dubbing API and pricing](https://docs.sarvam.ai/creative/api/dubbing/overview)
- **Voice Agents.** The key authenticated the deployment listing and SDK runtime URL endpoint. A read-only check later identified the corrected 26.555-second web call. The caller channel contained the synthetic clip, but the transcript contained only an assistant message, with no ASR event in the trace. The development probe now waits for greeting completion and playback drain. Live two-way audio still needs verification before adding a frontend feature. [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)
- **Cowork.** Direct lookup confirmed the private ScrollSensei Study Coach is a Cowork-created agent. The session endpoint last returned `409 CHAT_CONFLICT` with `AGENT_NOT_DEPLOYED`, even after the owner opened Deploy configuration. No prompt was sent. Defer further calls until Sarvam confirms API activation for this agent. [Sarvam CLI](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app)

Read the [support questions and request IDs](docs/sarvam-support-diagnostics.md) for the three outstanding products. Keep their frontend status unchanged until each passes live verification.

### Local operator tools

The dubbing CLI uses the existing `SARVAM_API_KEY` and requires `ENABLE_WALKTHROUGH_DUB=true` for submission. Current job status remains readable using `npm run dub:walkthrough -- collect "<private output folder>"`. The CLI reserves the folder before submission and stores only the job ID. When there is verified output, bundle the Hindi WAV and UTF-8 WebVTT from the same job as same-origin static assets, with a labeled player and accessible transcript. Do not configure the submission flag on Vercel.

The isolated Samvaad probe uses a private `synthetic.wav`, `ENABLE_SAMVAAD_QA=true`, `ENABLE_LIVE_AI=false`, and server-only `SAMVAAD_API_KEY`, `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID` and `SAMVAAD_APP_ID`. The separate Samvaad key stays in the ignored functional worktree `.env.local`. Leave existing `SARVAM_API_KEY` loading in place. The probe has a one-use local marker. Its test uses a fake socket and never contacts Sarvam.

## Verification and combined release checks

This functional branch passed 32 automated tests, lint, typecheck and the production build with live AI off. All 14 migrations and 13 SQL permission suites passed on isolated PGlite using local Auth and Storage stand-ins.

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and all SQL permission suites against the migrated isolated database. Check guest and permanent sessions, cross-owner isolation and paused states in the combined UI. After the combined branch is reviewed, verify Supabase production project `crdxdpdhxcgjpujlortk` and its migration ledger. Apply 013 then 014 after 012. Production baseline is Sprint E `3d9644f`. Codex handles the final security review, migration and Vercel smoke tests. Keep paid operations paused.
