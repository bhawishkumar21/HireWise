import { CircleAlert, Lightbulb, ScanText, ThumbsUp } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Disclosure, DisclosureGroup } from "@/components/ui/disclosure";
import { HudGauge } from "@/components/ui/hud-gauge";
import { Meter } from "@/components/ui/meter";
import { cn } from "@/lib/cn";
import { QUALITY_WEIGHTS, type QualityReport } from "@/lib/ai/resume-analysis-schemas";
import type { ParsedResume } from "@/lib/ai/schemas";

/* ---------- Quality overview + breakdown ---------- */

export function QualityOverview({ report }: { report: QualityReport }) {
  const judged = report.areas.filter((a) => a.score !== null).length;
  return (
    <Card as="section" aria-labelledby="quality-title" className="overflow-hidden">
      <div className="flex flex-col gap-5 p-3 sm:flex-row sm:items-center sm:gap-6">
        <div
          data-theme="dark"
          className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-[1.25rem] bg-canvas p-4 text-fg sm:p-5"
          style={{ backgroundImage: "radial-gradient(70% 60% at 50% 45%, rgba(113,55,232,0.32), transparent 70%), radial-gradient(50% 40% at 85% 90%, rgba(52,120,255,0.22), transparent 70%)" }}
        >
          <HudGauge value={report.overall} segments={report.areas.map((a) => a.score !== null && a.score >= 70)} size={180} label="Resume quality score" caption={`${judged} of ${report.areas.length} areas`} />
        </div>
        <div className="min-w-0 flex-1 px-3 pb-3 sm:px-0 sm:pr-5 sm:pb-0">
          <h2 id="quality-title" className="font-display text-lg font-bold tracking-[-0.02em] text-fg">
            Resume quality score
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            A weighted average of the {judged} areas below that could be assessed from your document. It reflects how clearly your resume presents you — it is not a prediction of
            being hired or of passing any applicant tracking system.
          </p>
          {report.document_readability !== "text" && (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning-ink">
              <ScanText className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {report.document_readability === "image_only"
                ? "Your file looks like a scanned image. Its text was read visually and may be incomplete, and many applicant tracking systems can't read image-only resumes. A text-based PDF or DOCX is safer."
                : report.document_readability === "mixed"
                  ? "Parts of your file appear to be images. Text inside images may not be read by applicant tracking systems."
                  : "We couldn't tell whether all of your file's text is machine-readable."}
            </p>
          )}
          {report.source_format === "docx" && <p className="mt-2 text-xs text-fg-subtle">DOCX files are reviewed from their text, so visual layout is only partly assessed.</p>}
        </div>
      </div>
    </Card>
  );
}

export function QualityBreakdown({ report }: { report: QualityReport }) {
  return (
    <Card as="section" aria-labelledby="breakdown-title">
      <CardHeader title={<span id="breakdown-title">Quality breakdown</span>} description="Each area is scored 0–100 with the reason. The weight shows how much it counts towards the overall score." />
      <ul className="flex flex-col divide-y divide-line px-5 pt-1 pb-2 sm:px-6">
        {report.areas.map((a) => (
          <li key={a.area} className="py-4">
            {a.score === null ? (
              <div className="flex items-baseline gap-2 text-sm">
                <span className="font-medium text-fg">{a.label}</span>
                <span className="text-xs text-fg-subtle">weight {QUALITY_WEIGHTS[a.area]}%</span>
                <span className="ml-auto rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold text-fg-subtle">Not assessed</span>
              </div>
            ) : (
              <Meter label={a.label} value={a.score} tag={`weight ${QUALITY_WEIGHTS[a.area]}%`} tone={a.area === "ats" || a.area === "formatting" ? "ai" : "brand"} />
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{a.explanation}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Strengths and weaknesses ---------- */

export function StrengthsWeaknesses({ report }: { report: QualityReport }) {
  // Side by side on tablets; stacked from lg, where they share the report's half-width
  // column with the score card, beside the taller quality breakdown.
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-1">
      <PointList id="strengths-title" title="Strengths" icon={<ThumbsUp className="size-4" />} tone="brand" items={report.strengths} empty="No specific strengths were identified." />
      <PointList id="weaknesses-title" title="Weaknesses" icon={<CircleAlert className="size-4" />} tone="pink" items={report.weaknesses} empty="No specific weaknesses were identified." />
    </div>
  );
}

function PointList({ id, title, icon, tone, items, empty }: { id: string; title: string; icon: ReactNode; tone: "brand" | "pink"; items: string[]; empty: string }) {
  return (
    <Card as="section" aria-labelledby={id}>
      <CardHeader
        title={
          <span id={id} className="inline-flex items-center gap-2">
            <span className={cn("inline-flex size-7 items-center justify-center rounded-lg", tone === "brand" ? "bg-brand-soft text-brand-ink" : "bg-pink-soft text-pink-ink")} aria-hidden>
              {icon}
            </span>
            {title}
          </span>
        }
      />
      {items.length === 0 ? (
        <p className="px-5 pt-3 pb-5 text-sm text-fg-subtle sm:px-6">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5 px-5 pt-3 pb-5 sm:px-6">
          {items.map((t) => (
            <li key={t} className="flex gap-2.5 text-sm text-fg">
              <span className={cn("mt-2 size-1.5 shrink-0 rounded-full", tone === "brand" ? "bg-brand" : "bg-pink")} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Improvement suggestions ---------- */

const PRIORITY = [
  { key: "high", title: "High priority", hint: "Likely to affect how your resume is read", dot: "var(--pink)" },
  { key: "medium", title: "Medium priority", hint: "Clear improvements", dot: "var(--brand)" },
  { key: "optional", title: "Optional improvements", hint: "Polish", dot: "var(--ai)" },
] as const;

export function Suggestions({ report }: { report: QualityReport }) {
  return (
    <Card as="section" aria-labelledby="suggestions-title">
      <CardHeader
        title={
          <span id="suggestions-title" className="inline-flex items-center gap-2">
            <Lightbulb className="size-4 text-brand-ink" aria-hidden /> Improvement suggestions
          </span>
        }
        description="Each suggestion explains what to change, why, and how. Example wording only rephrases what your resume already says — replace any [bracketed] placeholder with your real figures, or leave it out."
      />
      {report.suggestions.length === 0 ? (
        <p className="px-5 pt-3 pb-5 text-sm text-fg-subtle sm:px-6">No improvements were suggested for this resume.</p>
      ) : (
        <div className="flex flex-col gap-5 px-5 pt-4 pb-5 sm:px-6">
          {PRIORITY.map((p) => {
            const items = report.suggestions.filter((s) => s.priority === p.key);
            if (items.length === 0) return null;
            return (
              <div key={p.key}>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">
                  <span className="size-2 rounded-full" style={{ background: p.dot }} aria-hidden />
                  {p.title} <span className="font-medium tracking-normal normal-case">· {items.length} · {p.hint}</span>
                </h3>
                <DisclosureGroup>
                  {items.map((s, i) => (
                    <Disclosure key={`${s.title}-${i}`} title={s.title} meta={AREA_LABEL[s.area]}>
                      <dl className="grid gap-3 text-sm">
                        <Field label="What needs improvement">{s.what}</Field>
                        <Field label="Why it matters">{s.why}</Field>
                        <Field label="How to improve it">{s.how}</Field>
                        {s.example && (
                          <div className="rounded-xl border border-brand/20 bg-brand-soft/40 p-3">
                            {s.original && (
                              <>
                                <dt className="text-xs font-semibold text-fg-subtle">Your current wording</dt>
                                <dd className="mt-0.5 mb-2 text-fg-muted line-through decoration-fg-subtle/50">{s.original}</dd>
                              </>
                            )}
                            <dt className="text-xs font-semibold text-brand-ink">Example of improved wording</dt>
                            <dd className="mt-0.5 font-medium text-fg">{s.example}</dd>
                          </div>
                        )}
                      </dl>
                    </Disclosure>
                  ))}
                </DisclosureGroup>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

const AREA_LABEL: Record<QualityReport["suggestions"][number]["area"], string> = {
  summary: "Summary",
  experience: "Experience",
  skills: "Skills",
  achievements: "Achievements",
  projects: "Projects",
  education: "Education",
  formatting: "Formatting",
  ats: "ATS",
  structure: "Structure",
  other: "General",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 text-fg">{children}</dd>
    </div>
  );
}

/* ---------- Extracted information ---------- */

const NA = <span className="text-fg-subtle italic">Not found in your resume</span>;
const dateRange = (a: string | null, b: string | null, current?: boolean | null) => {
  const f = (d: string | null) => (d ? d.slice(0, 7) : null);
  const end = current ? "present" : f(b);
  return [f(a), end].filter(Boolean).join(" – ") || null;
};

export function ExtractedInfo({ data }: { data: ParsedResume }) {
  const pi = data.personal_information;
  const contact = [pi.email, pi.phone, pi.location, pi.linkedin_url, pi.github_url, pi.portfolio_url].filter(Boolean) as string[];
  const n = (xs: unknown[]) => (xs.length ? `${xs.length}` : "—");
  return (
    <Card as="section" aria-labelledby="extracted-title">
      <CardHeader title={<span id="extracted-title">Information found in your resume</span>} description="Read directly from your file. Nothing is added: anything missing is shown as not found." />
      <div className="px-5 pt-4 pb-5 sm:px-6">
        <DisclosureGroup>
          <Disclosure title="Name & contact" meta={pi.full_name ? "found" : "—"}>
            <p className="text-sm font-semibold text-fg">{pi.full_name ?? NA}</p>
            {contact.length ? (
              <ul className="mt-1 flex flex-col gap-0.5 text-sm text-fg-muted">
                {contact.map((c) => (
                  <li key={c} className="break-all">{c}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm">{NA}</p>
            )}
          </Disclosure>
          <Disclosure title="Professional summary" meta={data.professional_summary ? "found" : "—"}>
            <p className="text-sm whitespace-pre-line text-fg">{data.professional_summary ?? data.career_objective ?? NA}</p>
          </Disclosure>
          <Disclosure title="Work experience" meta={n(data.work_experience)}>
            {data.work_experience.length ? (
              <ul className="flex flex-col gap-3">
                {data.work_experience.map((w, i) => (
                  <li key={i} className="text-sm">
                    <p className="font-semibold text-fg">
                      {w.job_title ?? "Role"} {w.company_name && <span className="font-normal text-fg-muted">· {w.company_name}</span>}
                    </p>
                    {dateRange(w.start_date, w.end_date, w.currently_working) && <p className="text-xs text-fg-subtle">{dateRange(w.start_date, w.end_date, w.currently_working)}</p>}
                    {w.description && <p className="mt-1 text-fg-muted">{w.description}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">{NA}</p>
            )}
          </Disclosure>
          <Disclosure title="Education" meta={n(data.education)}>
            {data.education.length ? (
              <ul className="flex flex-col gap-2 text-sm">
                {data.education.map((e, i) => (
                  <li key={i}>
                    <span className="font-semibold text-fg">{[e.degree, e.field_of_study].filter(Boolean).join(", ") || "Qualification"}</span>
                    {e.institution && <span className="text-fg-muted"> · {e.institution}</span>}
                    {dateRange(e.start_date, e.end_date) && <span className="text-xs text-fg-subtle"> · {dateRange(e.start_date, e.end_date)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">{NA}</p>
            )}
          </Disclosure>
          <Disclosure title="Technical skills & tools" meta={n([...data.technical_skills, ...data.tools])}>
            <Chips items={[...data.technical_skills, ...data.tools]} />
          </Disclosure>
          <Disclosure title="Soft skills" meta={n(data.soft_skills)}>
            <Chips items={data.soft_skills} />
          </Disclosure>
          <Disclosure title="Certifications" meta={n(data.certifications)}>
            {data.certifications.length ? (
              <ul className="flex flex-col gap-1 text-sm">
                {data.certifications.map((c, i) => (
                  <li key={i} className="text-fg">
                    {c.name} {c.issuing_organization && <span className="text-fg-muted">· {c.issuing_organization}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">{NA}</p>
            )}
          </Disclosure>
          <Disclosure title="Projects" meta={n(data.projects)}>
            {data.projects.length ? (
              <ul className="flex flex-col gap-3 text-sm">
                {data.projects.map((p, i) => (
                  <li key={i}>
                    <p className="font-semibold text-fg">{p.name}</p>
                    {p.description && <p className="text-fg-muted">{p.description}</p>}
                    {p.technologies.length > 0 && <p className="mt-0.5 text-xs text-fg-subtle">{p.technologies.join(" · ")}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">{NA}</p>
            )}
          </Disclosure>
          <Disclosure title="Languages" meta={n(data.languages)}>
            <Chips items={data.languages} />
          </Disclosure>
          <Disclosure title="Achievements & awards" meta={n([...data.achievements, ...data.awards, ...data.work_experience.flatMap((w) => w.achievements)])}>
            {[...data.achievements, ...data.awards, ...data.work_experience.flatMap((w) => w.achievements)].length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-fg">
                {[...data.achievements, ...data.awards, ...data.work_experience.flatMap((w) => w.achievements)].map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">{NA}</p>
            )}
          </Disclosure>
        </DisclosureGroup>
      </div>
    </Card>
  );
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm">{NA}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <li key={s} className="rounded-full border border-line bg-subtle px-2.5 py-0.5 text-xs font-medium text-fg">
          {s}
        </li>
      ))}
    </ul>
  );
}
