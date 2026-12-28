"use client";

import { useState } from "react";
import { PasswordField } from "@/components/auth/password-field";
import { ConfirmPhraseForm } from "@/components/common/confirm-phrase-form";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DELETE_PHRASE } from "@/lib/account-deletion";
import { deleteOwnAccount } from "@/server/actions/auth";

/** Permanent deletion with password and typed confirmation: in Settings, and on the consent page for somebody who does not agree. Never inside another form. */
export function DeleteAccountButton() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  async function confirm() {
    try {
      const result = await deleteOwnAccount(password, DELETE_PHRASE);
      if ("error" in result) return result.error;
    } catch {
      return "The server could not be reached. Reload the page to see whether your account still exists.";
    }
    window.location.replace("/login?notice=deleted");
    // Keeps the button busy until the next page is there.
    await new Promise(() => undefined);
  }
  return (
    <>
      <Button variant="destructive" onClick={() => (setPassword(""), setOpen(true))}>Delete my account</Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete your account permanently?</AlertDialogTitle>
          <AlertDialogDescription>
            Your connectors stop, your private files are removed, and then your trades, journal, financial records, strategies, certificates and
            sign-in are deleted. Encrypted backups made earlier contain them until those backups are removed. Only a scrambled identifier, the time and
            record counts are kept, without your name or address.
          </AlertDialogDescription>
          <div className="mt-3">
            <PasswordField id="deletePassword" label="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <ConfirmPhraseForm phrase={DELETE_PHRASE} action="Delete my account" disabled={!password} onConfirm={confirm} warning="This deletes everything and cannot be reversed." />
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
