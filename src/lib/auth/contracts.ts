import { z } from "zod";

export const authEmail = z.string().trim().max(254).pipe(z.email());
export const newPassword = z.string().min(8).max(72).refine(
  (password) => new TextEncoder().encode(password).length <= 72,
);
export const loginPassword = z.string().min(1).max(256);
export const emailLink = z.strictObject({
  type: z.enum(["email", "recovery", "email_change"]),
  token_hash: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/),
});

export type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";
export type AuthFeedback = { message: string; attempt: number; success?: boolean };
