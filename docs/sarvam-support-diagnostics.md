# Sarvam support questions for ScrollSensei

Voice Agents and Content Studio were resolved on 29 December 2026. Cowork is still pending live verification. The diagnostic pass used the earlier authorized attempts and read-only requests. These drafts are for [Sarvam API support](https://docs.sarvam.ai/api/getting-started/help). Include the identified job or interaction ID privately from its local receipt. Do not attach API keys, signed URLs, audio, learner data, or raw logs.

## Voice Agents — input reached Sarvam without a recognized turn (resolved)

**Resolved.** The probe now streams continuous audio, including silence, for the whole call. A synthetic call and a real microphone conversation were both transcribed and answered on 29 December 2026. The notes below are kept as history.

**Verified evidence.** The corrected synthetic fixture call began at 17:01:52 UTC on 28 Dec 2026. Analytics matched one `v2v` / `websocket` / `realtime` call on committed version 1, with 26.555 seconds of recorded audio. The recording is stereo PCM16 at 16 kHz. Its caller channel matches the local synthetic clip's peak and active time range (about 0.16–5.92 seconds). The transcript contains one assistant message and no user turn. The trace includes `ServerTTSEvent` and no ASR event. The probe previously sent its only utterance shortly after the first greeting chunk. These facts isolate the failure to the path between received caller audio and a recognized user turn. They do not establish why that path failed.

**Ask Sarvam.**

1. Can you correlate this interaction with the server-side ASR/VAD diagnostics? Did the listening stage receive the caller PCM? Was it gated by the initial greeting, the committed interruption setting, or a speech/endpointing threshold?
2. Which supported event marks a web agent ready for the initial user turn? Is the greeting chunk's `status: "completed"` plus elapsed playback sufficient, and can the first greeting have no `interaction_connected` event? Does the backend require silence before or after speech, or a documented explicit end-of-turn signal?
3. Is the workspace's Web SDK/API access fully enabled for two-way audio on this committed version? Can you give us a reference event sequence, including expected user transcription, response audio and final event, for a single fixed synthetic PCM clip?

**Correlation.** The existing interaction ID is in the local QA receipt `scrollsensei-samvaad-qa/corrected-support-interaction-id.txt`. Request IDs for the transcript, trace and recording are `20261228_c3e5a0b6-1c53-441f-b593-1c9582ff6257`, `20261228_9a1f8233-a19b-482d-adbf-1d70db411d23` and `20261228_28b368fb-d4b6-4725-8106-5f51c9a59b57`.

**Next verification.** The local QA probe now waits for the SDK-style greeting completion and playback drain before sending speech. A fake-socket fixture exercises this case. With fresh approval, run one development call with a hard cutoff, no retries, and require a recognizable user transcript followed by a relevant spoken reply in the client. Correlate the same call in Analytics before claiming the integration. [Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) · [Conversation settings](https://docs.sarvam.ai/voice-agents/build/conversation-settings) · [Dual-channel call recordings](https://docs.sarvam.ai/voice-agents/monitor/call-recordings)

## Content Studio — resolved on 29 Dec 2026

**Verified evidence.** A new job returned a signed upload address on `saas-prod-studio-app.s3.amazonaws.com`. The local check had only accepted Azure Blob Storage and the Sarvam API origin, which is why the recording was held back. After the owner approved the upload, the client accepted that exact host with a complete signature. One 19.41-second recording was uploaded and processed once, with voice cloning off. The Hindi audio and subtitles were collected and are bundled as static files.

**Still open.** Sarvam has not confirmed the storage host in its documentation. The earlier two job records were never uploaded or started, their upload hosts were not recorded, and workspace billing was not checked.

## Cowork — direct read works and session creation fails

**Verified evidence.** The only target is the private **ScrollSensei Study Coach** in Rohit's Workspace. Direct metadata and settings lookups returned HTTP 200 with the existing authorized credential. Metadata identifies a user-scoped `cowork_agent` owned by the caller. `deployState`, `deployedAt` and `liveVersion` were empty. Session creation returned HTTP 409 with `CHAT_CONFLICT` and `details[0].reason = AGENT_NOT_DEPLOYED`, including after the owner opened Deploy configuration. The response had no `x-request-id`. No study prompt was sent. This pass made no new Cowork requests.

**Ask Sarvam.**

1. The CLI reference says `sarvam agents run` works on visible Cowork agents and that Managed Agent deployment commands refuse Cowork agents. What exact owner-side action or entitlement makes this specific Cowork-created agent available to API/CLI sessions? Does it require a setting in Cowork Deploy, a workspace flag, or provider-side activation?
2. Can you verify that session creation should work for a private user-scoped Cowork agent with the existing owner credential? Is the documented session endpoint the same path used by CLI `run` for this agent type, and do CLI browser-login credentials and developer keys have the same supported scope?
3. What safe, read-only metadata confirms readiness for this Cowork agent, and which identifiers should we include when a 409 has no request ID?

**Next verification.** Wait for Sarvam to confirm activation on the existing agent. Then use the documented path after authorization for one synthetic study-planning turn. Confirm the invocation is actually served by the Cowork agent before implementing and counting the category. [CLI guidance for Cowork-created agents](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app) · [API error reference](https://docs.sarvam.ai/managed-agents/production/errors-and-retries)
