import "server-only";
import { type ConsentDocument, type ConsentRecord, isGranted, mandatoryConsents } from "@/lib/consent";
import { readServerEnv } from "@/server/env";
import type { Db } from "./core";

/** The newest answer of a user to each document. */
export async function consentsOf(db: Db, userId: string): Promise<ConsentRecord[]> {
  const rows = await db.$queryRaw<{ document: string; version: string; granted: boolean; recorded_at: Date }[]>`
    SELECT DISTINCT ON (document) document, version, granted, recorded_at FROM app.user_consents WHERE user_id = ${userId}::uuid ORDER BY document, recorded_at DESC, id`;
  return rows.map((r) => ({ document: r.document as ConsentDocument, version: r.version, granted: r.granted, recordedAt: r.recorded_at.toISOString() }));
}

/** The documents a public account must have accepted now. None on a personal installation, and none while only drafts exist. */
export function requiredNow(): ConsentDocument[] {
  const { registration, rehearsal } = readServerEnv();
  return registration ? mandatoryConsents(rehearsal) : [];
}

/** The first mandatory document this user has not accepted. Costs a query only where something is mandatory. */
export async function missingConsent(db: Db, userId: string): Promise<ConsentDocument | undefined> {
  const required = requiredNow();
  if (!required.length) return undefined;
  const given = await consentsOf(db, userId);
  return required.find((d) => !isGranted(given, d));
}
