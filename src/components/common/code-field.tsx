"use client";

import { useState } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cleanCode, CODE_LENGTH } from "@/lib/auth";

/** A one-time code in separate boxes. It is one field, so pasting, autofill and the move to the next box need no handling of their own. */
export function CodeField({ id = "code", label, value, onChange }: { id?: string; label: string; value: string; onChange: (code: string) => void }) {
  const [focused, setFocused] = useState(false);
  const next = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <Field label={label} htmlFor={id}>
      <div className="code-field">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span key={i} aria-hidden="true" data-filled={value[i] ? true : undefined} data-next={(focused && i === next) || undefined}>
            {value[i]}
          </span>
        ))}
        <Input
          id={id}
          name={id}
          // Only the drawn boxes are seen.
          className="absolute inset-0 h-full border-transparent bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent hover:border-transparent focus-visible:border-transparent focus-visible:outline-none"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          onChange={(e) => onChange(cleanCode(e.target.value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // The drawn boxes show only the end of the code, so typing always continues there.
          onSelect={(e) => {
            const { selectionStart, selectionEnd, value: typed } = e.currentTarget;
            if (selectionStart === selectionEnd && selectionEnd !== typed.length) e.currentTarget.setSelectionRange(typed.length, typed.length);
          }}
          autoFocus
          required
        />
      </div>
    </Field>
  );
}
