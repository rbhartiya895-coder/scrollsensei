"use client";

import { BookOpen, CircleUserRound, House, LibraryBig } from "lucide-react";
import { usePathname } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";

export function Navigation() {
  const pathname = usePathname();
  const home = pathname === "/";

  return (
    <nav className="primary-nav" aria-label="Main navigation">
      <ButtonLink variant="quiet" href={home ? "#main-content" : "/"} aria-current={home ? "page" : undefined}>
        <House size={17} aria-hidden="true" /> Home
      </ButtonLink>
      <ButtonLink variant="quiet" href={home ? "#sample-chapters" : "/#sample-chapters"}>
        <BookOpen size={17} aria-hidden="true" /> Chapters
      </ButtonLink>
      <ButtonLink variant="quiet" href="/library" aria-current={pathname.startsWith("/library") ? "page" : undefined}>
        <LibraryBig size={17} aria-hidden="true" /> Library
      </ButtonLink>
      <ButtonLink variant="quiet" href="/profile" aria-current={pathname === "/profile" ? "page" : undefined}>
        <CircleUserRound size={17} aria-hidden="true" /> Profile
      </ButtonLink>
    </nav>
  );
}
