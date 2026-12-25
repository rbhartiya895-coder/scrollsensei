import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "../supabase/config";
import type { DocumentFailure, DocumentLanguage } from "./config";

const jobColumns = "id,status,failure,provider_job_id,extracted_text,pages,created_at,expires_at,next_poll_at";

type RowStatus = "submitting" | "processing" | "completed" | "failed";

export type DocumentRow = {
  id: string;
  status: RowStatus;
  failure: DocumentFailure | null;
  provider_job_id: string | null;
  extracted_text: string | null;
  pages: number | null;
  created_at: string;
  expires_at: string;
  next_poll_at: string;
};

type Reservation = {
  job_id: string | null;
  is_new: boolean;
  refusal: "profile_required" | "active_job" | "daily_limit" | null;
};

export class DocumentStoreError extends Error {}

function createServiceClient() {
  const config = getSupabaseConfig();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!config || !key || key === config.key || key.startsWith("sb_publishable_")) {
    throw new DocumentStoreError("PDF storage needs server configuration.");
  }
  return createClient(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(5_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal, cache: "no-store", redirect: "error" });
      },
    },
  });
}

export function documentStore(ownerId: string) {
  const db = createServiceClient();
  return {
    async reserve(hash: string, language: DocumentLanguage) {
      const { data, error } = await db.rpc("reserve_document_job", {
        p_owner_id: ownerId, p_file_hash: hash, p_language: language,
      }).single<Reservation>();
      if (error || !data) throw new DocumentStoreError("PDF job storage is unavailable.");
      return data;
    },
    async find(id: string) {
      const { data, error } = await db.from("document_jobs").select(jobColumns)
        .eq("owner_id", ownerId).eq("id", id).maybeSingle<DocumentRow>();
      if (error) throw new DocumentStoreError("PDF job storage is unavailable.");
      return data;
    },
    async latest() {
      const { data, error } = await db.from("document_jobs").select(jobColumns)
        .eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(1).maybeSingle<DocumentRow>();
      if (error) throw new DocumentStoreError("PDF job storage is unavailable.");
      return data;
    },
    async claim(id: string) {
      const { data, error } = await db.rpc("claim_document_poll", { p_owner_id: ownerId, p_job_id: id });
      if (error) throw new DocumentStoreError("PDF job storage is unavailable.");
      return typeof data === "string" ? data : null;
    },
    async update(id: string, expectedStatus: RowStatus, changes: Partial<Omit<DocumentRow, "id">>, lease?: string) {
      let update = db.from("document_jobs").update(changes).eq("owner_id", ownerId).eq("id", id)
        .eq("status", expectedStatus);
      if (lease) update = update.eq("next_poll_at", lease);
      const { data, error } = await update.select(jobColumns).maybeSingle<DocumentRow>();
      if (error) throw new DocumentStoreError("The PDF job update could not be confirmed.");
      return data;
    },
  };
}
