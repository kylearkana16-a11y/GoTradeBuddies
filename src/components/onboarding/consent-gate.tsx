"use client";

import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AuthCard, AuthHeading, AuthMessage } from "@/components/auth/auth-card";
import { DeleteAccountButton } from "@/components/settings/delete-account";
import { Button, buttonVariants } from "@/components/ui/button";
import { CONSENTS, type ConsentDocument } from "@/lib/consent";
import { saveConsentsAction } from "@/server/actions/account";
import { signOut } from "@/server/actions/auth";
import { callServer } from "@/state/saved-records";
import { ConsentRow, DraftNote } from "./consent-row";

/**
 * Before anything of the workspace loads: each required document on its own, and the optional one apart. Nothing is ticked beforehand. `changed`
 * are the documents this user accepted in an earlier version. Whoever does not agree can still take the records along and delete the account.
 */
export function ConsentGate({ email, required, changed }: { email: string; required: ConsentDocument[]; changed: ConsentDocument[] }) {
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
      <AuthHeading title={changed.length ? "Our documents have changed" : "Before you start"}>
        {`Signed in as ${email}.${changed.length ? ` New version: ${changed.map((d) => CONSENTS[d].title).join(", ")}. Your earlier answers are kept.` : ""}`}
      </AuthHeading>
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
      <section aria-labelledby="declineTitle" className="mt-6 border-t border-border pt-4">
        <h2 id="declineTitle" className="m-0 text-sm font-semibold">If you do not agree</h2>
        <p className="mt-1 mb-3 text-[13px] text-muted-foreground">Your workspace stays closed and nothing in it changes. You can download your records and delete your account.</p>
        <div className="flex flex-wrap gap-2">
          <a className={buttonVariants()} href="/api/account/export" download><Download aria-hidden="true" /> Download my data</a>
          <DeleteAccountButton />
        </div>
      </section>
    </AuthCard>
  );
}
