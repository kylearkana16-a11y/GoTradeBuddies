"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Brand } from "@/components/common/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LEGAL_DOCUMENTS } from "@/lib/legal";
import { hydratePreferences } from "@/state/ui-store";

/** The reading layout of the legal documents: the list of documents beside the text, and below it on a phone. */
export function LegalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useEffect(() => {
    hydratePreferences();
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <div className="legal-layout">
      <header className="legal-top">
        <Brand />
        <ThemeToggle />
      </header>
      <div className="legal-columns">
        <main>{children}</main>
        <nav className="legal-nav" aria-label="Legal documents">
          <h2>Legal documents</h2>
          <ul>
            {LEGAL_DOCUMENTS.map((d) => (
              <li key={d.id}>
                <Link href={d.path} aria-current={d.path === pathname ? "page" : undefined}>{d.title}</Link>
              </li>
            ))}
          </ul>
          {/* Leads a visitor to the sign-in page and a signed-in user to their workspace. */}
          <Link className="legal-back" href="/" prefetch={false}>Back to GoTradeBuddies</Link>
        </nav>
      </div>
    </div>
  );
}
