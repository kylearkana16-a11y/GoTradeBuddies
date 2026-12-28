import type { ReactNode } from "react";
import { LegalShell } from "@/components/legal/legal-shell";

/** Open to everyone, signed in or not: a visitor reads the texts before registering. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return <LegalShell>{children}</LegalShell>;
}
