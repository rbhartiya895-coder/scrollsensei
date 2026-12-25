import "server-only";

import { SarvamAIClient, SarvamAIError, SarvamAITimeoutError, type SarvamAI } from "sarvamai";
import { z } from "zod";

export const SARVAM_MODEL = "sarvam-105b";

const attemptTimeoutSeconds = 30;
const requestDeadlineMs = 60_000;
const maxRetries = 2;

const errorMessages = {
  configuration: "Set SARVAM_API_KEY to use Sarvam AI.",
  authentication: "Sarvam AI refused the configured credentials or access.",
  quota: "The Sarvam AI account has insufficient credits.",
  rate_limit: "Sarvam AI is rate limiting requests.",
  timeout: "The Sarvam AI request timed out.",
  unavailable: "Sarvam AI is temporarily unavailable.",
  request_rejected: "Sarvam AI rejected the request.",
  invalid_response: "Sarvam AI returned an invalid or incomplete text response.",
};

export class SarvamError extends Error {
  readonly code: keyof typeof errorMessages;
  readonly status?: number;

  constructor(code: keyof typeof errorMessages, status?: number) {
    super(errorMessages[code]);
    this.name = "SarvamError";
    this.code = code;
    this.status = status;
  }
}

const completionSchema = z.object({
  model: z.string().min(1),
  choices: z.tuple([z.object({
    finish_reason: z.literal("stop"),
    message: z.object({ content: z.string().trim().min(1) }),
  })]),
  usage: z.object({
    prompt_tokens: z.int().nonnegative(),
    completion_tokens: z.int().nonnegative(),
    total_tokens: z.int().nonnegative(),
  }).nullish(),
});

type CompletionRequest = Pick<
  SarvamAI.CreateChatCompletionV2Request,
  "messages" | "max_tokens" | "temperature" | "response_format"
> & { reasoning_effort?: SarvamAI.ReasoningEffort | null };

let client: SarvamAIClient | undefined;

export function getSarvamClient() {
  if (client) return client;

  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new SarvamError("configuration");

  client = new SarvamAIClient({
    apiSubscriptionKey,
    timeoutInSeconds: attemptTimeoutSeconds,
    maxRetries,
    logging: { silent: true },
    fetch: (input, init) => fetch(input, { ...init, cache: "no-store", redirect: "error" }),
  });
  return client;
}

export function normalizeSarvamError(error: unknown, deadline: AbortSignal) {
  const status = error instanceof SarvamAIError ? error.statusCode : undefined;
  if (deadline.aborted || error instanceof SarvamAITimeoutError || status === 408) {
    return new SarvamError("timeout", status);
  }
  if (status === 401 || status === 403) return new SarvamError("authentication", status);
  if (status === 402) return new SarvamError("quota", status);
  if (status === 429) return new SarvamError("rate_limit", status);
  if (status === undefined || status >= 500) return new SarvamError("unavailable", status);
  if (status >= 200 && status < 300) return new SarvamError("invalid_response", status);
  return new SarvamError("request_rejected", status);
}

type CompletionOptions = { signal: AbortSignal; maxRetries: number; timeoutInSeconds: number };

export async function completeSarvamChat(request: CompletionRequest, options?: CompletionOptions) {
  const sdk = getSarvamClient();
  // The deadline includes SDK backoff and the response body, as well as each attempt.
  const deadline = options?.signal ?? AbortSignal.timeout(requestDeadlineMs);

  let response;
  try {
    // The API accepts null to turn off Sarvam 105B thinking. The SDK forwards it in JSON,
    // though its generated TypeScript enum omits null.
    const body = {
      ...request,
      model: SARVAM_MODEL,
      max_tokens: request.max_tokens ?? 2048,
      stream: false,
    } as SarvamAI.CreateChatCompletionV2Request;
    response = await sdk.chat.completionsV2(body, {
      abortSignal: deadline, maxRetries: options?.maxRetries, timeoutInSeconds: options?.timeoutInSeconds,
    });
  } catch (error) {
    // SDK errors can contain raw provider responses. Expose only fixed messages and status codes.
    throw normalizeSarvamError(error, deadline);
  }

  const parsed = completionSchema.safeParse(response);
  if (!parsed.success) throw new SarvamError("invalid_response");

  const { choices, model, usage } = parsed.data;
  return { content: choices[0].message.content, model, usage: usage ?? undefined };
}
