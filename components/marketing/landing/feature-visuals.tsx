import { AlertTriangle, Check, FileText, GripVertical, Mail, MousePointer2, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

/* Small, decorative product snippets for the feature tiles (sample data, aria-hidden). */

const Pill = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", className)}>{children}</span>
);

export function ScreeningVisual() {
  const rows = [
    { label: "Skills", weight: 40, got: 36 },
    { label: "Experience", weight: 30, got: 27 },
    { label: "Education", weight: 15, got: 12 },
    { label: "Projects", weight: 15, got: 11 },
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface p-4" aria-hidden>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold text-fg-muted">Weighted match</p>
          <p className="hw-display text-4xl text-fg tabular-nums">86</p>
        </div>
        <Pill className="bg-ai-soft text-ai-ink">
          <Sparkles className="size-3" /> Strong match
        </Pill>
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-3 text-xs">
            <span className="text-fg-muted">{r.label}</span>
            <span className="relative h-2 overflow-hidden rounded-full bg-subtle">
              <span className="absolute inset-y-0 left-0 rounded-full bg-ai/25" style={{ width: `${(r.weight / 40) * 100}%` }} />
              <span className="absolute inset-y-0 left-0 rounded-full bg-ai" style={{ width: `${(r.got / 40) * 100}%` }} />
            </span>
            <span className="text-right font-semibold text-fg tabular-nums">
              {r.got}/{r.weight}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ParsingVisual() {
  const fields = [
    ["Experience", "2 roles"],
    ["Education", "2 degrees"],
    ["Skills", "11 found"],
    ["Certifications", "2 found"],
  ];
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
        <FileText className="size-4 text-fg-subtle" />
        <span className="text-xs font-semibold text-fg">resume.pdf</span>
        <Pill className="ml-auto bg-success-soft text-success-ink">Read</Pill>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {fields.map(([k, v]) => (
          <li key={k} className="rounded-xl border border-line bg-surface px-3 py-2">
            <span className="block text-[0.6875rem] text-fg-subtle">{k}</span>
            <span className="block text-sm font-semibold text-fg">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AutofillVisual() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3" aria-hidden>
      <div className="grid grid-cols-2 gap-2 text-[0.6875rem]">
        <span className="font-semibold text-fg-subtle">In your profile</span>
        <span className="flex items-center gap-1 font-semibold text-ai-ink">
          <Sparkles className="size-3" /> From your resume
        </span>
        <span className="text-fg-subtle italic">Empty</span>
        <span className="truncate rounded-md border border-line px-1.5 py-0.5 text-fg">+92 300 1234567</span>
      </div>
      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-fg">
        <span className="inline-flex size-4 items-center justify-center rounded bg-brand text-brand-fg">
          <Check className="size-3" strokeWidth={3} />
        </span>
        Add to my profile
      </p>
    </div>
  );
}

export function PipelineVisual() {
  const cols = [
    { t: "Screening", n: 2, c: "var(--series-5)" },
    { t: "Shortlisted", n: 3, c: "var(--series-3)" },
    { t: "Interview", n: 1, c: "var(--series-7)" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2" aria-hidden>
      {cols.map((col, i) => (
        <div key={col.t} className="flex flex-col gap-1.5 rounded-xl bg-subtle/70 p-2">
          <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-fg">
            <span className="size-1.5 rounded-full" style={{ background: col.c }} />
            {col.t}
          </span>
          {Array.from({ length: col.n }, (_, j) => (
            <span
              key={j}
              className={cn(
                "relative flex h-8 items-center gap-1.5 rounded-lg border bg-surface px-1.5",
                i === 1 && j === 2 ? "translate-x-2 -rotate-2 border-brand/40 shadow-md" : "border-line",
              )}
            >
              <GripVertical className="size-3 text-fg-subtle" />
              <span className="h-1.5 flex-1 rounded-full bg-subtle" />
              {i === 1 && j === 2 && <MousePointer2 className="absolute -right-2 -bottom-3 size-4 fill-fg text-surface" />}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function InterviewVisual() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      <div className="rounded-xl border border-line bg-surface p-3">
        <p className="text-xs font-semibold text-fg">Technical Interview</p>
        <p className="text-[0.6875rem] text-fg-muted">Tuesday, 11:00 to 12:00</p>
        <div className="mt-2 flex -space-x-1.5">
          {["NA", "FK"].map((i) => (
            <span key={i} className="inline-flex size-6 items-center justify-center rounded-full border-2 border-surface bg-brand-soft text-[0.5625rem] font-bold text-brand-ink">
              {i}
            </span>
          ))}
        </div>
      </div>
      <p className="flex items-center gap-1.5 rounded-xl bg-warning-soft px-3 py-2 text-[0.6875rem] font-medium text-warning-ink">
        <AlertTriangle className="size-3.5 shrink-0" /> An interviewer is already booked at this time
      </p>
    </div>
  );
}

export function DecisionsVisual() {
  const rows = [
    { name: "Sara Javed", tag: "Selected", cls: "bg-success-soft text-success-ink" },
    { name: "Usman Farooq", tag: "Awaiting decision", cls: "bg-warning-soft text-warning-ink" },
    { name: "Hamid Ali", tag: "Rejected", cls: "bg-danger-soft text-danger-ink" },
  ];
  return (
    <ul className="flex flex-col gap-1.5" aria-hidden>
      {rows.map((r) => (
        <li key={r.name} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
          <span className="text-xs font-semibold text-fg">{r.name}</span>
          <Pill className={cn("ml-auto", r.cls)}>{r.tag}</Pill>
        </li>
      ))}
    </ul>
  );
}

export function AnalyticsVisual() {
  const stages = [
    ["Received", 100],
    ["Under review", 72],
    ["Shortlisted", 44],
    ["Interview", 26],
    ["Selected", 12],
  ] as const;
  return (
    <ul className="flex flex-col gap-1.5" aria-hidden>
      {stages.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[0.6875rem]">
          <span className="text-fg-muted">{label}</span>
          <span className="h-2.5 rounded-[4px] bg-[var(--series-1)]" style={{ width: `${v}%` }} />
        </li>
      ))}
    </ul>
  );
}

export function CandidatesVisual() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3" aria-hidden>
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink">AK</span>
        <div>
          <p className="text-sm font-semibold text-fg">Ayesha Khan</p>
          <p className="text-[0.6875rem] text-fg-muted">Backend developer, Lahore</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {["Application status", "Resume / CV", "AI screening", "Interviews"].map((t, i) => (
          <Pill key={t} className={i === 0 ? "bg-brand text-brand-fg" : "border border-line text-fg-muted"}>
            {t}
          </Pill>
        ))}
      </div>
    </div>
  );
}

export function EmailsVisual() {
  const rows = [
    { t: "Application received", s: "Sent", cls: "bg-success-soft text-success-ink" },
    { t: "Interview scheduled", s: "Sent", cls: "bg-success-soft text-success-ink" },
    { t: "Candidate selected", s: "Queued", cls: "bg-subtle text-fg-muted" },
  ];
  return (
    <ul className="flex flex-col gap-1.5" aria-hidden>
      {rows.map((r) => (
        <li key={r.t} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
          <Mail className="size-3.5 text-fg-subtle" />
          <span className="text-xs text-fg">{r.t}</span>
          <Pill className={cn("ml-auto", r.cls)}>{r.s}</Pill>
        </li>
      ))}
    </ul>
  );
}
