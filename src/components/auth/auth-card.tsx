"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BrandPanel } from "@/components/auth/brand-panel";
import { Brand } from "@/components/common/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SuccessCheck } from "@/components/ui/motion";
import { legalDocument } from "@/lib/legal";
import { cn } from "@/lib/utils";
import { hydratePreferences } from "@/state/ui-store";

const legalLink = "text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

/** The layout of every sign-in page: the brand panel on the left, which stays while the pages change, and the form on the right. */
export function AuthCard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useEffect(() => {
    // An expired session can lead here from inside the app. Loading the page anew drops the records and pages still in memory.
    if (document.documentElement.dataset.workspace) return window.location.reload();
    hydratePreferences();
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <div className="auth-layout">
      <BrandPanel />
      <div className="auth-panel">
        <header className="auth-top">
          <Brand />
          <ThemeToggle />
        </header>
        <main className="auth-content">
          <div key={pathname} className="auth-reveal">
            {children}
          </div>
        </main>
        <footer className="auth-links">
          <Link className={legalLink} href="/terms">Terms of Service</Link>
          <Link className={legalLink} href="/privacy">Privacy Policy</Link>
          <Link className={legalLink} href={legalDocument("disclaimer").path}>Trading Disclaimer</Link>
        </footer>
      </div>
    </div>
  );
}

export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-1.5 text-[13px] text-muted-foreground">{children}</p>
    </div>
  );
}

/** Announced to screen readers when it appears. `done` marks a notice that confirms a finished step. */
export function AuthMessage({ error, notice, done }: { error?: string; notice?: string; done?: boolean }) {
  return (
    <>
      <p role="alert" className="text-[13px] text-negative empty:hidden">
        {error}
      </p>
      <p role="status" className={cn("text-[13px] empty:hidden", done ? "flex items-center gap-2 text-foreground" : "text-muted-foreground")}>
        {!error && notice && done && <SuccessCheck size={22} />}
        {!error && notice}
      </p>
    </>
  );
}
