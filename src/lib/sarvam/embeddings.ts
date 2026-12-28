import "server-only";

import { z } from "zod";
import { SarvamError } from "./client";
import { sarvamPost } from "./rest";

export const embeddingModel = "embeddinggemma-2";
export const embeddingVector = z.array(z.number().min(-1).max(1)).length(768).refine(
  (values) => Math.abs(values.reduce((sum, value) => sum + value * value, 0) - 1) < 0.02,
);

const responseSchema = z.object({
  model: z.literal(embeddingModel),
  data: z.array(z.object({ index: z.int().nonnegative(), embedding: embeddingVector })).max(21),
  usage: z.object({ total_tokens: z.int().nonnegative() }).optional(),
});

export async function embedSearch(input: string[]) {
  if (input.length < 1 || input.length > 21 || input.some((item) => !item.trim() || item.length > 1_050)) {
    throw new SarvamError("request_rejected");
  }
  const result = await sarvamPost("/v2/embeddings", JSON.stringify({
    input, model: embeddingModel, encoding_format: "float",
  }), responseSchema, AbortSignal.timeout(12_000));

  const vectors = result.data.slice().sort((a, b) => a.index - b.index);
  if (vectors.length !== input.length || vectors.some((item, index) => item.index !== index)) {
    throw new SarvamError("invalid_response");
  }
  return { vectors: vectors.map((item) => item.embedding), totalTokens: result.usage?.total_tokens };
}
