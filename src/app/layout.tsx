import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { StreakToast } from "@/components/flex/streak-toast";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { Header } from "@/components/layout/header";
import { PageStage } from "@/components/motion/page-stage";
import { ProfileProvider } from "@/components/profile/profile-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { defaultTheme } from "@/config/themes";
import { languageCookie, readInterfaceLanguage } from "@/config/ui-text";
import { guestCaptchaRequired, guestCaptchaSiteKey, liveAiEnabled } from "@/lib/deployment";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getProfileState } from "@/lib/supabase/profiles";
import "@fontsource-variable/oxanium";
import "@fontsource-variable/outfit";
import "./globals.css";
import "./system.css";
import "./motion.css";

export const metadata: Metadata = {
  title: "ScrollSensei | Quit doomscrolling. Start leveling up.",
  description: "Build a daily reading habit, one three-minute chapter mission at a time.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const config = getSupabaseConfig();
  const state = await getProfileState();
  const language = readInterfaceLanguage((await cookies()).get(languageCookie)?.value);
  const theme = state.status === "ready" ? state.profile.selected_theme : defaultTheme;

  return (
    <html lang="en" data-theme={theme}>
      <body>
        <ProfileProvider key={state.status === "ready" ? (state.anonymous ? "guest-player" : "account") : state.status}
          initialState={state} config={config} captchaSiteKey={guestCaptchaSiteKey()} captchaRequired={guestCaptchaRequired()}>
          <ThemeProvider initialTheme={theme}>
            <LanguageProvider initial={language}>
              <Header canMake={liveAiEnabled()} />
              <PageStage>{children}</PageStage>
              <StreakToast />
            </LanguageProvider>
          </ThemeProvider>
        </ProfileProvider>
      </body>
    </html>
  );
}
