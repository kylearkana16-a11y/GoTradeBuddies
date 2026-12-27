"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { hydratePreferences } from "@/state/ui-store";

export function AuthCard({ children, wide }: { children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    // An expired session can lead here from inside the app. Loading the page anew drops the records and pages still in memory.
    if (document.documentElement.dataset.workspace) return window.location.reload();
    hydratePreferences();
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <Card className={cn("panel auth-reveal w-full p-6", wide ? "max-w-[560px]" : "max-w-[380px]")}>
        <div className="mb-5 flex items-center gap-[9px] text-lg tracking-tight">
          <span className="axis-brand-symbol" aria-hidden="true" />
          <strong>GoTradeBuddies</strong>
        </div>
        {children}
      </Card>
    </main>
  );
}

export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">{children}</p>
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
      <p role="status" className={cn("text-[13px] empty:hidden", done ? "flex items-start gap-2 text-foreground" : "text-muted-foreground")}>
        {!error && notice && done && <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />}
        {!error && notice}
      </p>
    </>
  );
}
