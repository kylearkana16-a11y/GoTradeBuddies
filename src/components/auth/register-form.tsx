"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ConsentRow, DraftNote } from "@/components/onboarding/consent-row";
import { CodeField } from "@/components/common/code-field";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { SuccessCheck } from "@/components/ui/motion";
import { CODE_LENGTH } from "@/lib/auth";
import type { ConsentDocument } from "@/lib/consent";
import { NAME_MAX } from "@/lib/onboarding";
import { type AuthState, register, verifyRegistration } from "@/server/actions/auth";
import { AuthHeading, AuthMessage } from "./auth-card";
import { useBotCheck } from "./bot-check";
import { authLink } from "./login-form";
import { PasswordPair } from "./password-pair";
import { ResendButton } from "./resend-button";
import { SentPanel } from "./sent-panel";

/**
 * Two steps on one page. What was typed stays in this page's memory between them and is saved only together with the emailed code: nothing,
 * least of all the password, is kept for an address that nobody has proved (docs/backend/security.md, "Public accounts").
 */
export function RegisterForm({ required, notice, botKey }: { required: ConsentDocument[]; notice?: string; botKey?: string }) {
  const [draft, setDraft] = useState<FormData>();
  const [request, requestAction, sending] = useActionState(async (before: AuthState, form: FormData): Promise<AuthState> => {
    // Sending again uses the first step's answers with a new bot check.
    const full = draft && before.sentAt ? withDraft(form, draft) : form;
    if (full === form) setDraft(form);
    const after = await register(before, full);
    // A refused repeat keeps the code field: the first message may still arrive.
    return after.error && full !== form ? { ...after, sentAt: before.sentAt } : after;
  }, {});
  const [check, checkAction, checking] = useActionState((before: AuthState, form: FormData) => verifyRegistration(before, withDraft(form, draft)), {});
  const { check: bot, waiting } = useBotCheck(botKey, "register", request);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [given, setGiven] = useState<Partial<Record<ConsentDocument, boolean>>>({});
  const [code, setCode] = useState("");
  // The answer that "Use another address" set aside.
  const [left, setLeft] = useState<number>();
  const sentAt = request.sentAt === left ? undefined : request.sentAt;

  if (check.verified) {
    return (
      <div className="auth-success auth-reveal" role="status">
        <SuccessCheck size={64} />
        <h1 className="text-2xl font-semibold">Email verified</h1>
        <p className="text-[13px] text-muted-foreground">Your GoTradeBuddies account is ready. Sign in to open your private workspace.</p>
        <ButtonLink variant="primary" className="mt-2 w-full" href="/login">Continue to sign in</ButtonLink>
      </div>
    );
  }
  if (sentAt) {
    return (
      <div key="verify" className="auth-reveal">
        <AuthHeading title="Verify your email">{`Enter the ${CODE_LENGTH}-digit code from the email. This confirms your address and creates your account.`}</AuthHeading>
        <form action={checkAction} className="mb-4 grid gap-4">
          <CodeField label="Verification code" value={code} onChange={setCode} />
          {!check.error && !request.error && <SentPanel email={email} registration newAccount />}
          <AuthMessage error={check.error} />
          <Button type="submit" variant="primary" className="w-full" busy={checking} disabled={code.length < CODE_LENGTH}>
            {checking ? "Verifying…" : "Verify email"}
          </Button>
        </form>
        <form action={requestAction} className="grid gap-4">
          {bot}
          <AuthMessage error={request.error} />
          <ResendButton key={sentAt} sentAt={sentAt} pending={sending} waiting={waiting} />
          <Button variant="ghost" className="w-full" disabled={checking} onClick={() => { setLeft(sentAt); setCode(""); setDraft(undefined); }}>
            Use another address
          </Button>
        </form>
      </div>
    );
  }
  const row = (document: ConsentDocument, mandatory?: boolean) => (
    <ConsentRow key={document} document={document} given={given[document] ?? false} required={mandatory} onChange={(value) => setGiven({ ...given, [document]: value })} />
  );
  return (
    <>
      <AuthHeading title="Create account">Your own private trading workspace. No broker password or payment details needed.</AuthHeading>
      <form action={requestAction} className="grid gap-4">
        <TextField id="fullName" label="Full name" autoComplete="name" maxLength={2 * NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} required />
        <TextField id="email" label="Email address" type="email" autoComplete="username" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordPair label="Password" repeat="Confirm password" />
        {/* Nobody sees or reaches this field. Programs that fill in everything do. */}
        <div className="sr-only" aria-hidden="true">
          <input name="website" type="text" tabIndex={-1} autoComplete="off" aria-label="Leave empty" />
        </div>
        {required.length > 0 && (
          <fieldset className="consent-list">
            <legend>Required</legend>
            {required.map((document) => row(document, true))}
          </fieldset>
        )}
        <fieldset className="consent-list">
          <legend>Optional</legend>
          {row("marketing")}
        </fieldset>
        <DraftNote />
        {bot}
        <AuthMessage error={request.sentAt ? undefined : request.error} notice={request.sentAt ? undefined : notice} />
        <Button type="submit" variant="primary" className="w-full" busy={sending} disabled={waiting}>
          {sending ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 mb-0 text-[13px] text-muted-foreground">
        Already have an account?{" "}
        <Link className={authLink} href="/login">
          Sign in
        </Link>
      </p>
    </>
  );
}

/** The second step's form together with the first step's answers. */
function withDraft(form: FormData, draft: FormData | undefined) {
  const full = new FormData();
  for (const source of [draft, form]) source?.forEach((value, key) => full.set(key, value));
  return full;
}
