import { BriefcaseBusiness, ClipboardCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";

export type SignInRole = "hr" | "interviewer" | "candidate";

/** The existing sign-in page for each kind of account. */
export const SIGN_IN_ROLES = [
  { role: "hr", href: "/hr-sign-in", label: "HR", hint: "Jobs, candidates and hiring", icon: BriefcaseBusiness },
  { role: "interviewer", href: "/interviewer-sign-in", label: "Interviewer", hint: "Your interviews and feedback", icon: ClipboardCheck },
  { role: "candidate", href: "/portal/sign-in", label: "Candidate", hint: "Your applications and profile", icon: UserRound },
] as const satisfies readonly { role: SignInRole; href: string; label: string; hint: string; icon: unknown }[];

/**
 * Switches between the three sign-in pages. Navigation only: every page and
 * API decides access from the signed-in account's role on the server, never
 * from the option picked here.
 */
export function SignInRoles({ current }: { current: SignInRole }) {
  return (
    <nav aria-label="Choose how you sign in" className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-subtle p-1">
      {SIGN_IN_ROLES.map((r) => {
        const on = r.role === current;
        return (
          <Link
            key={r.role}
            href={r.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors sm:text-sm",
              on ? "bg-surface-raised text-brand-ink shadow-sm" : "text-fg-muted hover:bg-surface hover:text-fg",
            )}
          >
            <r.icon className="size-4 shrink-0" aria-hidden />
            {r.label}
          </Link>
        );
      })}
    </nav>
  );
}
