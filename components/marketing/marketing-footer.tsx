import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#roles", label: "Roles" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#ai", label: "AI screening" },
      { href: "/#interviews", label: "Interviews" },
    ],
  },
  {
    title: "HR teams",
    links: [
      { href: "/hr/dashboard", label: "Open HR workspace" },
      { href: "/hr-sign-in", label: "HR sign in" },
      { href: "/interviewer-sign-in", label: "Interviewer sign in" },
    ],
  },
  {
    title: "Candidates",
    links: [
      { href: "/portal/jobs", label: "Browse open roles" },
      { href: "/portal/sign-up", label: "Create an account" },
      { href: "/portal/sign-in", label: "Candidate sign in" },
    ],
  },
  {
    title: "Resources",
    links: [{ href: "/design-system", label: "Design system" }],
  },
] as const;

export function MarketingFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(4,1fr)] lg:px-8">
        <div className="flex flex-col gap-4">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-fg-muted">Find them. Meet them. Hire them. One recruitment workspace for HR teams, interviewers and candidates.</p>
        </div>
        <nav aria-label="Footer" className="contents">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h2 className="mb-4 text-sm font-semibold text-fg">{col.title}</h2>
              <ul className="flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="hw-link-underline text-sm text-fg-muted transition-colors hover:text-fg">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-fg-subtle sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p>
            © <CopyrightYear /> HireWise. All rights reserved.
          </p>
          <p>Built with Next.js, Supabase, Gemini and n8n.</p>
        </div>
      </div>
    </footer>
  );
}

/** Cached so the footer stays part of the static, prerendered shell (Cache Components). */
async function CopyrightYear() {
  "use cache";
  return <>{new Date().getFullYear()}</>;
}
