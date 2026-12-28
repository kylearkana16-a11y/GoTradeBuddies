"use client";

import { useState, type FormEvent } from "react";
import { AuthCard, AuthHeading, AuthMessage } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import type { ConsentDocument } from "@/lib/consent";
import { saveConsentsAction } from "@/server/actions/account";
import { signOut } from "@/server/actions/auth";
import { callServer } from "@/state/saved-records";
import { ConsentRow, DraftNote } from "./consent-row";

/** Before anything of the workspace loads: each required document on its own, and the optional one apart. Nothing is ticked beforehand. */
export function ConsentGate({ email, required }: { email: string; required: ConsentDocument[] }) {
  const [given, setGiven] = useState<Partial<Record<ConsentDocument, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const complete = required.every((d) => given[d]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setError("");
    const result = await callServer(() => saveConsentsAction(given));
    // Loaded anew: the server decides again whether the workspace opens.
    if (result.ok) return window.location.reload();
    setBusy(false);
    setError(result.error);
  }
  const row = (document: ConsentDocument) => (
    <ConsentRow key={document} document={document} given={given[document] ?? false} disabled={busy} onChange={(value) => setGiven({ ...given, [document]: value })} />
  );
  return (
    <AuthCard>
      <AuthHeading title="Before you start">{`Signed in as ${email}.`}</AuthHeading>
      <form onSubmit={submit} className="grid gap-3">
        <fieldset className="consent-list">
          <legend>Required</legend>
          {required.map(row)}
        </fieldset>
        <fieldset className="consent-list">
          <legend>Optional</legend>
          {row("marketing")}
        </fieldset>
        <DraftNote />
        <AuthMessage error={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={() => void signOut().finally(() => window.location.replace("/login"))}>Sign out</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!complete}>
            {busy ? "Saving…" : "Accept and continue"}
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}
