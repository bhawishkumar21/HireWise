"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink, Spinner } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  audienceForNext,
  CONFIRM_STATUSES,
  destinationFor,
  safeNext,
  statusForAuthError,
  type AuthFlow,
  type ConfirmStatus,
} from "@/lib/auth-redirect";
import { apiJson } from "@/lib/client-api";

type View = { kind: "working" } | { kind: "status"; status: ConfirmStatus };

const COPY: Record<
  ConfirmStatus,
  { tone: "success" | "warning" | "danger"; title: string; body: string }
> = {
  confirmed: {
    tone: "success",
    title: "Your email address is confirmed",
    body: "This link was opened in a different browser from the one you signed up in, so you're not signed in here yet. Sign in with your email and password to continue.",
  },
  expired: {
    tone: "warning",
    title: "This link has expired or was already used",
    body: "Confirmation links work once and expire after a while. If you've already confirmed your email, just sign in. Otherwise, request a new link below.",
  },
  invalid: {
    tone: "danger",
    title: "We couldn't verify this link",
    body: "The link may be incomplete. Try signing in — if your email isn't confirmed yet, request a new link below.",
  },
  cancelled: {
    tone: "warning",
    title: "Google sign-in was cancelled",
    body: "No changes were made. You can try again or use your email and password.",
  },
  oauth_failed: {
    tone: "danger",
    title: "We couldn't finish signing you in with Google",
    body: "Please start again from the sign-in page, in the same browser. If it keeps happening, use your email and password.",
  },
};

/**
 * /auth/confirm — result of an e-mail link or Google sign-in that did not
 * land straight in the app. Also completes "implicit" links, whose tokens
 * (or error) arrive in the URL fragment, which only the browser can read.
 */
export function AuthConfirm() {
  const router = useRouter();
  const params = useSearchParams();
  const flow: AuthFlow = params.get("flow") === "oauth" ? "oauth" : "email";
  const next = safeNext(params.get("next"));
  const statusParam = params.get("status");
  const [view, setView] = useState<View>({ kind: "working" });
  // The fragment is read, cleared and used exactly once. (React Strict Mode
  // runs effects twice in development; a second run would find it gone.)
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    const hashError = hash.get("error_code") ?? hash.get("error");
    // Never leave tokens in the address bar or history.
    if (window.location.hash)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );

    (async () => {
      if (access_token && refresh_token) {
        const res = await apiJson<{ role?: string }>(
          "POST",
          "/api/auth/session",
          { access_token, refresh_token },
        );
        if (res.ok) {
          router.replace(
            destinationFor(res.data.role ?? "candidate", audienceForNext(next), next),
          );
          router.refresh();
          return;
        }
        setView({
          kind: "status",
          status: res.status === 403 ? "invalid" : "expired",
        });
        return;
      }
      const status: ConfirmStatus = hashError
        ? statusForAuthError(hashError, flow)
        : (CONFIRM_STATUSES as readonly string[]).includes(statusParam ?? "")
          ? (statusParam as ConfirmStatus)
          : "invalid";
      setView({ kind: "status", status });
    })();
  }, [flow, next, statusParam, router]);

  if (view.kind === "working") {
    return (
      <div
        className="flex flex-col items-center gap-3 py-6 text-center"
        role="status"
      >
        <Spinner className="size-6" />
        <p className="text-sm text-fg-muted">Finishing sign-in…</p>
      </div>
    );
  }

  const copy = COPY[view.status];
  const signInHref = `/portal/sign-in?${new URLSearchParams({ next })}`;
  return (
    <div className="flex flex-col gap-5">
      <Alert tone={copy.tone} title={copy.title}>
        {copy.body}
      </Alert>
      <ButtonLink href={signInHref} size="lg" className="w-full">
        Go to sign in
      </ButtonLink>
      {flow === "email" && view.status !== "confirmed" && (
        <ResendConfirmation />
      )}
    </div>
  );
}

/** Request a new sign-up confirmation e-mail (same answer whether or not the account exists). */
export function ResendConfirmation({
  initialEmail = "",
  compact = false,
}: {
  initialEmail?: string;
  compact?: boolean;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await apiJson<{ message: string }>(
      "POST",
      "/api/auth/resend-confirmation",
      { email },
    );
    setBusy(false);
    if (!res.ok) return setError(res.fieldErrors.email ?? res.error);
    setSent(res.data.message);
  }

  if (sent) {
    return (
      <Alert tone="success" title="Check your email">
        <span className="inline-flex items-start gap-2">
          <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {sent}
        </span>
      </Alert>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className={
        compact
          ? "flex flex-col gap-3"
          : "flex flex-col gap-3 border-t border-line pt-5"
      }
    >
      {!compact && (
        <p className="text-sm font-semibold text-fg">
          Need a new confirmation link?
        </p>
      )}
      <Field id="resend-email" label="Email" error={error ?? undefined}>
        <Input
          id="resend-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!error || undefined}
          aria-describedby="resend-email-msg"
        />
      </Field>
      <Button
        type="submit"
        variant="secondary"
        loading={busy}
        className="w-full"
      >
        Send a new confirmation link
      </Button>
      {compact && (
        <p className="text-center text-xs text-fg-subtle">
          Open the new link in this browser.{" "}
          <Link
            href="/portal/sign-up"
            className="font-semibold text-brand-ink hover:underline"
          >
            Create a different account
          </Link>
        </p>
      )}
    </form>
  );
}
