import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MotionObserver } from "@/components/layout/motion-observer";
import { Header } from "@/components/layout/header";
import { ProfileProvider } from "@/components/profile/profile-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { defaultAppearance, defaultTheme } from "@/config/themes";
import { guestCaptchaRequired, guestCaptchaSiteKey } from "@/lib/deployment";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getProfileState } from "@/lib/supabase/profiles";
import "@fontsource-variable/outfit";
import "./globals.css";
import "./appearance.css";

export const metadata: Metadata = {
  title: "ScrollSensei | Quit doomscrolling. Start leveling up.",
  description: "Build a daily reading habit, one three-minute chapter mission at a time.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const config = getSupabaseConfig();
  const state = await getProfileState();
  const theme = state.status === "ready" ? state.profile.selected_theme : defaultTheme;

  return (
    <html lang="en" data-theme={theme} data-appearance={state.status === "ready" ? state.profile.appearance : defaultAppearance}>
      <body>
        <ProfileProvider key={state.status === "ready" ? (state.anonymous ? "guest-player" : "account") : state.status}
          initialState={state} config={config} captchaSiteKey={guestCaptchaSiteKey()} captchaRequired={guestCaptchaRequired()}>
          <ThemeProvider initialTheme={theme}>
            <Header /><MotionObserver />
            {children}
          </ThemeProvider>
        </ProfileProvider>
      </body>
    </html>
  );
}
