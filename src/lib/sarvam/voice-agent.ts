import "server-only";

import { z } from "zod";
import { SarvamError } from "./client";

const runtime = "https://apps.sarvam.ai/api/app-runtime";
const settingId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const signedResponse = z.object({ url: z.url().max(8192), reference_id: z.string().min(1).max(256) });

function settings() {
  const { SAMVAAD_API_KEY, SAMVAAD_ORG_ID, SAMVAAD_WORKSPACE_ID, SAMVAAD_APP_ID } = process.env;
  const ids = z.tuple([settingId, settingId, settingId]).safeParse([SAMVAAD_ORG_ID, SAMVAAD_WORKSPACE_ID, SAMVAAD_APP_ID]);
  const key = SAMVAAD_API_KEY?.trim();
  return ids.success && key ? { key, ids: ids.data } : null;
}

export function voiceAgentConfigured() {
  return settings() !== null;
}

/** Asks Sarvam for one single-use socket address. The key stays in this request and is never returned. */
export async function requestVoiceAgentUrl(signal?: AbortSignal) {
  const configured = settings();
  if (!configured) throw new SarvamError("configuration");
  const [org, workspace, app] = configured.ids;
  const timeout = AbortSignal.timeout(6_000);
  let response: Response;
  try {
    response = await fetch(`${runtime}/orgs/${org}/workspaces/${workspace}/apps/${app}/url?interaction_type=call`, {
      headers: { "X-API-Key": configured.key }, cache: "no-store", redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new SarvamError(timeout.aborted ? "timeout" : "unavailable");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    const { status } = response;
    throw new SarvamError(status === 401 || status === 403 ? "authentication" : status === 402 ? "quota" :
      status === 429 ? "rate_limit" : status >= 500 ? "unavailable" : "request_rejected", status);
  }
  const parsed = signedResponse.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new SarvamError("invalid_response");
  const url = new URL(parsed.data.url);
  // The browser sends microphone audio here, so only Sarvam's own secure hosts are accepted.
  if (url.protocol !== "wss:" || !url.hostname.endsWith(".sarvam.ai") || url.port || url.username || url.password || url.hash) {
    throw new SarvamError("invalid_response");
  }
  return { url: parsed.data.url, reference_id: parsed.data.reference_id };
}
