import { useEffect, useRef } from "react";
import { PERSONAL } from "@/lib/mode";
import { createStore } from "./create-store";

/**
 * P2L-LEGAL-DRAFT-R: what an open page does when its session is over. Pages that were fetched ahead, and pages the reader comes back to, open
 * from the browser's memory without any request, so no check on the server sees them. Each one therefore asks the server once, and so do a tab
 * that comes back into view and a request that was refused. The server decides; this only makes the page follow.
 */
const store = createStore({ ended: false });
/** True from the moment the server said that the session is over. The workspace then draws nothing. */
export const useSessionEnded = () => store.use().ended;

let asking: Promise<void> | null = null;

/** Asks the server. Only a clear answer ends the page: a lost connection, a limit or a fault leaves it as it is. */
export function checkSession(): Promise<void> {
  if (!PERSONAL || store.get().ended) return Promise.resolve();
  return (asking ??= ask().finally(() => (asking = null)));
}

async function ask() {
  // A visitor's request is led to the sign-in page, which is not followed here.
  const response = await fetch("/api/session", { redirect: "manual", cache: "no-store" }).catch(() => null);
  if (!response || !(response.type === "opaqueredirect" || response.status === 401)) return;
  store.set({ ended: true });
  // A full load, which drops every record and page in memory. The route removes what is left of the session and opens the sign-in page.
  window.location.replace("/auth/ended");
}

/** Asks whenever another page is shown, whatever brought it (a link, a prefetched page, back or forward), and when the tab comes back. */
export function useSessionGuard(pathname: string) {
  const shown = useRef(pathname);
  useEffect(() => {
    // The page that was loaded from the server was checked there.
    if (shown.current === pathname) return;
    shown.current = pathname;
    void checkSession();
  }, [pathname]);
  useEffect(() => {
    const back = () => document.visibilityState === "visible" && void checkSession();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
}
