"use client";

import { useActionState, useState } from "react";
import { completeOnboarding } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { avatars, languages, type Profile } from "@/lib/schemas/profile";
import { PlayerAvatar } from "./avatar";

export function AccountOnboarding({ draft }: {
  draft?: Pick<Profile, "nickname" | "preferred_language">;
}) {
  const [result, submit, pending] = useActionState(completeOnboarding, { message: "", attempt: 0 });
  const [nickname, setNickname] = useState(draft?.nickname ?? "");
  const [language, setLanguage] = useState(draft?.preferred_language ?? "en");
  const [avatar, setAvatar] = useState<Profile["avatar"]>(null);
  return <form action={submit} className="profile-form">
    <label htmlFor="onboarding-nickname">Nickname</label>
    <input id="onboarding-nickname" name="nickname" autoComplete="nickname" required
      value={nickname} onChange={(event) => setNickname(event.target.value)} readOnly={pending} />
    <label htmlFor="onboarding-language">Preferred lesson language</label>
    <select id="onboarding-language" name="preferred_language" value={language}
      onChange={(event) => setLanguage(event.target.value as Profile["preferred_language"])} required>
      {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
    </select>
    <fieldset className="avatar-options">
      <legend>Choose an avatar</legend>
      <div>
        {(Object.keys(avatars) as NonNullable<Profile["avatar"]>[]).map((id) => <label key={id}>
          <input type="radio" name="avatar" value={id} checked={avatar === id} onChange={() => setAvatar(id)} required />
          <span><PlayerAvatar avatar={id} size={60} />{avatars[id]}</span>
        </label>)}
      </div>
    </fieldset>
    <Button type="submit" disabled={pending}>{pending ? "Saving profile…" : "Finish setup"}</Button>
    {result.message && <p role="alert">{result.message}</p>}
  </form>;
}
