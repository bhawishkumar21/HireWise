"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Header account area. Props come from the server (session already verified). */
export function AccountMenu({
  user,
  signOutTo = "/portal/sign-in",
  subtitle,
}: {
  user: { name: string; email: string } | null;
  signOutTo?: string;
  /** Small label under the name, e.g. the HR role. */
  subtitle?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="hidden items-center gap-1 sm:flex">
        <ButtonLink href="/portal/sign-in" variant="ghost" size="sm">
          Sign in
        </ButtonLink>
        <ButtonLink href="/portal/sign-up" size="sm">
          Create account
        </ButtonLink>
      </div>
    );
  }

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => {});
    setBusy(false);
    toast.info("Signed out");
    router.push(signOutTo);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1">
      <span className="hidden items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 sm:inline-flex" title={user.email}>
        <Avatar name={user.name || user.email} size="sm" className="size-6 text-[0.625rem]" />
        <span className="flex flex-col leading-tight">
          <span className="max-w-[9rem] truncate text-xs font-semibold text-fg-muted">{user.name || user.email}</span>
          {subtitle && <span className="text-[0.625rem] font-semibold tracking-wide text-fg-subtle uppercase">{subtitle}</span>}
        </span>
      </span>
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        aria-label="Sign out"
        title="Sign out"
        className="inline-flex size-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50"
      >
        <LogOut className="size-[18px]" aria-hidden />
      </button>
    </div>
  );
}
