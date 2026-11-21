import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#capabilities", label: "Capabilities" },
      { href: "/#how-it-works", label: "How it works" },
    ],
  },
  {
    title: "Workspaces",
    links: [
      { href: "/hr/dashboard", label: "HR workspace" },
      { href: "/portal/apply", label: "Candidate portal" },
    ],
  },
  {
    title: "Resources",
    links: [{ href: "/design-system", label: "Design system" }],
  },
] as const;

export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_repeat(3,1fr)] lg:px-8">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm text-fg-muted">
            AI-powered recruitment and applicant tracking for teams that want to hire well, and fairly.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <p className="mb-3 text-xs font-semibold tracking-wider text-fg-subtle uppercase">{col.title}</p>
            <ul className="flex flex-col gap-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-fg-muted transition-colors hover:text-fg">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-fg-subtle sm:px-6 lg:px-8">
          HireWise · Built with Next.js, Supabase, Gemini and n8n.
        </p>
      </div>
    </footer>
  );
}
