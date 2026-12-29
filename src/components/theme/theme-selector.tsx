"use client";

import { Check, Eye, Lock, Palette } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useProfile } from "@/components/profile/profile-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { isThemeUnlocked, themes } from "@/config/themes";
import { useTheme } from "./theme-provider";

const themeTriggerId = "theme-selector-trigger";

export function ThemeSelector() {
  const { activeTheme, demoMode, playerRank, selectTheme, setDemoMode } = useTheme();
  const { saving } = useProfile();
  const [error, setError] = useState<string | null>(null);
  const dialogId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const asked = useSearchParams().get("open") === "themes";

  // The menu opens the themes directly.
  useEffect(() => {
    if (!asked) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    router.replace("/profile", { scroll: false });
  }, [asked, router]);

  return (
    <>
      <Button
        ref={trigger}
        id={themeTriggerId}
        className="theme-trigger"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Palette size={18} aria-hidden="true" /> Themes
      </Button>

      <Dialog id={dialogId} title="Reading themes" dialogRef={dialog} onClose={() => trigger.current?.focus()}>
        <label className="demo-toggle">
          <span>
            <strong id={`${dialogId}-demo-label`}>Demo Mode: preview all themes</strong>
            <span id={`${dialogId}-demo-help`}>Try locked themes temporarily. Your rank stays the same.</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-labelledby={`${dialogId}-demo-label`}
            aria-describedby={`${dialogId}-demo-help`}
            checked={demoMode}
            onChange={(event) => {
              setError(null);
              setDemoMode(event.currentTarget.checked);
            }}
          />
        </label>

        <ul className="theme-options" aria-label="Available themes">
          {themes.map((theme) => {
            const unlocked = isThemeUnlocked(theme.id, playerRank);
            const selected = theme.id === activeTheme;

            return (
              <li key={theme.id}>
                <Button
                  variant="option"
                  className="theme-option"
                  aria-pressed={selected}
                  disabled={!demoMode && (!unlocked || saving)}
                  onClick={async () => setError(await selectTheme(theme.id))}
                >
                  <span className="theme-swatch" data-theme-swatch={theme.id} aria-hidden="true">
                    <i /><i /><i />
                  </span>
                  <span className="theme-option-copy">
                    <strong>{theme.name}</strong>
                    <span>{theme.unlockRank}-Rank · {unlocked ? "Unlocked" : "Locked"}</span>
                  </span>
                  {selected && <span className="theme-selection"><Check size={16} aria-hidden="true" /> Selected</span>}
                  {!selected && !unlocked && <Lock size={16} aria-hidden="true" />}
                </Button>
              </li>
            );
          })}
        </ul>
        {error && <p className="form-feedback" role="alert">{error}</p>}
      </Dialog>
    </>
  );
}

export function ThemePreviewNotice() {
  const { activeTheme, demoMode, setDemoMode } = useTheme();
  const current = themes.find(({ id }) => id === activeTheme);

  if (!demoMode) return null;

  function exitPreview() {
    document.getElementById(themeTriggerId)?.focus();
    setDemoMode(false);
  }

  return (
    <div className="preview-notice">
      <div className="shell preview-notice-inner">
        <div role="status">
          <Badge tone="accent"><Eye size={15} aria-hidden="true" /> Demo preview</Badge>
          <strong>{current?.name}</strong>
        </div>
        <Button variant="quiet" onClick={exitPreview}>Exit preview</Button>
      </div>
    </div>
  );
}
