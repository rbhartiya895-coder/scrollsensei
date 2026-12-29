"use client";

import { useActionState } from "react";
import { logOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

export function LogoutButton({ label = "Sign out", pendingLabel = "Signing out…" }: { label?: string; pendingLabel?: string }) {
  const [result, submit, pending] = useActionState(logOut, { message: "", attempt: 0 });
  return <form action={submit}>
    <Button type="submit" variant="quiet" disabled={pending}>{pending ? pendingLabel : label}</Button>
    {result.message && <p role="alert">{result.message}</p>}
  </form>;
}
