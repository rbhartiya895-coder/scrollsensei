"use client";

import { BookOpen, CircleUserRound, House, LibraryBig } from "lucide-react";
import { usePathname } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";

export function Navigation() {
  const pathname = usePathname();
  const home = pathname === "/";
  const back = ["nav-back"];

  return (
    <nav className="primary-nav" aria-label="Main navigation">
      <ButtonLink variant="quiet" href={home ? "#main-content" : "/"} transitionTypes={back} aria-current={home ? "page" : undefined}>
        <House size={19} aria-hidden="true" /> Home
      </ButtonLink>
      <ButtonLink variant="quiet" href={home ? "#sample-chapters" : "/#sample-chapters"} transitionTypes={back}>
        <BookOpen size={19} aria-hidden="true" /> Chapters
      </ButtonLink>
      <ButtonLink variant="quiet" href="/library" aria-current={pathname.startsWith("/library") ? "page" : undefined}
        transitionTypes={pathname === "/profile" ? back : undefined}>
        <LibraryBig size={19} aria-hidden="true" /> Library
      </ButtonLink>
      <ButtonLink variant="quiet" href="/profile" aria-current={pathname === "/profile" ? "page" : undefined}>
        <CircleUserRound size={19} aria-hidden="true" /> Profile
      </ButtonLink>
    </nav>
  );
}
