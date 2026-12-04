import { Check, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { AiDiagram } from "@/components/marketing/landing/ai-diagram";
import { DashboardPreview } from "@/components/marketing/landing/dashboard-preview";
import {
  AnalyticsVisual,
  AutofillVisual,
  CandidatesVisual,
  DecisionsVisual,
  EmailsVisual,
  InterviewVisual,
  ParsingVisual,
  PipelineVisual,
  ScreeningVisual,
} from "@/components/marketing/landing/feature-visuals";
import { HeroBoard } from "@/components/marketing/landing/hero-board";
import { LandingMotion } from "@/components/marketing/landing/landing-motion";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: { absolute: "HireWise — AI-powered recruitment for HR teams" },
  description:
    "HireWise reads every resume with Gemini, scores applicants against each job's criteria, and gives your HR team one workspace for the pipeline, interviews and hiring decisions.",
};

const HEADLINE = [
  ["Every", "resume", "read."],
  ["Every", "decision", "yours."],
];

const VALUES = [
  {
    title: "Resumes stop piling up",
    body: "Gemini turns each PDF or Word resume into a structured profile, so nobody retypes experience, education or skills.",
  },
  {
    title: "Shortlists you can explain",
    body: "Every match score comes with skill-by-skill evidence and your job's own weights, so a recommendation is never a mystery.",
  },
  {
    title: "People make the decisions",
    body: "AI only advises. Your HR team moves candidates, schedules interviews and selects or rejects, with every change recorded.",
  },
];

const STEPS = [
  { title: "Create and publish a job", body: "Describe the role, the skills that matter and how much each part of the profile counts towards the match score." },
  { title: "Candidates apply with their resume", body: "Applicants find the job in the candidate portal, upload a PDF or DOCX resume and apply. Their profile can fill itself from that resume." },
  { title: "AI analyses the resume", body: "Gemini extracts the candidate's details and compares them with the job, giving HR a weighted score with evidence for each skill." },
  { title: "HR reviews and moves the pipeline", body: "Drag candidates from Applied to Screening, Shortlisted and beyond. Shortlisting emails the candidate automatically." },
  { title: "Interviews are scheduled", body: "Book rounds, assign interviewers and get a warning before anyone is double-booked. Candidates and interviewers are emailed." },
  { title: "HR makes the final decision", body: "Select or reject from one place. The candidate is told, and the decision is kept in the history and in your reports." },
];

export default function LandingPage() {
  return (
    <>
      <LandingMotion />

      {/* ---------------------------------------------------------------- Hero */}
      <section aria-labelledby="hero-title" className="relative isolate -mt-16 overflow-hidden pt-16 lg:-mt-[4.5rem] lg:pt-[4.5rem]">
        <div data-hw="hero-bg" className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
          <div className="hw-grid-bg absolute inset-0" />
          <div className="absolute -top-56 right-[-12rem] h-[42rem] w-[42rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand)_22%,transparent),transparent)]" />
          <div className="absolute top-[28rem] left-[-14rem] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--ai)_14%,transparent),transparent)]" />
        </div>

        <div className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
          <div className="flex flex-col gap-8 lg:gap-10">
            <h1 id="hero-title" className="hw-display hw-h1 text-fg">
              {HEADLINE.map((line, li) => (
                <span key={li} className="block">
                  {line.map((w, wi) => (
                    <Fragment key={wi}>
                      <span className="hw-word">
                        <span
                          className={cn("hw-rise-word", li === 1 && "text-brand-ink")}
                          style={{ "--i": li * line.length + wi } as CSSProperties}
                        >
                          {w}
                        </span>
                      </span>
                      {wi < line.length - 1 ? " " : null}
                    </Fragment>
                  ))}
                </span>
              ))}
            </h1>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
              <p className="hw-lead hw-fade-up max-w-xl text-fg-muted" style={{ "--d": "380ms" } as CSSProperties}>
                HireWise is AI-powered recruitment for HR teams. Gemini reads each resume and scores the applicant against your job, and your team runs
                the pipeline, interviews and hiring decisions in one workspace.
              </p>
              <div className="hw-fade-up flex flex-wrap gap-3" style={{ "--d": "460ms" } as CSSProperties}>
                <ButtonLink href="/hr/dashboard" size="lg" className="hw-btn">
                  Open HR workspace
                </ButtonLink>
                <ButtonLink href="/portal/jobs" size="lg" variant="secondary" className="hw-btn">
                  Browse open roles
                </ButtonLink>
              </div>
            </div>
          </div>

          <div className="relative mt-14 pb-16 sm:mt-16 sm:pb-24 lg:mt-20">
            <HeroBoard />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Value */}
      <section aria-labelledby="value-title" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <h2 id="value-title" className="hw-display hw-h2 max-w-3xl text-fg">
            Built for HR teams who read hundreds of resumes and still want to know why a candidate is on the shortlist.
          </h2>
          <ul className="mt-12 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
            {VALUES.map((v, i) => (
              <li key={v.title} className={cn("md:px-8", i === 0 && "md:pl-0", i === VALUES.length - 1 && "md:pr-0")}>
                <h3 className="hw-display hw-h3 text-fg">{v.title}</h3>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-fg-muted">{v.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Features */}
      <section id="features" aria-labelledby="features-title" className="scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
            <h2 id="features-title" className="hw-display hw-h2 text-fg">
              Everything between the job post and the offer.
            </h2>
            <p className="hw-lead max-w-lg text-fg-muted lg:justify-self-end">
              One connected system for HR and candidates, with AI where it saves your team the most reading.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-6">
            <Tile className="md:col-span-4" title="AI candidate screening" ai body="Compare any candidate with a specific job. Gemini reports which required and optional skills are present, related or missing, and HireWise turns that into a weighted match score using your job's settings.">
              <ScreeningVisual />
            </Tile>
            <Tile className="md:col-span-2" title="AI resume parsing" ai body="PDF and DOCX resumes become structured profiles: contact details, experience, education, skills and certifications.">
              <ParsingVisual />
            </Tile>
            <Tile className="md:col-span-2" title="Resume upload and profile auto-fill" ai body="Candidates upload once and AI fills their profile. They review every change before anything is saved.">
              <AutofillVisual />
            </Tile>
            <Tile className="md:col-span-4" title="Recruitment pipeline" body="Drag candidates between stages on one board. Every move is saved with who made it, and shortlisting, selecting or rejecting emails the candidate automatically.">
              <PipelineVisual />
            </Tile>
            <Tile className="md:col-span-2" title="Interview management" body="Schedule and reschedule rounds, assign interviewers and collect feedback.">
              <InterviewVisual />
            </Tile>
            <Tile className="md:col-span-2" title="Hiring decisions" body="See who is awaiting a decision, who was selected and who was rejected.">
              <DecisionsVisual />
            </Tile>
            <Tile className="md:col-span-2" title="Recruitment analytics" body="A hiring funnel, applications over time and results by job, with CSV and PDF reports.">
              <AnalyticsVisual />
            </Tile>
            <Tile className="md:col-span-3" title="Candidate management" body="Every applicant in one list. Open a candidate to see their CV, screening results, application status and interviews together.">
              <CandidatesVisual />
            </Tile>
            <Tile className="md:col-span-3" title="Automated email notifications" body="Candidates and interviewers are emailed at each step through your Gmail, and every email's delivery status is logged.">
              <EmailsVisual />
            </Tile>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- How it works */}
      <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20 lg:px-8">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <h2 id="how-title" className="hw-display hw-h2 text-fg">
              From job post to new hire in six steps.
            </h2>
            <p className="hw-lead mt-5 max-w-md text-fg-muted">
              The same workflow your team already follows, with the reading and the follow-up emails taken care of.
            </p>
          </div>
          <ol data-hw="steps" className="relative">
            <span className="absolute top-2 bottom-2 left-[1.1875rem] w-px bg-line" aria-hidden />
            <span data-hw="steps-progress" className="absolute top-2 bottom-2 left-[1.1875rem] w-px origin-top bg-brand" aria-hidden />
            {STEPS.map((s, i) => (
              <li key={s.title} data-hw="step" className="hw-step relative flex gap-6 pb-12 last:pb-0">
                <span className="hw-step-dot relative z-10 inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-sm font-bold text-fg tabular-nums">
                  {i + 1}
                </span>
                <div className="pt-1.5">
                  <h3 className="hw-display hw-h3 text-fg">{s.title}</h3>
                  <p className="mt-2 max-w-lg text-[0.9375rem] leading-relaxed text-fg-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- AI */}
      <section id="ai" aria-labelledby="ai-title" className="hw-forest scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <h2 id="ai-title" className="hw-display hw-h2">
                Gemini does the reading. Your team does the deciding.
              </h2>
              <p className="hw-lead mt-5 max-w-lg text-[var(--on-forest-muted)]">
                HireWise uses Google&apos;s Gemini in two places: turning resumes into structured profiles, and comparing a candidate with a specific job.
              </p>
              <ul className="mt-10 flex flex-col gap-6">
                <AiPoint icon={Sparkles} title="Job-specific screening">
                  For each required and optional skill, Gemini says whether the evidence is present, related or absent. HireWise then calculates the
                  score from the weights you set for skills, experience, education and projects.
                </AiPoint>
                <AiPoint icon={UserCheck} title="Advisory, never automatic">
                  Scores help you prioritise. Only your HR team moves a candidate, schedules an interview or makes a hiring decision.
                </AiPoint>
                <AiPoint icon={ShieldCheck} title="Resumes are treated as untrusted">
                  Instructions hidden inside a resume are ignored, and candidates confirm AI-filled profile details before they are saved.
                </AiPoint>
              </ul>
            </div>
            <div data-hw="ai-visual" className="flex flex-col gap-4 self-center">
              <AiDiagram />
              <div className="rounded-2xl border border-[var(--forest-line)] bg-white/[0.04] p-4">
                <p className="mb-3 text-xs font-semibold text-[var(--on-forest-muted)]">Screening against “Senior Backend Engineer”</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    ["Node.js", "Present", "bg-[var(--mint-soft)] text-[var(--mint)]"],
                    ["Docker", "Related", "bg-amber-300/10 text-amber-200"],
                    ["Kubernetes", "Absent", "bg-white/[0.06] text-[var(--on-forest-muted)]"],
                  ].map(([skill, status, cls]) => (
                    <div key={skill} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2.5">
                      <span className="text-[0.8125rem] font-semibold text-[var(--on-forest)]">{skill}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", cls)}>{status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Product preview */}
      <section aria-labelledby="preview-title">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 id="preview-title" className="hw-display hw-h2 text-fg">
              A workspace your HR team can use on day one.
            </h2>
            <p className="hw-lead mx-auto mt-5 max-w-2xl text-fg-muted">
              Seven clear sections, in the order you hire: jobs, candidates, the pipeline, interviews, decisions and reports.
            </p>
          </div>
          <div data-hw="preview" className="mt-14">
            <DashboardPreview />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Audiences */}
      <section id="audiences" aria-labelledby="audiences-title" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <h2 id="audiences-title" className="sr-only">
            For HR teams and candidates
          </h2>
          <div className="grid gap-5 lg:grid-cols-2">
            <Audience
              title="For HR teams"
              lead="Less sorting, clearer decisions."
              points={[
                "Weighted AI scores with evidence for every skill",
                "A drag-and-drop pipeline with full stage history",
                "Interview scheduling with double-booking warnings",
                "Reports, CSV and PDF exports, and an activity log",
              ]}
              cta={{ href: "/hr/dashboard", label: "Open HR workspace" }}
            />
            <Audience
              title="For candidates"
              lead="A clear, respectful process."
              points={[
                "Apply to open roles with your resume",
                "Let AI fill in your profile, then review it before saving",
                "Email updates when you are shortlisted, interviewed or decided",
                "Track every application and interview in one place",
              ]}
              cta={{ href: "/portal/jobs", label: "Browse open roles" }}
              secondary={{ href: "/portal/sign-up", label: "Create an account" }}
            />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Final CTA */}
      <section aria-labelledby="cta-title" className="px-4 pt-4 pb-20 sm:px-6 sm:pb-28 lg:px-8">
        <div className="hw-forest relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] px-6 py-16 sm:px-12 sm:py-20 lg:px-16">
          <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(var(--on-forest)_1px,transparent_1px),linear-gradient(90deg,var(--on-forest)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_80%_20%,black,transparent_70%)]" aria-hidden />
          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
            <h2 id="cta-title" className="hw-display hw-h2 max-w-2xl">
              Give your team its reading time back.
            </h2>
            <div className="flex flex-col gap-6">
              <p className="hw-lead text-[var(--on-forest-muted)]">Open the HR workspace to publish a job and review applicants, or visit the careers portal as a candidate.</p>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/hr/dashboard" size="lg" className="hw-btn bg-[var(--mint)]! text-[var(--forest)]! hover:bg-[#63dfb9]!">
                  Open HR workspace
                </ButtonLink>
                <ButtonLink href="/portal/jobs" size="lg" variant="ghost" className="hw-btn border border-white/25 text-[var(--on-forest)]! hover:bg-white/10! hover:text-white!">
                  Browse open roles
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Tile({ title, body, ai, className, children }: { title: string; body: string; ai?: boolean; className?: string; children: ReactNode }) {
  return (
    <article
      data-hw="tile"
      className={cn(
        "hw-tile flex flex-col justify-between gap-6 rounded-[1.5rem] border border-line p-6",
        ai ? "bg-[linear-gradient(160deg,var(--ai-soft),var(--surface)_55%)]" : "bg-surface",
        className,
      )}
    >
      <div>
        <h3 className="hw-display hw-h3 text-fg">
          {title}
          {ai && <Sparkles className="ml-2 inline size-4 align-[-0.05em] text-ai-ink" aria-label="Uses AI" />}
        </h3>
        <p className="mt-2 max-w-xl text-[0.9375rem] leading-relaxed text-fg-muted">{body}</p>
      </div>
      {children}
    </article>
  );
}

function AiPoint({ icon: Icon, title, children }: { icon: typeof Sparkles; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--forest-line)] bg-white/[0.04] text-[var(--mint)]">
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <h3 className="text-base font-semibold text-[var(--on-forest)]">{title}</h3>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-[var(--on-forest-muted)]">{children}</p>
      </div>
    </li>
  );
}

function Audience({
  title,
  lead,
  points,
  cta,
  secondary,
}: {
  title: string;
  lead: string;
  points: string[];
  cta: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col rounded-[1.75rem] border border-line bg-canvas p-8 sm:p-10">
      <h3 className="text-sm font-semibold text-brand-ink">{title}</h3>
      <p className="hw-display hw-h3 mt-2 text-fg">{lead}</p>
      <ul className="mt-7 flex flex-1 flex-col gap-3.5">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-3 text-[0.9375rem] text-fg-muted">
            <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-brand-fg">
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-9 flex flex-wrap gap-3">
        <ButtonLink href={cta.href} className="hw-btn">
          {cta.label}
        </ButtonLink>
        {secondary && (
          <ButtonLink href={secondary.href} variant="secondary" className="hw-btn">
            {secondary.label}
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
