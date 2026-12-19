import { BrainCircuit, ClipboardCheck, FileUp, Gavel, MessagesSquare, UserCheck, Users } from "lucide-react";
import type { CSSProperties } from "react";

/* The real HireWise flow, with who acts at each step. */
const STEPS = [
  { title: "Application", body: "A candidate applies to a published job with their resume.", who: "Candidate", tone: "var(--tone-2)", icon: FileUp },
  { title: "AI screening", body: "Gemini reads the resume and scores it against the job, with evidence.", who: "AI", tone: "var(--ai-ink)", icon: BrainCircuit },
  { title: "HR review", body: "HR reads the CV and the score, then moves the candidate on the pipeline.", who: "HR", tone: "var(--tone-1)", icon: Users },
  { title: "Interview assignment", body: "HR schedules the round and assigns interviewers. Everyone is emailed.", who: "HR", tone: "var(--tone-1)", icon: ClipboardCheck },
  { title: "Interview", body: "Interviewers open the candidate's profile and join the meeting link.", who: "Interviewer", tone: "var(--tone-3)", icon: MessagesSquare },
  { title: "Feedback", body: "Each interviewer submits ratings, notes and a recommendation.", who: "Interviewer", tone: "var(--tone-3)", icon: UserCheck },
  { title: "Hiring decision", body: "HR selects or rejects. The candidate is told and the decision is recorded.", who: "HR", tone: "var(--tone-1)", icon: Gavel },
];

/**
 * Horizontal journey on desktop, vertical on smaller screens. The progress
 * line fills and steps light up as the section scrolls (landing-motion.tsx);
 * with reduced motion every step is shown lit.
 */
export function Journey() {
  return (
    <div data-hw="journey" className="relative">
      {/* Desktop track */}
      <div className="relative hidden lg:block">
        <span className="absolute top-6 right-[7%] left-[7%] h-px bg-line" aria-hidden />
        <span data-hw="journey-line-x" className="absolute top-6 right-[7%] left-[7%] h-px origin-left bg-[linear-gradient(90deg,var(--brand),var(--ai)_55%,var(--pink))]" aria-hidden />
        <ol className="grid grid-cols-7 gap-4">
          {STEPS.map((s, i) => (
            <li key={s.title} data-hw="journey-step" className="jr-step flex flex-col items-center text-center">
              <span className="jr-dot relative z-10 inline-flex size-12 items-center justify-center rounded-2xl border border-line-strong bg-surface text-fg-muted">
                <s.icon className="size-5" aria-hidden />
              </span>
              <div className="jr-text mt-5">
                <p className="text-xs font-semibold" style={{ color: s.tone } as CSSProperties}>
                  {i + 1}. {s.who}
                </p>
                <h3 className="mt-1.5 text-[0.9375rem] font-semibold text-fg">{s.title}</h3>
                <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-fg-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Mobile / tablet track */}
      <ol className="relative lg:hidden">
        <span className="absolute top-2 bottom-2 left-6 w-px bg-line" aria-hidden />
        <span data-hw="journey-line-y" className="absolute top-2 bottom-2 left-6 w-px origin-top bg-[linear-gradient(180deg,var(--brand),var(--ai)_55%,var(--pink))]" aria-hidden />
        {STEPS.map((s, i) => (
          <li key={s.title} data-hw="journey-step-m" className="jr-step relative flex gap-5 pb-9 last:pb-0">
            <span className="jr-dot relative z-10 inline-flex size-12 shrink-0 items-center justify-center rounded-2xl border border-line-strong bg-surface text-fg-muted">
              <s.icon className="size-5" aria-hidden />
            </span>
            <div className="jr-text pt-1">
              <p className="text-xs font-semibold" style={{ color: s.tone } as CSSProperties}>
                {i + 1}. {s.who}
              </p>
              <h3 className="mt-1 text-base font-semibold text-fg">{s.title}</h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-fg-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
