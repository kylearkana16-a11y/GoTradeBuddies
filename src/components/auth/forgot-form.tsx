"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { requestReset } from "@/server/actions/auth";
import { AuthHeading, AuthMessage } from "./auth-card";
import { useBotCheck } from "./bot-check";
import { authLink } from "./login-form";
import { ResendButton } from "./resend-button";
import { SentPanel } from "./sent-panel";

export function ForgotForm({ notice, botKey, registration }: { notice?: string; botKey?: string; registration: boolean }) {
  const [state, action, pending] = useActionState(requestReset, {});
  const { check, waiting } = useBotCheck(botKey, "recovery", state);
  const [email, setEmail] = useState("");
  const [asked, setAsked] = useState("");
  return (
    <>
      <AuthHeading title="Reset password">We will email you a link to choose a new one.</AuthHeading>
      <form action={action} onSubmit={() => setAsked(email)} className="grid gap-4">
        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {check}
        <AuthMessage error={state.error} notice={state.sentAt ? undefined : notice} />
        {state.sentAt && !state.error && <SentPanel email={asked} registration={registration} />}
        {state.sentAt ? (
          <ResendButton key={state.sentAt} sentAt={state.sentAt} pending={pending} waiting={waiting} />
        ) : (
          <Button type="submit" variant="primary" className="w-full" busy={pending} disabled={waiting}>
            {pending ? "Sending…" : "Send reset link"}
          </Button>
        )}
      </form>
      <Link className={`${authLink} mt-4 inline-block`} href="/login">
        Back to sign in
      </Link>
    </>
  );
}
