"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ResendConfirmation } from "@/components/portal/auth-confirm";
import { AuthDivider, GoogleButton } from "@/components/portal/google-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { destinationFor, type Audience } from "@/lib/auth-redirect";
import { signInSchema, signUpSchema } from "@/lib/candidates/validation";
import { apiJson } from "@/lib/client-api";
import { fieldErrorsOf } from "@/lib/validation";

type Errors = Record<string, string | undefined>;

function errorsOf(e: import("zod").ZodError): Errors {
  return Object.fromEntries(Object.entries(fieldErrorsOf(e)).map(([k, v]) => [k, v?.[0]]));
}

export function SignInForm({ next, notice, audience = "candidate" }: { next: string; notice?: string | null; audience?: Audience }) {
  const router = useRouter();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setUnconfirmed(false);
    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setBusy(true);
    const res = await apiJson<{ role?: string }>("POST", "/api/auth/sign-in", parsed.data);
    if (!res.ok) {
      setBusy(false);
      setErrors(res.fieldErrors);
      setFormError(res.error);
      setUnconfirmed(res.status === 403); // email_not_confirmed (see /api/auth/sign-in)
      return;
    }
    router.push(destinationFor(res.data.role ?? "candidate", audience, next));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {notice && <Alert tone="warning">{notice}</Alert>}
        <Field id="email" label="Email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={values.email} onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))} aria-invalid={!!errors.email || undefined} aria-describedby="email-msg" />
        </Field>
        <Field id="password" label="Password" error={errors.password}>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={values.password}
            onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))}
            aria-invalid={!!errors.password || undefined}
            aria-describedby="password-msg"
          />
        </Field>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Button type="submit" size="lg" loading={busy} className="w-full">
          Sign in
        </Button>
      </form>
      {unconfirmed && audience === "candidate" && <ResendConfirmation initialEmail={values.email} compact />}
      {/* Interviewers: Google signs in to the invited account when the Google address matches it. */}
      {audience !== "hr" && (
        <>
          <AuthDivider />
          <GoogleButton next={next} />
        </>
      )}
      {audience === "candidate" ? (
        <p className="text-center text-sm text-fg-muted">
          New to HireWise?{" "}
          <Link href="/portal/sign-up" className="font-semibold text-brand-ink hover:underline">
            Create an account
          </Link>
        </p>
      ) : (
        <p className="text-center text-xs text-fg-subtle">
          {audience === "hr" ? "HR accounts are created by an administrator." : "Interviewer accounts are set up by your HR team — use the link in your invitation e-mail to choose a password."}
        </p>
      )}
    </div>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const [values, setValues] = useState({ full_name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // A ref, not state: a second submit in the same tick must see it immediately
  // (each extra sign-up request re-sends the confirmation email).
  const submitting = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    setFormError(null);
    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    submitting.current = true;
    setBusy(true);
    const res = await apiJson<{ needsConfirmation: boolean }>("POST", "/api/auth/sign-up", parsed.data);
    submitting.current = false;
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      return;
    }
    if (res.data.needsConfirmation) {
      setSentTo(parsed.data.email);
      return;
    }
    router.push("/portal/dashboard");
    router.refresh();
  }

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
          <MailCheck className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-bold text-fg">Check your email</h2>
        <p className="text-sm text-fg-muted">
          We sent a confirmation link to <strong className="text-fg">{sentTo}</strong>. Open it in this browser to activate your account and sign in.
        </p>
        <Link href="/portal/sign-in" className="text-sm font-semibold text-brand-ink hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  const set = (k: keyof typeof values) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field id="full_name" label="Full name" error={errors.full_name}>
          <Input id="full_name" autoComplete="name" value={values.full_name} onChange={set("full_name")} aria-invalid={!!errors.full_name || undefined} aria-describedby="full_name-msg" />
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={values.email} onChange={set("email")} aria-invalid={!!errors.email || undefined} aria-describedby="email-msg" />
        </Field>
        <Field id="password" label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
          <PasswordInput id="password" autoComplete="new-password" value={values.password} onChange={set("password")} aria-invalid={!!errors.password || undefined} aria-describedby="password-msg" />
        </Field>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Button type="submit" size="lg" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
      <AuthDivider />
      <GoogleButton next="/portal/dashboard" />
      <p className="text-center text-sm text-fg-muted">
        Already have an account?{" "}
        <Link href="/portal/sign-in" className="font-semibold text-brand-ink hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
