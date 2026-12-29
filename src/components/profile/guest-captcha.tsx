"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Turnstile = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    size: "flexible";
    theme: "auto";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": (code?: string) => boolean;
    "unsupported-callback": () => void;
  }) => string;
  remove: (widget: string) => void;
};

type Problem = "script" | "blocked" | "refused" | "unsupported" | "slow";

const slowAfterMs = 25_000;
const problemText: Record<Problem, string> = {
  script: "The security check could not load. Check your connection, turn off any ad blocker or VPN for this site, then reload.",
  blocked: "The security check could not load. Check your connection, turn off any ad blocker or VPN for this site, then try again.",
  refused: "Cloudflare could not verify this browser. Try again. If it keeps failing, turn off any VPN or use another browser.",
  unsupported: "This browser cannot run the security check. Update it or use another browser.",
  slow: "Is the security check stuck? Start it again, or use another browser.",
};

export function GuestCaptcha({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!loaded || !container.current) return;
    const { turnstile } = window as Window & { turnstile?: Turnstile };
    if (!turnstile) return;
    const slow = setTimeout(() => setProblem((current) => current ?? "slow"), slowAfterMs);
    const fail = (reason: Problem) => {
      clearTimeout(slow);
      setProblem(reason);
      onToken(null);
    };
    const widget = turnstile.render(container.current, {
      sitekey: siteKey,
      size: "flexible",
      theme: "auto",
      callback(token) {
        clearTimeout(slow);
        setProblem(null);
        onToken(token);
      },
      "expired-callback": () => onToken(null),
      "error-callback": (code) => {
        // Codes starting with 300 and 600 mean Cloudflare refused the visitor. The rest are loading or setup faults.
        fail(/^[36]00/.test(String(code)) ? "refused" : "blocked");
        return true;
      },
      "unsupported-callback": () => fail("unsupported"),
    });
    return () => {
      clearTimeout(slow);
      turnstile.remove(widget);
    };
  }, [attempt, loaded, onToken, siteKey]);

  function retry() {
    if (problem === "script") return window.location.reload();
    setProblem(null);
    onToken(null);
    setAttempt((current) => current + 1);
  }

  return <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setProblem("script")} />
    <div ref={container} />
    {problem && <div className="captcha-problem">
      <p role={problem === "slow" ? "status" : "alert"}>{problemText[problem]}</p>
      {problem !== "unsupported" && <Button type="button" variant="quiet" onClick={retry}>
        {problem === "script" ? "Reload page" : "Try again"}
      </Button>}
    </div>}
  </>;
}
