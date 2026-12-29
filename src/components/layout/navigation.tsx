"use client";

import { BookOpen, CircleUserRound, House, LibraryBig } from "lucide-react";
import { usePathname } from "next/navigation";
import { useText } from "@/components/i18n/language-provider";
import { ButtonLink } from "@/components/ui/button";

const tabs = [
  { key: "home", href: "/", icon: House, match: /^\/$/ },
  { key: "learn", href: "/demo", icon: BookOpen, match: /^\/(demo|lessons)(\/|$)/ },
  { key: "library", href: "/library", icon: LibraryBig, match: /^\/(library|challenges)(\/|$)/ },
  { key: "profile", href: "/profile", icon: CircleUserRound, match: /^\/profile$/ },
] as const;

export function Navigation() {
  const pathname = usePathname();
  const text = useText().nav;
  const current = tabs.findIndex(({ match }) => match.test(pathname));

  return (
    <nav className="primary-nav" aria-label={text.label}>
      {tabs.map(({ key, href, icon: Icon }, index) => <ButtonLink key={key} variant="quiet" href={href}
        data-tour={key === "library" || key === "profile" ? key : undefined}
        aria-current={index === current ? "page" : undefined}>
        <Icon size={20} aria-hidden="true" /> {text[key]}
      </ButtonLink>)}
    </nav>
  );
}
