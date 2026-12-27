import "server-only";

import { createServiceClient } from "../supabase/service";
import type { DocumentFailure, DocumentLanguage } from "./config";

const jobColumns = "id,status,failure,provider_job_id,extracted_text,pages,created_at,expires_at,next_poll_at,original_name,original_saved";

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
  original_name: string | null;
  original_saved: boolean;
};

type Reservation = {
  job_id: string | null;
  is_new: boolean;
  refusal: "profile_required" | "active_job" | "daily_limit" | null;
};

export class DocumentStoreError extends Error {}

export function documentStore(ownerId: string) {
  const db = createServiceClient();
  if (!db) throw new DocumentStoreError("PDF storage needs server configuration.");
  const location = (id: string) => `${ownerId}/${id}.pdf`;
  return {
    async saveOriginal(id: string, pdf: Uint8Array<ArrayBuffer>) {
      const storage = createServiceClient(15_000)?.storage.from("reading-pdfs");
      if (!storage) return false;
      const { error } = await storage.upload(location(id), pdf, { contentType: "application/pdf", upsert: false, cacheControl: "0" });
      return !error;
    },
    async originalUrl(id: string) {
      const { data: row, error } = await db.from("document_jobs").select("original_name,original_saved")
        .eq("owner_id", ownerId).eq("id", id).maybeSingle();
      if (error) throw new DocumentStoreError("PDF storage is unavailable.");
      if (!row?.original_saved) return null;
      const result = await db.storage.from("reading-pdfs").createSignedUrl(location(id), 120, {
        download: row.original_name || "reading-chapter.pdf",
      });
      if (result.error || !result.data) throw new DocumentStoreError("PDF storage is unavailable.");
      return result.data.signedUrl;
    },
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
