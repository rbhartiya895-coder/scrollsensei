"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { FlexButton } from "@/components/flex/flex-button";
import { EloGuide } from "@/components/gamification/elo-guide";
import { RankCard } from "@/components/gamification/rank-card";
import { RankCrest } from "@/components/gamification/rank-crest";
import { StreakFlame } from "@/components/gamification/streak-flame";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getRankProgress } from "@/config/rank-progress";
import { themes } from "@/config/themes";
import { avatars, languages, profilePreferencesSchema, type Profile } from "@/lib/schemas/profile";
import { dailyProgress } from "@/lib/progression/daily";
import { DailyProgress } from "./daily-progress";
import { PlayerAvatar } from "./avatar";
import { LogoutButton } from "./logout-button";
import { OnboardingDialog } from "./onboarding-dialog";
import { useProfile } from "./profile-provider";

export function ProfileAccountActions() {
  const { state } = useProfile();
  if (state.status !== "guest" && state.status !== "ready") return null;
  return <div className="auth-links">
    {state.status === "guest" ? <ButtonLink href="/auth/login">Sign in or create an account</ButtonLink> :
      state.anonymous ? <>
        <ButtonLink href="/auth/upgrade">Keep my guest progress</ButtonLink>
        <ButtonLink variant="quiet" href="/auth/login">Sign in to another account</ButtonLink>
      </> : <LogoutButton />}
    <ButtonLink variant="quiet" href="/?tour=1">Take the app tour</ButtonLink>
  </div>;
}

export function PlayerProgress({ detailed = false }: { detailed?: boolean }) {
  const { state } = useProfile();

  if (state.status === "ready") {
    const { profile } = state;
    const { currentRank, nextRank } = getRankProgress(profile.elo);
    return <RankCard {...{ currentRank, nextRank }} elo={profile.elo} streakDays={dailyProgress(profile, new Date()).streak} />;
  }

  const unavailable = state.status === "unconfigured" || state.status === "unavailable";
  let description = unavailable ? "Everyone starts at E-Rank. Sign in to keep your Elo, streak and lessons on every device." :
    "Create a guest profile to start saving your progress in this browser.";
  if (state.status === "pending") description = "Your guest session is active. Choose a nickname to finish setup.";
  if (state.status === "guest" && state.expired) description = "Your guest session expired. You can start a new profile.";

  return (
    <Card as="section" className="rank-card guest-card" aria-labelledby="player-progress-title">
      <h2 className="section-label" id="player-progress-title" tabIndex={-1}>Player progress</h2>
      <div className="rank-summary"><RankCrest rank="E" size={56} /><div><p className="rank-name">Guest Hunter Pass</p><p>E-Rank, 0 Elo</p></div></div>
      <p>{description}</p>
      {!unavailable && <OnboardingDialog />}
      {unavailable && <ButtonLink href="/auth/login" className="cta">Sign in to sync</ButtonLink>}
      {state.status === "unavailable" && <Button variant="quiet" onClick={() => window.location.reload()}>Retry</Button>}
      {detailed && !unavailable && <p className="profile-help">Keep this browser’s site data to return to your guest account.</p>}
    </Card>
  );
}

function ProfilePreferences({ profile }: { profile: Profile }) {
  const { saving, saveProfile } = useProfile();
  const formId = useId();
  const submitting = useRef(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const [invalidNickname, setInvalidNickname] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const preferences = profilePreferencesSchema.safeParse({
      nickname: fields.get("nickname"),
      preferred_language: fields.get("preferred_language"),
    });
    if (!preferences.success) {
      const nicknameIssue = preferences.error.issues.find((issue) => issue.path[0] === "nickname");
      setInvalidNickname(Boolean(nicknameIssue));
      setFeedback({ message: nicknameIssue?.message ?? "Choose a supported language.", error: true });
      if (nicknameIssue) form.querySelector<HTMLInputElement>("[name=nickname]")?.focus();
      return;
    }

    submitting.current = true;
    setInvalidNickname(false);
    setFeedback(null);
    const message = await saveProfile(preferences.data);
    submitting.current = false;
    if (message) setFeedback({ message, error: true });
    else {
      const nickname = form.querySelector<HTMLInputElement>("[name=nickname]");
      if (nickname) nickname.value = preferences.data.nickname;
      setFeedback({ message: "Profile preferences saved.", error: false });
    }
  }

  return (
    <Card as="section" className="profile-panel" aria-labelledby={`${formId}-heading`}>
      <h2 id={`${formId}-heading`}>Edit profile</h2>
      <form className="profile-form" onSubmit={submit} noValidate>
        <label htmlFor={`${formId}-nickname`}>Nickname</label>
        <input
          id={`${formId}-nickname`}
          name="nickname"
          defaultValue={profile.nickname}
          autoComplete="nickname"
          readOnly={saving}
          required
          aria-invalid={invalidNickname}
          aria-describedby={invalidNickname ? `${formId}-feedback` : undefined}
          onChange={() => {
            if (invalidNickname) {
              setInvalidNickname(false);
              setFeedback(null);
            }
          }}
        />
        <label htmlFor={`${formId}-language`}>Preferred language</label>
        <select
          id={`${formId}-language`}
          name="preferred_language"
          defaultValue={profile.preferred_language}
          disabled={saving}
          aria-describedby={`${formId}-language-help`}
        >
          {Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
        <p className="profile-help" id={`${formId}-language-help`}>This preference is saved for future lessons.</p>
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save preferences"}</Button>
        {feedback && (
          <p id={`${formId}-feedback`} className="form-feedback" role={feedback.error ? "alert" : "status"}>
            {feedback.message}
          </p>
        )}
      </form>
    </Card>
  );
}

export function ProfileCard() {
  const { state } = useProfile();
  if (state.status !== "ready") return <PlayerProgress detailed />;

  const { profile } = state;
  const { currentRank } = getRankProgress(profile.elo);
  const { streak } = dailyProgress(profile, new Date());
  const themeName = themes.find(({ id }) => id === profile.selected_theme)?.name;
  return (
    <div className="profile-grid">
      <div className="profile-overview">
        <Card as="section" className="profile-panel" aria-labelledby="player-name">
          <p className="section-label">{state.anonymous ? "Guest profile" : "Player account"}</p>
          <div className="profile-name">
            {profile.avatar && <span aria-label={avatars[profile.avatar]} role="img"><PlayerAvatar avatar={profile.avatar} size={76} /></span>}
            <h2 id="player-name">{profile.nickname}</h2>
          </div>
          <dl className="profile-details">
            <div><dt>Longest streak</dt><dd className="streak-days"><StreakFlame lit={profile.longest_streak > 0} size={24} /> {profile.longest_streak} {profile.longest_streak === 1 ? "day" : "days"}</dd></div>
            <div><dt>Saved theme</dt><dd>{themeName}</dd></div>
            <div><dt>Preferred language</dt><dd>{languages[profile.preferred_language]}</dd></div>
          </dl>
        </Card>
        <PlayerProgress />
        <EloGuide />
        <DailyProgress progress={dailyProgress(profile, new Date())} shields={profile.streak_shields} />
      </div>
      <div className="profile-overview"><ProfilePreferences profile={profile} />
        <Card as="section" className="profile-panel" aria-labelledby="flex-title">
          <h2 id="flex-title">Flex Cards</h2>
          <p>Share your rank or streak as a story-size picture.</p>
          <div className="action-row">
            <FlexButton label="Rank card" card={{ kind: "rank", rank: currentRank.rank, title: currentRank.title, elo: profile.elo, promoted: false }} />
            {streak > 0 && <FlexButton label="Streak card" card={{ kind: "streak", days: streak, shields: profile.streak_shields, longest: profile.longest_streak }} />}
          </div>
        </Card>
      </div>
    </div>
  );
}
