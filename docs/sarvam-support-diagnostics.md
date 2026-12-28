# Sarvam support questions for ScrollSensei

Three integrations are still pending live verification. The diagnostic pass used the earlier authorized attempts and read-only requests. These drafts are for [Sarvam API support](https://docs.sarvam.ai/api/getting-started/help). Include the identified job or interaction ID privately from its local receipt. Do not attach API keys, signed URLs, audio, learner data, or raw logs.

## Voice Agents — input reached Sarvam without a recognized turn

**Verified evidence.** The corrected synthetic fixture call began at 17:01:52 UTC on 28 Dec 2026. Analytics matched one `v2v` / `websocket` / `realtime` call on committed version 1, with 26.555 seconds of recorded audio. The recording is stereo PCM16 at 16 kHz. Its caller channel matches the local synthetic clip's peak and active time range (about 0.16–5.92 seconds). The transcript contains one assistant message and no user turn. The trace includes `ServerTTSEvent` and no ASR event. The probe previously sent its only utterance shortly after the first greeting chunk. These facts isolate the failure to the path between received caller audio and a recognized user turn. They do not establish why that path failed.

**Latest approved call.** On 28 Dec 2026 at about 17:37:03 UTC, an SDK web call reached committed version 2 for 26.942 seconds. The probe did not start sending PCM while waiting for usable greeting completion. Analytics recorded zero messages (request ID `20261228_6b3b3701-dce4-4712-b232-7ad10782ea59`). The owner reported a successful Playground exchange. Please compare the two entry points for this app.

**Ask Sarvam.**

1. Can you correlate this interaction with the server-side ASR/VAD diagnostics? Did the listening stage receive the caller PCM? Was it gated by the initial greeting, the committed interruption setting, or a speech/endpointing threshold?
2. Which supported event marks a web agent ready for the initial user turn? Is the greeting chunk's `status: "completed"` plus elapsed playback sufficient, and can the first greeting have no `interaction_connected` event? Does the backend require silence before or after speech, or a documented explicit end-of-turn signal?
3. Is the workspace's Web SDK/API access fully enabled for two-way audio on this committed version? Can you give us a reference event sequence, including expected user transcription, response audio and final event, for a single fixed synthetic PCM clip?

**Correlation.** The existing interaction ID is in the local QA receipt `scrollsensei-samvaad-qa/corrected-support-interaction-id.txt`. Request IDs for the transcript, trace and recording are `20261228_c3e5a0b6-1c53-441f-b593-1c9582ff6257`, `20261228_9a1f8233-a19b-482d-adbf-1d70db411d23` and `20261228_28b368fb-d4b6-4725-8106-5f51c9a59b57`.

**Next verification.** The local QA probe waits for SDK-style greeting completion and playback drain. If completion is missing, it sends once after estimated playback and a quiet interval. A fake-socket fixture verifies that silent keepalives do not suppress input. That fallback has not been tested live. With fresh approval, run one development call with a hard cutoff, no retries, and require a recognizable user transcript followed by a relevant spoken reply in the client. Correlate the same call in Analytics before claiming the integration. [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) · [Conversation settings](https://docs.sarvam.ai/voice-agents/build/conversation-settings) · [Dual-channel call recordings](https://docs.sarvam.ai/voice-agents/monitor/call-recordings)

## Content Studio — authorized recording never left the machine

**Verified evidence.** The initial and replacement job records were created at 16:29:06 and 17:00:24 UTC on 28 Dec 2026. Both are still `not_started` at zero progress. Both create responses had an `upload_url` that failed the local destination checks before the PUT, and the status response for each record has no upload field. No transfer or start call occurred. The complete signed URL was intentionally not retained, so its exact hostname or rejected field cannot be recovered from our logs. The published API documents signed upload URLs from create and signed export URLs from export status, but does not document reissuing a source upload URL for an existing job. The official Python SDK helper uses an already issued signed URL and supplies the Azure upload and content-type headers. It does not obtain a fresh URL.

**Ask Sarvam.**

1. For these job records, what exact upload and export hostnames, path templates and signature parameter names should the client allowlist? Please include a redacted response example for this workspace. If the source upload URL uses an alternative hostname or Azure SAS scope, how can the client validate that the destination and grant are intended for this specific job and operation?
2. Can you reissue a short-lived source upload URL for the replacement record or point to a documented per-job recovery endpoint? We can supply the private job ID through support. We want to recover the existing record without another create.
3. Were either of the two unstarted jobs billed or reserved against quota? Please confirm the billable duration and rate for the 19.41-second English-to-Hindi job, preset Ishita, one speaker, no voice cloning, with WAV and SRT exports.

**Correlation.** Private job IDs are in the local `job-id.txt` receipts under `scrollsensei-approved-walkthrough-dec28` and `scrollsensei-approved-walkthrough-replacement-dec28`. Latest status request IDs are `20261228_9ff15532-9bd0-4ceb-961e-526f7a5590ca` and `20261228_74a60267-a530-4d78-9315-f4c06fdac27e`.

**Next verification.** Confirm the exact destination and scope with Sarvam before changing any URL rule. Use HTTPS, reject redirects, keep credentials off transfers, and require explicit authorization before any processing that could incur spend. Verify both the Hindi audio and the synchronized Hindi subtitles before bundling. [Dubbing lifecycle](https://docs.sarvam.ai/creative/api/dubbing/job-lifecycle) · [Dubbing FAQ](https://docs.sarvam.ai/creative/api/dubbing/faq)

## Cowork — direct read works and session creation fails

**Verified evidence.** The only target is the private **ScrollSensei Study Coach** in Rohit's Workspace. Direct metadata and settings lookups returned HTTP 200 with the existing authorized credential. Metadata identifies a user-scoped `cowork_agent` owned by the caller. `deployState`, `deployedAt` and `liveVersion` were empty. Session creation returned HTTP 409 with `CHAT_CONFLICT` and `details[0].reason = AGENT_NOT_DEPLOYED`, including after the owner opened Deploy configuration. The response had no `x-request-id`. No study prompt was sent. This pass made no new Cowork requests.

**Ask Sarvam.**

1. The CLI reference says `sarvam agents run` works on visible Cowork agents and that Managed Agent deployment commands refuse Cowork agents. What exact owner-side action or entitlement makes this specific Cowork-created agent available to API/CLI sessions? Does it require a setting in Cowork Deploy, a workspace flag, or provider-side activation?
2. Can you verify that session creation should work for a private user-scoped Cowork agent with the existing owner credential? Is the documented session endpoint the same path used by CLI `run` for this agent type, and do CLI browser-login credentials and developer keys have the same supported scope?
3. What safe, read-only metadata confirms readiness for this Cowork agent, and which identifiers should we include when a 409 has no request ID?

**Next verification.** Wait for Sarvam to confirm activation on the existing agent. Then use the documented path after authorization for one synthetic study-planning turn. Confirm the invocation is actually served by the Cowork agent before implementing and counting the category. [CLI guidance for Cowork-created agents](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app) · [API error reference](https://docs.sarvam.ai/managed-agents/production/errors-and-retries)
