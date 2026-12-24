import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/outfit";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScrollSensei | Quit doomscrolling. Start leveling up.",
  description: "Build a daily reading habit, one three-minute chapter mission at a time.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
