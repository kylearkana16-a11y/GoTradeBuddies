import { Checkbox } from "@/components/ui/input";
import { LegalLink } from "@/components/legal/legal-link";
import { CONSENTS, type ConsentDocument } from "@/lib/consent";

/** One document with its own box. Never ticked beforehand. */
export function ConsentRow({ document, given, onChange, disabled, required }: { document: ConsentDocument; given: boolean; onChange: (given: boolean) => void; disabled?: boolean; required?: boolean }) {
  return (
    <label className="consent-row">
      <Checkbox name={document} aria-labelledby={`${document}-label`} aria-describedby={`${document}-summary`} checked={given} disabled={disabled} required={required} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span>
        <b id={`${document}-label`}>{CONSENTS[document].label}</b>
        <small id={`${document}-summary`}>{CONSENTS[document].summary}</small>
      </span>
    </label>
  );
}

const FULL_TEXTS = ["terms", "privacy", "disclaimer"] as const;
/** Says that the texts are drafts for as long as one of them is. */
export function DraftNote() {
  const drafts = FULL_TEXTS.some((d) => !CONSENTS[d].approved);
  return (
    <p className="m-0 text-xs text-muted-foreground">
      {drafts ? "These are short draft summaries. Full drafts: " : "These are short summaries. Full texts: "}
      <LegalLink id="terms" />, <LegalLink id="privacy" />, <LegalLink id="disclaimer" />.
      {drafts && " They are awaiting legal review, and you will be asked again when they are final."}
    </p>
  );
}
