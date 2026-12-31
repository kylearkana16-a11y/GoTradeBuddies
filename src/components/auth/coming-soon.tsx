"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import taki from "@/assets/brand/taki-mascot.webp";
import { Brand } from "@/components/common/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { hydratePreferences } from "@/state/ui-store";

/** Announces the app and nothing else: no form, no figures, no list of functions. Rules: docs/design/brand.md, "Coming Soon page". */
export function ComingSoon() {
  useEffect(() => {
    // A workspace that was open in this tab: load anew, so none of its records stay in memory.
    if (document.documentElement.dataset.workspace) return window.location.reload();
    hydratePreferences();
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <div className="soon">
      <header className="soon-top">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="soon-main">
        <div className="soon-copy">
          <h1>GoTradeBuddies</h1>
          <p className="soon-title">Coming Soon.</p>
          <p className="soon-line">Your Personal Trading Buddy.</p>
          <p className="soon-message">Track. Understand. Improve.</p>
          <p className="soon-status">Currently in Private Testing.</p>
        </div>
        <Image className="soon-taki" src={taki} alt="TAKI, the GoTradeBuddies wolf, holds a laptop and a phone with example charts." unoptimized priority />
      </main>
      <footer className="soon-foot">
        <Link href="/login" prefetch={false}>Private Tester Access</Link>
      </footer>
    </div>
  );
}
