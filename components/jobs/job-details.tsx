import { CalendarClock, CalendarPlus, GraduationCap, History, Hourglass, Send, Users, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DonutChart } from "@/components/ui/donut-chart";
import { formatDateUTC } from "@/lib/format";
import { formatExperience } from "@/lib/labels";
import type { Job } from "@/lib/types";
import { todayUTC } from "@/lib/validation";

export type JobContentFields = Pick<
  Job,
  "summary" | "description" | "responsibilities" | "required_qualifications" | "preferred_qualifications" | "required_skills" | "optional_skills"
>;

/** Main column: description, responsibilities, qualifications, skills. */
export function JobContent({ job, skillsNote = "Used to match and screen candidates." }: { job: JobContentFields; skillsNote?: string }) {
  return (
    <div className="flex flex-col gap-6">
      <Card as="section" aria-label="Summary">
        <CardHeader title="Summary" />
        <CardBody>
          <p className="text-[0.9375rem] leading-relaxed text-fg">{job.summary}</p>
        </CardBody>
      </Card>

      <Card as="section" aria-label="Job description">
        <CardHeader title="Job description" />
        <CardBody className="flex flex-col gap-6">
          <TextBlock text={job.description} />
          <Subsection title="Responsibilities">
            <TextBlock text={job.responsibilities} />
          </Subsection>
          <div className="grid gap-6 md:grid-cols-2">
            <Subsection title="Required qualifications">
              <TextBlock text={job.required_qualifications} />
            </Subsection>
            <Subsection title="Preferred qualifications">
              <TextBlock text={job.preferred_qualifications} />
            </Subsection>
          </div>
        </CardBody>
      </Card>

      <Card as="section" aria-label="Skills">
        <CardHeader title="Skills" description={skillsNote} />
        <CardBody className="grid gap-6 md:grid-cols-2">
          <Subsection title={`Required (${job.required_skills.length})`}>
            <SkillChips skills={job.required_skills} required />
          </Subsection>
          <Subsection title={`Optional (${job.optional_skills.length})`}>
            <SkillChips skills={job.optional_skills} />
          </Subsection>
        </CardBody>
      </Card>
    </div>
  );
}

/** Side column: key facts and screening configuration. */
export function JobFacts({ job }: { job: Job }) {
  const weights = [
    { key: "tech", label: "Technical skills", value: job.technical_skills_weight, color: "var(--series-1)" },
    { key: "exp", label: "Experience", value: job.experience_weight, color: "var(--series-3)" },
    { key: "edu", label: "Education", value: job.education_weight, color: "var(--series-7)" },
    { key: "proj", label: "Projects / relevance", value: job.projects_weight, color: "var(--series-4)" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card as="section" aria-label="Key details">
        <CardHeader title="Key details" />
        <dl className="divide-y divide-line px-5 pt-3 pb-2 sm:px-6">
          <Fact icon={<Users />} label="Total applications" value={<span className="text-base font-bold text-fg tabular-nums">{job.application_count}</span>} />
          <Fact icon={<UsersRound />} label="Vacancies" value={job.vacancies} />
          <Fact icon={<Hourglass />} label="Experience" value={formatExperience(job.minimum_experience, job.maximum_experience)} />
          <Fact icon={<GraduationCap />} label="Education" value={job.education_requirements || <Muted>Not specified</Muted>} />
          <Fact icon={<CalendarClock />} label="Application deadline" value={<Deadline date={job.application_deadline} />} />
          <Fact icon={<CalendarPlus />} label="Created" value={formatDateUTC(job.created_at)} />
          <Fact icon={<History />} label="Last updated" value={formatDateUTC(job.updated_at)} />
          {job.published_at && <Fact icon={<Send />} label="First published" value={formatDateUTC(job.published_at)} />}
        </dl>
      </Card>

      <Card as="section" aria-label="Screening configuration">
        <CardHeader title="Screening configuration" description="Applied when AI screening is enabled." />
        <CardBody className="flex flex-col gap-5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-fg-muted">Pass threshold</span>
            <span className="font-bold text-fg tabular-nums">{job.min_passing_score}%</span>
          </div>
          <DonutChart bare stacked title="Scoring weights" unit="of score" data={weights} showValues={false} size={112} />
          <div>
            <p className="mb-1 text-xs font-semibold text-fg-subtle">Job-specific criteria</p>
            {job.screening_criteria ? (
              <p className="text-sm whitespace-pre-line text-fg-muted">{job.screening_criteria}</p>
            ) : (
              <Muted>None added</Muted>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

/** Multi-line text → bullet list; single paragraph → <p>. */
function TextBlock({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
  if (lines.length === 0) return <Muted>Not specified</Muted>;
  if (lines.length === 1) return <p className="text-sm leading-relaxed text-fg-muted">{lines[0]}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-fg-muted marker:text-brand">
      {lines.map((l, i) => (
        <li key={i}>{l}</li>
      ))}
    </ul>
  );
}

function Subsection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">{title}</h3>
      {children}
    </div>
  );
}

function SkillChips({ skills, required }: { skills: string[]; required?: boolean }) {
  if (skills.length === 0) return <Muted>None listed</Muted>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {skills.map((s) => (
        <li
          key={s}
          className={
            required
              ? "rounded-md border border-brand/25 bg-brand-soft px-2 py-1 text-xs font-semibold text-brand-ink"
              : "rounded-md border border-line bg-subtle px-2 py-1 text-xs font-semibold text-fg-muted"
          }
        >
          {s}
        </li>
      ))}
    </ul>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3 text-sm">
      <dt className="flex min-w-0 flex-1 items-center gap-2 text-fg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-subtle">
        {icon}
        {label}
      </dt>
      <dd className="max-w-[60%] text-right font-medium text-fg">{value}</dd>
    </div>
  );
}

function Deadline({ date }: { date: string | null }) {
  if (!date) return <Muted>Open until closed</Muted>;
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayUTC()}T00:00:00Z`)) / 86_400_000);
  return (
    <span className="flex flex-col items-end">
      {formatDateUTC(date)}
      <span className={days < 0 ? "text-xs text-danger-ink" : "text-xs text-fg-subtle"}>
        {days < 0 ? "Passed" : days === 0 ? "Closes today" : `${days} day${days === 1 ? "" : "s"} left`}
      </span>
    </span>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-sm text-fg-subtle">{children}</span>;
}
