import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ComingSoon } from "@/components/auth/coming-soon";
import { PERSONAL } from "@/lib/mode";
import { readServerEnv } from "@/server/env";
import { currentViewer } from "@/server/session";
import "../coming-soon.css";

export const metadata: Metadata = { title: "GoTradeBuddies · Coming soon" };

/** P2L-PRIVATE-TESTING-R: what a visitor finds at the address of the app while only the owner tests it (src/proxy.ts shows it at "/"). */
export default async function ComingSoonPage() {
  if (!PERSONAL || (await currentViewer())) redirect("/");
  if (readServerEnv().registration) redirect("/login");
  return <ComingSoon />;
}
