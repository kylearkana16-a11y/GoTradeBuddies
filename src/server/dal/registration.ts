import "server-only";
import type { Registration } from "@/lib/registration";
import type { VerifiedClaims } from "@/server/db";
import { saveConsents } from "./identity";
import { saveProfile } from "./profile";
import { openWorkspace } from "./workspace";

/**
 * What a new user gave on the registration form, saved once their address is proved: the workspace, the versioned consents and the name.
 * It can repeat: the workspace stays one, an answer that did not change adds no line, and a name already saved is kept.
 */
export async function settleRegistration(viewer: VerifiedClaims, { firstName, lastName, consents }: Pick<Registration, "firstName" | "lastName" | "consents">) {
  // The session of the verification ends right after this, so it is not listed as a device.
  const user = { ...viewer, sessionId: undefined };
  const { profile } = await openWorkspace(user);
  await saveConsents(user, consents);
  if (profile.firstName || profile.lastName) return;
  const { displayName, country, style, timezone, bio } = profile;
  await saveProfile(user, { firstName, lastName, username: profile.username ?? "", displayName, country, style, timezone, bio });
}
