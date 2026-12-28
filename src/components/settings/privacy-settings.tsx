"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { DetailPair } from "@/components/common/primitives";
import { DeleteAccountButton } from "@/components/settings/delete-account";
import { buttonVariants } from "@/components/ui/button";
import { LegalLink } from "@/components/legal/legal-link";
import { Card } from "@/components/ui/card";
import { type ConsentDocument, CONSENTS, isGranted, REQUIRED_CONSENTS } from "@/lib/consent";
import { LEGAL_DOCUMENTS, legalGaps } from "@/lib/legal";
import { syncTime } from "@/lib/connector/state";
import { saveConsentsAction } from "@/server/actions/account";
import { putConsents, useMe } from "@/state/me-store";
import { callServer } from "@/state/saved-records";
import { toast } from "@/state/toasts";
import { refreshFromServer } from "@/components/accounts/mt5-connect";

export function PrivacySettings() {
  const { publicAccount } = useMe();
  return (
    <div className="grid gap-4">
      {publicAccount && <Consents />}
      <Card className="panel info-card">
        <h2>Export your data</h2>
        <p>One JSON file with your profile, accounts, trades, journal, financial records, strategies and settings. Images are listed by name; open them in the app to save them.</p>
        <a className={buttonVariants()} href="/api/account/export" download><Download aria-hidden="true" /> Download my data</a>
      </Card>
      <Card className="panel info-card">
        <h2>Legal documents</h2>
        {legalGaps().length > 0 && <p>Drafts awaiting legal review. None is in force.</p>}
        <ul className="m-0 grid list-none gap-1.5 p-0 text-[13px]">
          {LEGAL_DOCUMENTS.map((d) => <li key={d.id}><LegalLink id={d.id} /></li>)}
        </ul>
      </Card>
      {publicAccount && <DeleteAccount />}
    </div>
  );
}

function Consents() {
  const { consents } = useMe();
  const [busy, setBusy] = useState(false);
  const answerTo = (d: ConsentDocument) => {
    const last = consents.find((r) => r.document === d);
    return last?.granted ? `Accepted ${syncTime(last.recordedAt)}, version ${last.version}` : "Not accepted";
  };
  async function answer(document: "marketing" | "mt5_sync", granted: boolean) {
    if (document === "mt5_sync" && !granted && !window.confirm("Stop MT5 synchronization? Every connector is disconnected at once. Synchronized records stay.")) return;
    setBusy(true);
    const result = await callServer(() => saveConsentsAction({ [document]: granted }));
    setBusy(false);
    if (!result.ok) return toast(result.error, "error");
    putConsents(result.data);
    if (document === "mt5_sync") void refreshFromServer().catch(() => undefined);
    toast("Choice saved");
  }
  return (
    <Card className="panel info-card">
      <h2>What you agreed to</h2>
      <p>{legalGaps().length > 0 && "The texts are drafts awaiting legal review. "}You will be asked again when a new version takes effect. Every earlier answer is kept and is part of your export.</p>
      {REQUIRED_CONSENTS.map((d) => <DetailPair key={d} label={CONSENTS[d].title} value={answerTo(d)} />)}
      <DetailPair label={CONSENTS.screenshots.title} value="Chosen for each MT5 account" />
      <div className="switch-list mt-3">
        {(["mt5_sync", "marketing"] as const).map((d) => (
          <label key={d} className="switch-row">
            <span>
              <b>{CONSENTS[d].title}</b>
              <small>{CONSENTS[d].summary}</small>
            </span>
            <input type="checkbox" role="switch" className="toggle-switch" checked={isGranted(consents, d)} disabled={busy} onChange={(e) => void answer(d, e.currentTarget.checked)} />
          </label>
        ))}
      </div>
    </Card>
  );
}

function DeleteAccount() {
  return (
    <Card className="panel info-card">
      <h2>Delete account</h2>
      <p>Deletes your sign-in, profile, workspace, every record and every private file. Download your data first: this cannot be undone.</p>
      <DeleteAccountButton />
    </Card>
  );
}
