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

export const emailCodeType = z.enum(["email", "recovery", "email_change"]);
export const pendingEmailCode = z.strictObject({ type: emailCodeType, email: authEmail });
export const emailCode = z.string().transform((code) => code.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{6,10}$/));

export type EmailCodeType = z.infer<typeof emailCodeType>;
export type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";
export type AuthFeedback = { message: string; attempt: number; success?: boolean };
