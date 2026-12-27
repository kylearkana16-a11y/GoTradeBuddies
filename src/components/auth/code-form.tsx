"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { cleanCode, CODE_LENGTH } from "@/lib/auth";
import { sendCode, verifyCode } from "@/server/actions/auth";
import { AuthHeading, AuthMessage } from "./auth-card";
import { useBotCheck } from "./bot-check";
import { authLink } from "./login-form";
import { ResendButton } from "./resend-button";
import { SentPanel } from "./sent-panel";

export function CodeForm({ botKey, registration }: { botKey?: string; registration: boolean }) {
  const [request, requestAction, sending] = useActionState(sendCode, {});
  const [check, checkAction, checking] = useActionState(verifyCode, {});
  const bot = useBotCheck(botKey, "sign-in-code", request);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  // The answer that "Use another address" set aside.
  const [left, setLeft] = useState<number>();
  const sentAt = request.sentAt === left ? undefined : request.sentAt;
  return (
    <>
      <AuthHeading title="Sign in by email">
        {sentAt ? `Enter the ${CODE_LENGTH}-digit code from the email, or open its link in this browser.` : "We will email you a one-time sign-in message."}
      </AuthHeading>
      {sentAt && (
        <form action={checkAction} className="mb-4 grid gap-4">
          <input type="hidden" name="email" value={email} />
          <TextField
            id="code"
            label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={"0".repeat(CODE_LENGTH)}
            className="tracking-[0.3em] tabular-nums"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            autoFocus
            required
          />
          {!check.error && <SentPanel email={email} registration={registration} sameBrowser />}
          <AuthMessage error={check.error} />
          <Button type="submit" variant="primary" className="w-full" busy={checking} disabled={code.length < CODE_LENGTH}>
            {checking ? "Checking…" : "Verify code"}
          </Button>
        </form>
      )}
      <form action={requestAction} className="grid gap-4">
        {sentAt && bot.check}
        <AuthMessage error={request.error} />
        {sentAt ? (
          <>
            <input type="hidden" name="email" value={email} />
            <ResendButton key={sentAt} sentAt={sentAt} pending={sending} waiting={bot.waiting} />
            <Button variant="ghost" className="w-full" onClick={() => { setLeft(sentAt); setCode(""); }}>
              Use another address
            </Button>
          </>
        ) : (
          <>
            <TextField
              id="email"
              label="Email address"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {bot.check}
            <Button type="submit" variant="primary" className="w-full" busy={sending} disabled={bot.waiting}>
              {sending ? "Sending…" : "Send message"}
            </Button>
          </>
        )}
      </form>
      <Link className={`${authLink} mt-4 inline-block`} href="/login">
        Back to sign in
      </Link>
    </>
  );
}
