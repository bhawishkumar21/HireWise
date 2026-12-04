import { BriefcaseBusiness, GraduationCap, Sparkles, UserRound, Wrench } from "lucide-react";

/*
 * Resume text on the left → structured profile fields on the right, joined by
 * connectors that GSAP draws when the section enters the viewport. Four rows on
 * each side share one height so the connectors line up at every width.
 */

const ROWS = [
  { text: "Ayesha Khan, Lahore. ayesha@example.com", field: "Personal details", value: "Name, email, location", icon: UserRound },
  { text: "Senior Software Engineer, Example Cloud Labs, 2022 to present", field: "Work experience", value: "2 roles, current role marked", icon: BriefcaseBusiness },
  { text: "MS Computer Science, Example Test University", field: "Education", value: "2 degrees with grades", icon: GraduationCap },
  { text: "TypeScript, React, PostgreSQL, Docker, Git", field: "Skills and tools", value: "Sorted by type", icon: Wrench },
];

export function AiDiagram() {
  return (
    <div className="grid items-stretch gap-4 md:grid-cols-[1fr_4.5rem_1fr] md:gap-0" aria-hidden>
      <div className="rounded-2xl border border-[var(--forest-line)] bg-white/[0.04] p-4">
        <p className="mb-3 text-xs font-semibold text-[var(--on-forest-muted)]">Resume (PDF or DOCX)</p>
        <ul className="flex flex-col gap-2">
          {ROWS.map((r) => (
            <li key={r.field} className="flex h-14 items-center rounded-xl bg-white/[0.04] px-3 text-[0.8125rem] leading-snug text-[var(--on-forest)]">
              <span className="line-clamp-2">{r.text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Card: 16px padding + 28px label, then 56px rows with 8px gaps → row centres at 72 + 64·i (308px tall). */}
      <svg viewBox="0 0 72 308" preserveAspectRatio="none" className="hidden h-full w-full md:block" data-hw="connectors">
        {[0, 1, 2, 3].map((i) => {
          const y = 72 + i * 64;
          return (
            <g key={i}>
              <path
                data-hw="connector"
                d={`M2 ${y} C 26 ${y - 9}, 46 ${y + 9}, 70 ${y}`}
                pathLength={1}
                fill="none"
                stroke="var(--mint)"
                strokeOpacity="0.8"
                strokeWidth="1.5"
                strokeDasharray="1"
                strokeDashoffset="0"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="2" cy={y} r="2.5" fill="var(--mint)" />
              <circle cx="70" cy={y} r="2.5" fill="var(--mint)" />
            </g>
          );
        })}
      </svg>

      <div className="rounded-2xl border border-[var(--mint)]/30 bg-[var(--mint-soft)] p-4">
        <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[var(--mint)]">
          <Sparkles className="size-3.5" /> Structured profile
        </p>
        <ul className="flex flex-col gap-2">
          {ROWS.map((r) => (
            <li key={r.field} className="flex h-14 items-center gap-3 rounded-xl bg-[var(--forest)]/60 px-3">
              <r.icon className="size-4 shrink-0 text-[var(--mint)]" />
              <span className="min-w-0">
                <span className="block text-[0.8125rem] font-semibold text-[var(--on-forest)]">{r.field}</span>
                <span className="block truncate text-xs text-[var(--on-forest-muted)]">{r.value}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
