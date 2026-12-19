import { BrainCircuit, CalendarDays, Check, CircleDashed, FileText, Link2, Minus, ShieldCheck, UserPlus, Video } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/* Product previews for the landing page. Sample data only — decorative, hidden
   from assistive technology; the surrounding copy carries the meaning. */

/* ---------------- AI screening ---------------- */

const CRITERIA = [
  { label: "Technical skills", weight: 40, score: 88 },
  { label: "Experience", weight: 30, score: 76 },
  { label: "Education", weight: 15, score: 80 },
  { label: "Projects / relevance", weight: 15, score: 84 },
];

const EVIDENCE = [
  { skill: "React", state: "present", note: "Built a marketplace checkout UI (2 yrs)" },
  { skill: "TypeScript", state: "present", note: "Listed in three recent projects" },
  { skill: "Next.js", state: "related", note: "Has React SSR experience with Remix" },
  { skill: "GraphQL", state: "absent", note: "No evidence in the resume" },
] as const;

export function ScreeningPreview() {
  const overall = 83;
  return (
    <div className="hw-frame relative overflow-hidden rounded-[1.5rem]" aria-hidden>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <BrainCircuit className="size-4 text-ai-ink" />
        <span className="text-[0.8125rem] font-semibold text-fg">AI screening</span>
        <span className="ml-auto rounded-full border border-line px-2 py-0.5 text-[0.6875rem] text-fg-subtle">Sample data</span>
      </div>
      <div className="grid gap-4 bg-canvas p-4 sm:p-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {/* Resume → processing */}
        <div className="flex flex-col gap-3">
          <div data-hw="scan" className="relative overflow-hidden rounded-xl border border-line bg-surface p-3">
            <div className="flex items-center gap-2 text-[0.75rem] font-semibold text-fg">
              <FileText className="size-4 text-brand-ink" /> Sara_Javed_CV.pdf
            </div>
            <div className="mt-3 space-y-1.5">
              {[100, 86, 92, 64, 78, 55].map((w, i) => (
                <span key={i} className="block h-1.5 rounded-full bg-[color-mix(in_srgb,var(--fg)_10%,transparent)]" style={{ width: `${w}%` }} />
              ))}
            </div>
            <span data-hw="scan-beam" className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--ai)_28%,transparent),transparent)] opacity-0" />
          </div>
          <ol className="flex flex-col gap-1.5">
            {["Resume parsed into a profile", "Matched to “Frontend developer”", "Scored with this job's weights"].map((t) => (
              <li key={t} data-hw="scan-step" className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-[0.75rem] text-fg-muted">
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-ai text-ai-fg">
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ol>
        </div>

        {/* Score and evidence */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-3">
            <svg viewBox="0 0 36 36" className="size-16 shrink-0 -rotate-90">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--subtle)" strokeWidth="3" />
              <circle
                data-hw="score-ring"
                cx="18"
                cy="18"
                r="15.9"
                fill="none"
                stroke="url(#ai-score-grad)"
                strokeWidth="3"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={100 - overall}
              />
              <defs>
                <linearGradient id="ai-score-grad" x1="0" x2="1">
                  <stop offset="0" stopColor="var(--brand)" />
                  <stop offset="1" stopColor="var(--ai)" />
                </linearGradient>
              </defs>
            </svg>
            <div>
              <p className="font-display text-3xl leading-none font-semibold text-fg tabular-nums">{overall}%</p>
              <p className="mt-1 text-[0.75rem] text-fg-muted">Weighted match for this job</p>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            {CRITERIA.map((c) => (
              <div key={c.label} className="mb-2 last:mb-0">
                <div className="mb-1 flex justify-between text-[0.6875rem]">
                  <span className="text-fg-muted">
                    {c.label} <span className="text-fg-subtle">· weight {c.weight}%</span>
                  </span>
                  <span className="font-semibold text-fg tabular-nums">{c.score}</span>
                </div>
                <span className="block h-1.5 overflow-hidden rounded-full bg-subtle">
                  <span data-hw="crit-bar" className="block h-full origin-left rounded-full bg-brand" style={{ width: `${c.score}%` }} />
                </span>
              </div>
            ))}
          </div>
          <ul className="flex flex-col gap-1.5">
            {EVIDENCE.map((e) => (
              <li key={e.skill} className="flex items-start gap-2 rounded-lg border border-line bg-surface px-2.5 py-2">
                <span
                  className={cn(
                    "mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full",
                    e.state === "present" && "bg-success-soft text-success-ink",
                    e.state === "related" && "bg-warning-soft text-warning-ink",
                    e.state === "absent" && "bg-subtle text-fg-subtle",
                  )}
                >
                  {e.state === "present" ? <Check className="size-2.5" strokeWidth={3} /> : e.state === "related" ? <CircleDashed className="size-2.5" /> : <Minus className="size-2.5" />}
                </span>
                <span className="min-w-0 text-[0.6875rem] leading-snug">
                  <span className="font-semibold text-fg">{e.skill}</span>
                  <span className="text-fg-subtle"> · {e.state}</span>
                  <span className="block text-fg-muted">{e.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Interview management ---------------- */

export function AssignPreview() {
  return (
    <div className="hw-frame overflow-hidden rounded-[1.5rem]" aria-hidden>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <CalendarDays className="size-4 text-brand-ink" />
        <span className="text-[0.8125rem] font-semibold text-fg">Schedule interview</span>
        <span className="ml-auto text-[0.6875rem] text-fg-subtle">HR workspace</span>
      </div>
      <div className="flex flex-col gap-3 bg-canvas p-4">
        <Field label="Candidate" value="Usman Farooq · Data analyst" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Round" value="Technical interview" />
          <Field label="When" value="Tue 24 Dec · 11:00–12:00" />
        </div>
        <Field label="Meeting link" value="meet.google.com/xyz-abcd-efg" icon={<Link2 className="size-3.5 text-fg-subtle" />} />
        <div>
          <p className="mb-1.5 text-[0.6875rem] font-semibold text-fg-muted">Interviewers</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              ["Hina Malik", "Senior engineer", false],
              ["Omar Shah", "Data lead", false],
              ["Rida Noor", "Analyst", true],
            ].map(([n, d, nologin]) => (
              <span key={n as string} className="inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand-soft py-1 pr-2.5 pl-1 text-[0.6875rem] font-semibold text-fg">
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand text-[0.5625rem] text-brand-fg">
                  {(n as string).split(" ").map((x) => x[0]).join("")}
                </span>
                {n as string}
                <span className="font-normal text-fg-subtle">{d as string}</span>
                {nologin && <span className="rounded-full bg-warning-soft px-1.5 text-[0.5625rem] text-warning-ink">No login yet</span>}
              </span>
            ))}
            <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-1 text-[0.6875rem] text-fg-subtle">
              <UserPlus className="size-3" /> Add
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-[0.6875rem] text-fg-muted">
          Candidate and interviewers are emailed
          <span className="rounded-lg bg-brand px-2.5 py-1 font-semibold text-brand-fg">Schedule</span>
        </div>
      </div>
    </div>
  );
}

export function FeedbackPreview() {
  return (
    <div className="hw-frame overflow-hidden rounded-[1.5rem]" aria-hidden>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Video className="size-4 text-ai-ink" />
        <span className="text-[0.8125rem] font-semibold text-fg">Your feedback</span>
        <span className="ml-auto text-[0.6875rem] text-fg-subtle">Interviewer workspace</span>
      </div>
      <div className="flex flex-col gap-3 bg-canvas p-4">
        {[
          ["Technical skills", 4],
          ["Communication", 5],
          ["Problem-solving", 4],
          ["Overall rating", 4],
        ].map(([l, n]) => (
          <div key={l as string} className="flex items-center justify-between">
            <span className="text-[0.75rem] text-fg-muted">{l}</span>
            <span className="flex gap-1">
              {[1, 2, 3, 4, 5].map((d) => (
                <span key={d} className={cn("inline-flex size-6 items-center justify-center rounded-md text-[0.625rem] font-semibold", d === n ? "bg-ai text-ai-fg" : "border border-line text-fg-subtle")}>
                  {d}
                </span>
              ))}
            </span>
          </div>
        ))}
        <div className="rounded-xl border border-line bg-surface p-2.5 text-[0.6875rem] leading-relaxed text-fg-muted">
          <span className="font-semibold text-fg">Strengths:</span> clear SQL, explained trade-offs well.
          <br />
          <span className="font-semibold text-fg">Weaknesses:</span> limited dashboarding experience.
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {["Strong Hire", "Hire", "Maybe", "No Hire"].map((r) => (
            <span key={r} className={cn("rounded-lg border px-1 py-1.5 text-center text-[0.625rem] font-semibold", r === "Hire" ? "border-ai/50 bg-ai-soft text-ai-ink" : "border-line text-fg-subtle")}>
              {r}
            </span>
          ))}
        </div>
        <p className="flex items-center gap-1.5 text-[0.6875rem] text-fg-subtle">
          <ShieldCheck className="size-3.5" /> A recommendation advises. HR makes the decision.
        </p>
      </div>
    </div>
  );
}

function Field({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[0.6875rem] font-semibold text-fg-muted">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 py-2 text-[0.75rem] text-fg">
        {icon}
        {value}
      </div>
    </div>
  );
}

