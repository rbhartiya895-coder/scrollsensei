"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { interfaceText, languageCookie, type InterfaceLanguage } from "@/config/ui-text";

type LanguageContextValue = { language: InterfaceLanguage; setLanguage: (language: InterfaceLanguage) => void };

const LanguageContext = createContext<LanguageContextValue>({ language: "en", setLanguage: () => {} });

/** The cookie lets the server render the chosen language, so the page never flips after loading. */
export function LanguageProvider({ initial, children }: { initial: InterfaceLanguage; children: ReactNode }) {
  const [language, setCurrent] = useState(initial);

  function setLanguage(next: InterfaceLanguage) {
    document.cookie = `${languageCookie}=${next}; path=/; max-age=31536000; samesite=lax`;
    setCurrent(next);
  }

  return <LanguageContext value={{ language, setLanguage }}>{children}</LanguageContext>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useText() {
  return interfaceText[useContext(LanguageContext).language];
}
