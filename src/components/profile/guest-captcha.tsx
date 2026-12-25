"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Turnstile = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    size: "flexible";
    theme: "auto";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => boolean;
  }) => string;
  remove: (widget: string) => void;
};

export function GuestCaptcha({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loaded || !container.current) return;
    const { turnstile } = window as Window & { turnstile?: Turnstile };
    if (!turnstile) return;
    const widget = turnstile.render(container.current, {
      sitekey: siteKey,
      size: "flexible",
      theme: "auto",
      callback(token) {
        setFailed(false);
        onToken(token);
      },
      "expired-callback": () => onToken(null),
      "error-callback": () => {
        setFailed(true);
        onToken(null);
        return true;
      },
    });
    return () => turnstile.remove(widget);
  }, [loaded, onToken, siteKey]);

  return <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
    <div ref={container} />
    {failed && <p role="alert">The security check could not load. Check your connection or reload to try again.</p>}
  </>;
}
