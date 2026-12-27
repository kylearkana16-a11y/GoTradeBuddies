import { MailQuestion } from "lucide-react";

/**
 * What the visitor sees after asking for a message. It never says that one was sent: nobody can know, and saying so for known addresses only
 * would tell them apart. It repeats the typed address, because a mistyped or unregistered one is the usual reason that nothing arrives.
 */
export function SentPanel({ email, registration, sameBrowser, newAccount }: { email: string; registration: boolean; sameBrowser?: boolean; newAccount?: boolean }) {
  return (
    <div role="status" className="auth-reveal grid gap-2 rounded-md border border-border bg-subtle p-3 text-[13px] text-muted-foreground">
      <p className="m-0 flex items-center gap-2 text-foreground">
        <MailQuestion className="size-4 shrink-0" aria-hidden="true" />
        <strong className="font-medium">Request received.</strong>
      </p>
      <p className="m-0">
        {newAccount ? "If this address is new here, a message arrives within a few minutes: " : "If this address has an account, a message arrives within a few minutes: "}
        <span className="[overflow-wrap:anywhere] text-foreground">{email.trim()}</span>
      </p>
      <ul className="m-0 grid list-disc gap-1 pl-4">
        <li>Nothing there? Check the spelling above, then your spam folder.</li>
        <li>Open the newest email. It works once, for an hour{sameBrowser ? ", in this browser" : ""}.</li>
        {newAccount && <li>The link in the email works too, in any browser. You then choose your password there.</li>}
        {newAccount && <li>Already have an account? Sign in or reset your password.</li>}
        {!registration && <li>New accounts are not open yet, so an address without an account gets no message.</li>}
      </ul>
    </div>
  );
}
