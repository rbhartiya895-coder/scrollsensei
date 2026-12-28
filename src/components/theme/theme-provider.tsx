"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useProfile } from "@/components/profile/profile-provider";
import { getRankProgress } from "@/config/rank-progress";
import { defaultTheme, isThemeUnlocked, type ThemeId } from "@/config/themes";

const storageKey = "scrollsensei.theme";
const preferenceChange = "scrollsensei:theme-change";
let sessionPreference: ThemeId | null = null;

function readPreference() {
  if (sessionPreference !== null) return sessionPreference;
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writePreference(id: ThemeId) {
  try {
    window.localStorage.setItem(storageKey, id);
    sessionPreference = null;
  } catch {
    sessionPreference = id;
    // Keep the preference for this page when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(preferenceChange));
}

function subscribe(onChange: () => void) {
  window.addEventListener(preferenceChange, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(preferenceChange, onChange);
    window.removeEventListener("storage", onChange);
  };
}

type ThemeContextValue = {
  activeTheme: ThemeId;
  demoMode: boolean;
  playerRank: string;
  selectTheme: (id: ThemeId) => Promise<string | null>;
  setDemoMode: (enabled: boolean) => void;
  /** Shows a theme until the reader leaves the page. Nothing is saved. */
  previewTheme: (id: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children, initialTheme }: { children: ReactNode; initialTheme: ThemeId }) {
  const { state, saveProfile } = useProfile();
  const profile = state.status === "ready" ? state.profile : null;
  const { currentRank } = getRankProgress(profile?.elo ?? 0);
  const playerRank = currentRank.rank;
  const preference = useSyncExternalStore(subscribe, readPreference, () => initialTheme);
  const savedTheme = profile ? profile.selected_theme : preference;
  const unlockedTheme = isThemeUnlocked(savedTheme, playerRank) ? savedTheme : defaultTheme;
  const [preview, setPreview] = useState<ThemeId | null>(null);
  // Previews end when the reader leaves the page.
  const pathname = usePathname();
  const [previewPath, setPreviewPath] = useState(pathname);
  if (pathname !== previewPath) {
    setPreviewPath(pathname);
    setPreview(null);
  }
  const activeTheme = preview ?? unlockedTheme;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
  }, [activeTheme]);

  async function selectTheme(id: ThemeId) {
    if (preview !== null) {
      setPreview(id);
      return null;
    }
    if (!isThemeUnlocked(id, playerRank) || id === unlockedTheme) return null;
    if (profile) return saveProfile({ selected_theme: id });
    writePreference(id);
    return null;
  }

  function setDemoMode(enabled: boolean) {
    setPreview(enabled ? unlockedTheme : null);
  }

  return (
    <ThemeContext value={{ activeTheme, demoMode: preview !== null, playerRank, selectTheme, setDemoMode, previewTheme: setPreview }}>
      {children}
    </ThemeContext>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme requires ThemeProvider");
  return context;
}
