import { BrainCircuit, Cable, CalendarCheck2, ListChecks, MailCheck, ScrollText, Sparkles, UserCheck, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { AudienceStory } from "@/components/marketing/landing/audience-story";
import { BlurTitle } from "@/components/marketing/landing/blur-title";
import { ColorWaveTitle } from "@/components/marketing/landing/color-wave-title";
import { DashboardPreview } from "@/components/marketing/landing/dashboard-preview";
import { DemoCalendar } from "@/components/marketing/landing/demo-calendar";
import { FeedbackDeck } from "@/components/marketing/landing/feedback-deck";
import { HeroFlow } from "@/components/marketing/landing/hero-flow";
import { HeroTitle } from "@/components/marketing/landing/hero-title";
import { IntegrationArc } from "@/components/marketing/landing/integration-arc";
import { Journey } from "@/components/marketing/landing/journey";
import { LandingMotion } from "@/components/marketing/landing/landing-motion";
import { RolePanels } from "@/components/marketing/landing/role-panels";
import { AssignPreview, FeedbackPreview, ScreeningPreview } from "@/components/marketing/landing/showcases";
import { TalentBoard } from "@/components/marketing/landing/talent-board";
import { WordmarkFinale } from "@/components/marketing/landing/wordmark-finale";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: { absolute: "HireWise — find, meet and hire the right people" },
  description:
    "HireWise is a recruitment workspace for HR teams, interviewers and candidates. AI reads every resume and explains every match; people make every decision.",
};

const AI_POINTS = [
  { icon: ScrollText, title: "Resume processing", body: "PDF and DOCX resumes become structured profiles: experience, education, skills, projects and certifications." },
  { icon: ListChecks, title: "Job-specific matching", body: "Each required and optional skill is marked present, related or absent, with the evidence quoted." },
  { icon: BrainCircuit, title: "Weighted scoring", body: "Technical skills, experience, education and projects combine using the weights HR sets for that job." },
  { icon: UserCheck, title: "Advisory, never automatic", body: "Scores help HR prioritise. AI never moves a candidate, schedules an interview or decides." },
];

const SCHEDULING = [
  { icon: CalendarCheck2, title: "Today comes first", body: "The calendar opens on today. Pick any date and its interviews move into focus." },
  { icon: UsersRound, title: "The right panel", body: "Only active interviewers can be assigned, and a double booking is flagged before it happens." },
  { icon: MailCheck, title: "Everyone is told", body: "The candidate and each interviewer are emailed when a round is booked or moved." },
];

export default function LandingPage() {
  return (
    <>
      <LandingMotion />

      {/* ================================================================ Hero */}
      <section data-hw="hero" aria-labelledby="hero-title" className="relative isolate -mt-16 overflow-x-clip pt-16 lg:-mt-[4.5rem] lg:pt-[4.5rem]">
        <div data-hw="aura" className="hw-aura" aria-hidden />
        <div className="hw-dots" aria-hidden />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 sm:pt-14 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12 lg:px-8 lg:pt-16 lg:pb-24">
          <div className="flex flex-col gap-8">
            <HeroTitle id="hero-title" />
            <p className="hw-lead hw-fade-up max-w-[33rem] text-fg-muted" style={{ "--d": "520ms" } as CSSProperties}>
              HireWise is the recruitment workspace for HR teams, interviewers and candidates. AI reads every resume and explains every match. People make every decision.
            </p>
            <div className="hw-fade-up flex flex-wrap gap-3" style={{ "--d": "640ms" } as CSSProperties}>
              <ButtonLink href="/hr/dashboard" size="lg" className="hw-btn">
                Open the HR workspace
              </ButtonLink>
              <ButtonLink href="/portal/jobs" size="lg" variant="secondary" className="hw-btn">
                Browse open roles
              </ButtonLink>
            </div>
            <ul className="hw-fade-up grid max-w-[33rem] grid-cols-3 border-t border-line pt-5 text-[0.8125rem] leading-snug text-fg-muted" style={{ "--d": "760ms" } as CSSProperties}>
              <li className="pr-3"><span className="block font-semibold text-tone-2">Find</span>AI screening with evidence</li>
              <li className="border-l border-line px-3"><span className="block font-semibold text-tone-3">Meet</span>Interviews and structured feedback</li>
              <li className="border-l border-line pl-3"><span className="block font-semibold text-tone-1">Hire</span>Decisions on the record</li>
            </ul>
          </div>
          <HeroFlow />
        </div>
      </section>

      {/* ================================================================ Built for everyone (pinned five-step story) */}
      <section aria-labelledby="everyone-title" className="relative pb-20 md:pb-28 lg:pb-12">
        <div className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 md:pt-28 lg:px-8">
          <div className="mb-12 flex flex-col items-center text-center md:mb-14 lg:mb-0">
            <BlurTitle id="everyone-title" text="Built for everyone in the hiring room" accent="everyone" className="hw-display hw-h2 max-w-3xl text-fg" />
            <p data-hw="reveal" className="hw-lead mt-5 max-w-2xl text-fg-muted">
              Hiring breaks down in the gaps between people: a resume waits to be read, a shortlist waits for a reason, an interview waits for feedback. HireWise keeps everyone on one record.
            </p>
          </div>
        </div>
        <AudienceStory />
      </section>

      {/* ================================================================ Talent board (candidates) */}
      <section id="talent" aria-labelledby="talent-title" className="relative scroll-mt-20 overflow-x-clip bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div data-hw="reveal" className="mb-12 grid gap-6 lg:mb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-end">
            <ColorWaveTitle id="talent-title" text="Every applicant, seen as a person." className="hw-display hw-h2 text-fg" />
            <p className="hw-lead max-w-lg text-fg-muted lg:justify-self-end">
              Profiles, resumes, AI matches and interviewer feedback sit on one record, so a shortlist reads like a story instead of a spreadsheet.
            </p>
          </div>
          <TalentBoard />
        </div>
      </section>

      {/* ================================================================ Roles */}
      <section id="roles" aria-labelledby="roles-title" className="relative scroll-mt-20">
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div data-hw="reveal" className="mb-10 flex flex-col gap-4 md:mb-12 md:flex-row md:items-end md:justify-between">
            <h2 id="roles-title" className="hw-display hw-h2 max-w-2xl text-fg">
              Three roles. One hiring workflow.
            </h2>
            <p className="max-w-sm text-[0.9375rem] leading-relaxed text-fg-muted">
              Each person signs in to their own workspace and sees what their part of hiring needs. Hover or tap a role to look inside.
            </p>
          </div>
          <div data-hw="reveal">
            <RolePanels />
          </div>
        </div>
      </section>

      {/* ================================================================ How it works (HR workflow) */}
      <section id="how-it-works" aria-labelledby="how-title" className="relative scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div data-hw="reveal" className="mb-14 max-w-2xl lg:mb-20">
            <h2 id="how-title" className="hw-display hw-h2 text-fg">
              From application to decision, in seven connected steps.
            </h2>
            <p className="hw-lead mt-5 text-fg-muted">Everyone works on the same record, so nothing is retyped and nobody waits for an email to find out what happened.</p>
          </div>
          <Journey />
        </div>
      </section>

      {/* ================================================================ Integrations (turning arc) */}
      <section id="integrations" aria-labelledby="integrations-title" className="relative scroll-mt-20 px-4 pt-20 sm:px-6 md:pt-28 lg:px-8">
        <div data-hw="reveal" className="mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-line bg-surface px-4 pt-14 pb-10 shadow-[var(--shadow-md)] sm:px-10 md:pt-16">
          <div className="flex flex-col items-center text-center">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-[linear-gradient(140deg,var(--brand),var(--pink))] text-white shadow-[var(--glow-pink)]" aria-hidden>
              <Cable className="size-5" />
            </span>
            <BlurTitle id="integrations-title" text="Connected to the tools you already use" accent="tools you already use" className="hw-display hw-h2 mt-6 max-w-2xl text-fg" />
            <p className="mt-4 max-w-lg text-[0.9375rem] leading-relaxed text-fg-muted">Scroll, or choose a tile, to see what each connection does.</p>
          </div>
          <IntegrationArc />
        </div>
      </section>

      {/* ================================================================ Interview scheduling */}
      <section id="interviews" aria-labelledby="interviews-title" className="relative scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div data-hw="reveal" className="mb-12 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-end">
            <h2 id="interviews-title" className="hw-display hw-h2 text-fg">
              Interviews, on the day they happen.
            </h2>
            <p className="hw-lead max-w-lg text-fg-muted lg:justify-self-end">
              HR books the round and picks the panel. The calendar keeps today in focus, and every interviewer records structured feedback HR reviews before deciding.
            </p>
          </div>
          <div data-hw="reveal" className="overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-[var(--shadow-lg)]">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
              <p className="text-sm font-semibold text-fg">Interview calendar</p>
              <p className="text-xs text-fg-subtle">Preview with sample interviews. Try choosing another date.</p>
            </div>
            <DemoCalendar />
          </div>
          <ul data-hw="reveal" className="mt-10 grid gap-8 md:grid-cols-3">
            {SCHEDULING.map((p) => (
              <Point key={p.title} icon={p.icon} title={p.title} tone="brand">
                {p.body}
              </Point>
            ))}
          </ul>
          <div className="mt-16 grid gap-6 lg:grid-cols-2 lg:gap-10">
            <figure data-hw="reveal" className="flex flex-col gap-4">
              <AssignPreview />
              <figcaption className="text-sm text-fg-muted">
                <strong className="font-semibold text-fg">HR schedules and assigns.</strong> Pick the date, the type and the interviewers in one form.
              </figcaption>
            </figure>
            <figure data-hw="reveal" className="flex flex-col gap-4">
              <FeedbackPreview />
              <figcaption className="text-sm text-fg-muted">
                <strong className="font-semibold text-fg">Interviewers give structured feedback.</strong> Ratings, strengths, weaknesses and a recommendation, on the same scale.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ================================================================ AI screening */}
      <section id="ai" aria-labelledby="ai-title" className="relative scroll-mt-20 border-y border-line bg-surface">
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 md:py-28 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16 lg:px-8">
          <div data-hw="reveal">
            <h2 id="ai-title" className="hw-display hw-h2 text-fg">
              Screening that shows its working.
            </h2>
            <p className="hw-lead mt-5 max-w-lg text-fg-muted">
              HireWise uses Google&apos;s Gemini in two places: turning resumes into structured profiles, and comparing a candidate with a specific job.
            </p>
            <ul className="mt-10 flex flex-col gap-6">
              {AI_POINTS.map((p) => (
                <Point key={p.title} icon={p.icon} title={p.title} tone="ai">
                  {p.body}
                </Point>
              ))}
            </ul>
          </div>
          <div data-hw="reveal" className="self-center">
            <ScreeningPreview />
          </div>
        </div>
      </section>

      {/* ================================================================ Feedback deck */}
      <section id="feedback" aria-labelledby="feedback-title" className="relative scroll-mt-20 overflow-x-clip">
        <div className="mx-auto max-w-7xl px-4 pt-20 pb-10 sm:px-6 md:pt-28 lg:px-8">
          <div className="flex flex-col items-center text-center">
            <BlurTitle id="feedback-title" text="Every interviewer, heard" accent="heard" className="hw-display hw-h2 text-fg" />
            <p data-hw="reveal" className="hw-lead mt-5 max-w-xl text-fg-muted">
              Each interviewer rates the same criteria and makes a recommendation. HR reads them side by side before deciding.
            </p>
          </div>
          <div className="mt-6">
            <FeedbackDeck />
          </div>
          <p className="mt-4 text-center text-xs text-fg-subtle">Sample feedback, using the ratings and recommendations interviewers give in HireWise.</p>
        </div>
      </section>

      {/* ================================================================ Product preview */}
      <section id="product" aria-labelledby="preview-title" className="relative scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div data-hw="reveal" className="mb-12 max-w-2xl">
            <h2 id="preview-title" className="hw-display hw-h2 text-fg">
              A workspace your team can use on day one.
            </h2>
            <p className="hw-lead mt-5 text-fg-muted">Jobs, candidates, the pipeline, interviews, decisions and reports, in the order you hire.</p>
          </div>
          <div data-hw="reveal">
            <DashboardPreview />
          </div>
        </div>
      </section>

      {/* ================================================================ Final CTA (neon panel, dark tokens scoped inside) */}
      <section aria-labelledby="cta-title" className="px-4 pb-24 sm:px-6 md:pb-32 lg:px-8">
        <div data-theme="dark" className="neon-panel relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] px-6 py-20 sm:px-12 md:py-28 lg:px-16">
          <svg viewBox="0 0 400 400" className="pointer-events-none absolute -right-24 -bottom-32 size-[34rem] text-white/12" fill="none" stroke="currentColor" aria-hidden>
            <circle cx="200" cy="200" r="196" strokeWidth="1" />
            <circle cx="200" cy="200" r="150" strokeWidth="1" strokeDasharray="2 8" />
            <circle cx="200" cy="200" r="104" strokeWidth="1" />
          </svg>
          <div className="relative flex max-w-4xl flex-col gap-8">
            <ColorWaveTitle id="cta-title" text="Find them. Meet them. Hire them, with every step on the record." className="hw-display text-[clamp(2.3rem,1.3rem+3.6vw,4.8rem)] leading-[0.95] text-white" />
            <p className="hw-lead max-w-xl text-white/80">Open the HR workspace to publish a job and review applicants, or visit the careers portal as a candidate.</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/hr/dashboard" size="lg" className="hw-btn bg-none! bg-white! text-[#3a138f]! shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)]!">
                Open the HR workspace
              </ButtonLink>
              <ButtonLink href="/portal/jobs" size="lg" variant="ghost" className="hw-btn border border-white/30 text-white! hover:bg-white/10!">
                Browse open roles
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      <WordmarkFinale />
    </>
  );
}

function Point({ icon: Icon, title, tone, children }: { icon: typeof Sparkles; title: string; tone: "ai" | "brand"; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        className={
          tone === "ai"
            ? "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-ai/30 bg-ai-soft text-ai-ink"
            : "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand/30 bg-brand-soft text-brand-ink"
        }
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <h3 className="text-base font-semibold text-fg">{title}</h3>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-fg-muted">{children}</p>
      </div>
    </li>
  );
}
