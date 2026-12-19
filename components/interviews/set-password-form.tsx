"use client";

import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

/** Interviewer chooses (after an invitation) or changes their password. */
export function SetPasswordForm({ firstTime }: { firstTime: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (password !== confirm) return setErrors({ confirm: "The passwords don't match" });
    setBusy(true);
    const res = await apiJson("POST", "/api/interviewer/password", { password, confirm });
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      return;
    }
    setPassword("");
    setConfirm("");
    toast.success(firstTime ? "Password set" : "Password changed", firstTime ? "Use it with your email address next time you sign in." : undefined);
    if (firstTime) router.push("/interviewer/interviews");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4">
      <Field id="new-password" label={firstTime ? "Choose a password" : "New password"} error={errors.password} hint="At least 8 characters, with a letter and a number.">
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          value={password}
          maxLength={72}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors((x) => ({ ...x, password: undefined }));
          }}
          aria-invalid={Boolean(errors.password) || undefined}
          aria-describedby="new-password-msg"
        />
      </Field>
      <Field id="confirm-password" label="Repeat the password" error={errors.confirm}>
        <PasswordInput
          id="confirm-password"
          autoComplete="new-password"
          value={confirm}
          maxLength={72}
          onChange={(e) => {
            setConfirm(e.target.value);
            setErrors((x) => ({ ...x, confirm: undefined }));
          }}
          aria-invalid={Boolean(errors.confirm) || undefined}
          aria-describedby="confirm-password-msg"
        />
      </Field>
      {formError && <Alert tone="danger">{formError}</Alert>}
      <div>
        <Button type="submit" loading={busy}>
          <KeyRound className="size-4" aria-hidden /> {firstTime ? "Set password and continue" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
