"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { nicknameSchema } from "@/lib/schemas/profile";
import { useProfile } from "./profile-provider";

export function OnboardingDialog() {
  const { state, saving, startJourney } = useProfile();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const dialogId = useId();
  const [error, setError] = useState<string | null>(null);
  const [invalidNickname, setInvalidNickname] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const nickname = nicknameSchema.safeParse(input.current?.value);
    if (!nickname.success) {
      setInvalidNickname(true);
      setError(nickname.error.issues[0].message);
      input.current?.focus();
      return;
    }

    submitting.current = true;
    setError(null);
    const message = await startJourney(nickname.data);
    submitting.current = false;
    if (message) setError(message);
    else {
      dialog.current?.close();
      requestAnimationFrame(() => document.getElementById("player-progress-title")?.focus());
    }
  }

  return (
    <>
      <Button
        ref={trigger}
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => {
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        {state.status === "pending" ? "Finish your player profile" : "Start as a guest"}
      </Button>
      <Dialog
        id={dialogId}
        title="Every legend starts at E-Rank."
        dialogRef={dialog}
        onClose={() => trigger.current?.focus()}
      >
        <p>Choose your player name, Sensei!</p>
        <form className="profile-form" onSubmit={submit} noValidate>
          <label htmlFor={`${dialogId}-nickname`}>Nickname</label>
          <input
            ref={input}
            id={`${dialogId}-nickname`}
            type="text"
            name="nickname"
            autoComplete="nickname"
            readOnly={saving}
            required
            aria-invalid={invalidNickname}
            aria-describedby={invalidNickname ? `${dialogId}-error` : undefined}
            onChange={() => {
              if (invalidNickname) {
                setInvalidNickname(false);
                setError(null);
              }
            }}
          />
          {error && <p id={`${dialogId}-error`} className="form-feedback" role="alert">{error}</p>}
          <Button type="submit" disabled={saving}>{saving ? "Setting up…" : "Begin Your Journey"}</Button>
        </form>
      </Dialog>
    </>
  );
}
