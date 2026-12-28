import Link from "next/link";
import { CONSENTS } from "@/lib/consent";
import { AuthHeading } from "./auth-card";
import { authLink } from "./login-form";

/** What is known of a document today. Until the owner has an approved text it is shown as a draft and nothing more is claimed. */
export function LegalSummary({ document }: { document: "terms" | "privacy" }) {
  const { title, summary, approved } = CONSENTS[document];
  return (
    <>
      <AuthHeading title={title}>{approved ? "Summary" : "Draft summary"}</AuthHeading>
      <p className="m-0 text-sm leading-relaxed">{summary}</p>
      {!approved && (
        <p className="mt-4 mb-0 rounded-md border border-border bg-subtle p-3 text-[13px] text-muted-foreground">
          The full text is awaiting legal review and is not published yet. You will be asked to accept it when it is ready.
        </p>
      )}
      <Link className={`${authLink} mt-6 inline-block`} href="/login">Back to sign in</Link>
    </>
  );
}
