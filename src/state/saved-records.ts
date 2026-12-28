import type { Result } from "@/server/actions/results";
import { checkSession } from "./session-guard";

/**
 * Calls a server action. A lost connection is a failure like any other: nothing is claimed as saved. A refusal, or no readable answer, can mean
 * that the session is over, which the server is then asked.
 */
export async function callServer<T>(action: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const result = await action();
    if (!result.ok && result.code === "denied") void checkSession();
    return result;
  } catch {
    void checkSession();
    return { ok: false, code: "unavailable", error: "The server could not be reached. Nothing was saved. Check the connection and try again." };
  }
}
