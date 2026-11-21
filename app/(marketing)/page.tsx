import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  ChartPie,
  Check,
  EyeOff,
  FileUser,
  ListChecks,
  Mail,
  ScanSearch,
  Sparkles,
  SquareKanban,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { ProductPreview } from "@/components/marketing/product-preview";
import { AiBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: { absolute: "HireWise — AI-powered recruitment & applicant tracking" },
};

interface Capability {
  icon: LucideIcon;
  title: string;
  body: string;
  ai?: boolean;
  wide?: boolean;
}

const CAPABILITIES: Capability[] = [
  {
    icon: ScanSearch,
    title: "AI resume screening & job matching",
    body: "Gemini reads every resume, extracts skills and experience, and scores each applicant against the role's weighted criteria — with a per-skill breakdown your team can inspect and challenge.",
    ai: true,
    wide: true,
  },
  {
    icon: EyeOff,
    title: "Blind screening",
    body: "Hide names, emails and phone numbers during first review so shortlists are built on skills alone.",
  },
  {
    icon: BriefcaseBusiness,
    title: "Job & criteria management",
    body: "Publish roles with a pass threshold, weighted skills and must-haves that drive automatic screening.",
  },
  {
    icon: SquareKanban,
    title: "Recruitment pipeline",
    body: "Move applicants through clear stages with a full audit trail of who changed what, and why.",
  },
  {
    icon: CalendarClock,
    title: "Interviews & feedback",
    body: "Book interviewer slots without double-booking and collect structured feedback after each round.",
  },
  {
    icon: Mail,
    title: "Automated notifications",
    body: "n8n workflows email candidates and interviewers the moment a decision or booking is made.",
  },
  {
    icon: ChartPie,
    title: "Reports & analytics",
    body: "See pipeline health, department demand and screening outcomes at a glance.",
  },
  {
    icon: UserRound,
    title: "Candidate portal",
    body: "Candidates browse roles, apply with a PDF resume and track every application in one place.",
  },
];

const STEPS = [
  { title: "Publish a role", body: "Define the job, the pass threshold and how much each skill matters." },
  { title: "Candidates apply", body: "Applicants upload a resume through the portal — duplicates are blocked." },
  { title: "AI screens & ranks", body: "Resumes are parsed and scored; clear misses are filtered out automatically." },
  { title: "HR decides", body: "Review a ranked, optionally anonymised shortlist, then approve and schedule." },
];

const STACK = ["Next.js", "Supabase", "PostgreSQL", "Gemini", "n8n"];

export default function LandingPage() {
  return (
    <>
      {/* ------------------------------------------------------------ Hero */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(var(--line)_1px,transparent_1px),linear-gradient(90deg,var(--line)_1px,transparent_1px)] [background-size:56px_56px] opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--brand-soft),transparent)]"
          aria-hidden
        />

        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 pt-16 pb-24 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:px-8 lg:pt-24 lg:pb-32">
          <div className="flex flex-col items-start">
            <span className="animate-rise">
              <AiBadge>AI-powered applicant tracking</AiBadge>
            </span>
            <h1
              className="mt-5 animate-rise text-4xl leading-[1.05] font-extrabold tracking-[-0.035em] text-fg sm:text-5xl lg:text-6xl"
              style={{ animationDelay: "60ms" }}
            >
              Hire the right people,{" "}
              <span className="relative whitespace-nowrap text-brand-ink">
                faster and fairer
                <svg viewBox="0 0 300 12" className="absolute -bottom-2 left-0 h-3 w-full text-brand/40" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 9c60-6 200-8 296-3" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>
              .
            </h1>
            <p
              className="mt-6 max-w-xl animate-rise text-lg leading-relaxed text-fg-muted text-pretty"
              style={{ animationDelay: "120ms" }}
            >
              HireWise brings jobs, candidates, AI resume screening, pipelines and interviews into one
              workspace — so your team spends its time on the best applicants, not on sorting PDFs.
            </p>
            <div className="mt-8 flex animate-rise flex-wrap gap-3" style={{ animationDelay: "180ms" }}>
              <ButtonLink href="/hr/dashboard" size="lg">
                Open HR workspace <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink href="/portal/apply" size="lg" variant="secondary">
                Browse open roles
              </ButtonLink>
            </div>
            <ul className="mt-8 flex animate-rise flex-wrap gap-x-6 gap-y-2 text-sm text-fg-muted" style={{ animationDelay: "240ms" }}>
              {["Weighted skill criteria", "Blind first review", "Full audit trail"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-brand" strokeWidth={2.5} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-rise lg:pl-8" style={{ animationDelay: "200ms" }}>
            <ProductPreview />
            <p className="sr-only">Illustration: an AI-screened, anonymised candidate card with an 86% match score.</p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ Stack */}
      <section aria-label="Technology" className="border-y border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-6 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">Built on a modern, open stack</p>
          <ul className="flex flex-wrap justify-center gap-x-8 gap-y-2">
            {STACK.map((s) => (
              <li key={s} className="text-[0.9375rem] font-bold tracking-tight text-fg-muted">
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------ Capabilities */}
      <section id="capabilities" className="scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Capabilities"
            title="Everything between “we’re hiring” and “welcome aboard”"
            body="One connected system for HR teams and candidates, from the first job post to the final decision."
          />
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((c) => (
              <CapabilityCard key={c.title} {...c} />
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="How it works" title="From job post to shortlist in four steps" />
          <ol className="relative mt-14 grid gap-8 md:grid-cols-4 md:gap-6">
            <span className="absolute top-5 right-[12.5%] left-[12.5%] hidden h-px bg-line-strong md:block" aria-hidden />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex flex-col items-start gap-3 md:items-center md:text-center">
                <span className="relative z-10 inline-flex size-10 items-center justify-center rounded-full border border-line-strong bg-surface text-sm font-bold text-brand-ink shadow-xs">
                  {i + 1}
                </span>
                <h3 className="text-base font-bold text-fg">{s.title}</h3>
                <p className="max-w-[16rem] text-sm leading-relaxed text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ Audiences */}
      <section id="audiences" className="scroll-mt-20">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:px-8">
          <AudienceCard
            tone="dark"
            eyebrow="For HR teams"
            title="Decisions you can explain."
            points={[
              "Ranked shortlists with transparent, per-skill AI scores",
              "Blind review mode that hides personal details",
              "Every status change logged with who, when and why",
              "Interview booking that prevents double-booking",
            ]}
            cta={{ href: "/hr/dashboard", label: "Open HR workspace" }}
            icon={ListChecks}
          />
          <AudienceCard
            tone="brand"
            eyebrow="For candidates"
            title="A clear, respectful process."
            points={[
              "Apply to open roles in a couple of minutes",
              "Evaluated on skills and experience first",
              "Email updates the moment a decision is made",
              "Track applications and interviews in one place",
            ]}
            cta={{ href: "/portal/apply", label: "Browse open roles" }}
            icon={FileUser}
          />
        </div>
      </section>

      {/* ------------------------------------------------------------ CTA */}
      <section className="px-4 pb-24 sm:px-6 lg:px-8">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-brand px-6 py-14 text-center sm:px-12 sm:py-16">
          <div
            className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_1px_1px,var(--brand-fg)_1px,transparent_0)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
            aria-hidden
          />
          <h2 className="relative text-3xl font-extrabold tracking-tight text-brand-fg sm:text-4xl">
            Ready to see your pipeline clearly?
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-brand-fg/80">
            Open the HR workspace to review applicants, or visit the careers portal as a candidate.
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/hr/dashboard" size="lg" className="bg-brand-fg text-brand hover:bg-brand-fg/90">
              Open HR workspace <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink
              href="/portal/apply"
              size="lg"
              variant="ghost"
              className="border border-brand-fg/30 text-brand-fg hover:bg-brand-fg/10 hover:text-brand-fg"
            >
              Candidate portal
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">{title}</h2>
      {body && <p className="mt-4 text-base text-fg-muted text-pretty">{body}</p>}
    </div>
  );
}

function CapabilityCard({ icon: Icon, title, body, ai, wide }: Capability) {
  return (
    <Card
      as="article"
      interactive
      className={cn(
        "group flex flex-col gap-4 p-6",
        wide && "sm:col-span-2 bg-[linear-gradient(135deg,var(--ai-soft),transparent_55%)]",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "inline-flex size-10 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105",
            ai ? "border-ai/25 bg-ai-soft text-ai-ink" : "border-brand/20 bg-brand-soft text-brand-ink",
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {ai && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-ai-ink">
            <Sparkles className="size-3.5" aria-hidden /> Powered by Gemini
          </span>
        )}
      </div>
      <div>
        <h3 className={cn("font-bold text-fg", wide ? "text-xl" : "text-base")}>{title}</h3>
        <p className={cn("mt-2 leading-relaxed text-fg-muted", wide ? "max-w-xl text-[0.9375rem]" : "text-sm")}>{body}</p>
      </div>
    </Card>
  );
}

function AudienceCard({
  tone,
  eyebrow,
  title,
  points,
  cta,
  icon: Icon,
}: {
  tone: "dark" | "brand";
  eyebrow: string;
  title: string;
  points: string[];
  cta: { href: string; label: string };
  icon: LucideIcon;
}) {
  const dark = tone === "dark";
  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-3xl border p-8 sm:p-10",
        dark ? "border-transparent bg-fg text-canvas" : "border-brand/20 bg-brand-soft text-fg",
      )}
    >
      <Icon
        className={cn("absolute -top-6 -right-6 size-40 rotate-12", dark ? "text-canvas/[0.06]" : "text-brand/10")}
        aria-hidden
      />
      <p className={cn("text-xs font-semibold tracking-wider uppercase", dark ? "text-canvas/60" : "text-brand-ink")}>{eyebrow}</p>
      <h3 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h3>
      <ul className="mt-6 flex flex-1 flex-col gap-3">
        {points.map((p) => (
          <li key={p} className={cn("flex items-start gap-3 text-[0.9375rem]", dark ? "text-canvas/80" : "text-fg-muted")}>
            <span
              className={cn(
                "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                dark ? "bg-canvas/10 text-canvas" : "bg-brand text-brand-fg",
              )}
            >
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <ButtonLink
          href={cta.href}
          variant={dark ? "secondary" : "primary"}
          className={dark ? "border-transparent bg-canvas text-fg hover:bg-canvas/90" : undefined}
        >
          {cta.label} <ArrowRight className="size-4" aria-hidden />
        </ButtonLink>
      </div>
    </div>
  );
}
