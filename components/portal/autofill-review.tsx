"use client";

import { FileText, Info, Plus, Sparkles, TriangleAlert } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { CertificationItems, EducationItems, ExperienceItems, ProjectItems } from "@/components/ai/parsing-review-items";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { TagInput } from "@/components/ui/tag-input";
import { buildApplyRows, withAchievements, type ApplySection } from "@/lib/ai/apply-parsed";
import { sameEducation, sameExperience, sameName, type EduKey, type ExpKey } from "@/lib/ai/profile-match";
import type { ParsedResume } from "@/lib/ai/schemas";
import { apiJson } from "@/lib/client-api";

/** What the profile already has (server-provided), for comparison. */
export interface ProfileSnapshot {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  professional_headline: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  professional_summary: string;
  career_objective: string;
  skills: string[];
  education: EduKey[];
  experience: ExpKey[];
  projects: string[];
  certifications: string[];
}

type PersonalKey = "full_name" | "phone" | "location" | "professional_headline" | "linkedin_url" | "github_url" | "portfolio_url";
type SummaryKey = "professional_summary" | "career_objective";

const PERSONAL: { key: PersonalKey; label: string; from: keyof ParsedResume["personal_information"] }[] = [
  { key: "full_name", label: "Full name", from: "full_name" },
  { key: "phone", label: "Phone", from: "phone" },
  { key: "location", label: "Location", from: "location" },
  { key: "professional_headline", label: "Headline", from: "headline" },
  { key: "linkedin_url", label: "LinkedIn", from: "linkedin_url" },
  { key: "github_url", label: "GitHub", from: "github_url" },
  { key: "portfolio_url", label: "Portfolio website", from: "portfolio_url" },
];
const SUMMARY: { key: SummaryKey; label: string; rows: number }[] = [
  { key: "professional_summary", label: "About you", rows: 5 },
  { key: "career_objective", label: "Career objective", rows: 3 },
];

const norm = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Folds each role's achievements into its description, which is what the profile stores. */
function prepare(x: ParsedResume): ParsedResume {
  return { ...x, work_experience: x.work_experience.map((w) => ({ ...w, description: withAchievements(w.description, w.achievements ?? []) || null, achievements: [] })) };
}

interface Props {
  parsingId: string;
  fileName: string;
  extracted: ParsedResume;
  current: ProfileSnapshot;
  onSaved: (summary: string) => void;
  onCancel: () => void;
}

export function AutofillReview({ parsingId, fileName, extracted, current, onSaved, onCancel }: Props) {
  const [data, setData] = useState<ParsedResume>(() => prepare(extracted));
  const pi = data.personal_information;

  // Default: fill empty profile fields; keep existing values when they differ (candidate decides).
  const [usePersonal, setUsePersonal] = useState<Record<PersonalKey, boolean>>(() =>
    Object.fromEntries(PERSONAL.map((f) => [f.key, Boolean(extracted.personal_information[f.from]) && !current[f.key]])) as Record<PersonalKey, boolean>,
  );
  const [useSummary, setUseSummary] = useState<Record<SummaryKey, boolean>>(() =>
    Object.fromEntries(SUMMARY.map((f) => [f.key, Boolean(extracted[f.key]) && !current[f.key]])) as Record<SummaryKey, boolean>,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof ParsedResume>(k: K, val: ParsedResume[K]) => setData((d) => ({ ...d, [k]: val }));
  const setPI = (k: keyof ParsedResume["personal_information"], val: string) =>
    setData((d) => ({ ...d, personal_information: { ...d.personal_information, [k]: val.trim() === "" ? null : val } }));

  const personalFields = PERSONAL.filter((f) => usePersonal[f.key] && pi[f.from]).map((f) => f.key);
  const summaryFields = SUMMARY.filter((f) => useSummary[f.key] && data[f.key]).map((f) => f.key);
  const skillCount = data.technical_skills.length + data.tools.length + data.soft_skills.length + data.languages.length;
  const sections: ApplySection[] = [
    ...(personalFields.length ? (["personal"] as const) : []),
    ...(summaryFields.length ? (["summary"] as const) : []),
    ...(skillCount ? (["skills"] as const) : []),
    ...(data.education.length ? (["education"] as const) : []),
    ...(data.work_experience.length ? (["experience"] as const) : []),
    ...(data.projects.length ? (["projects"] as const) : []),
    ...(data.certifications.length ? (["certifications"] as const) : []),
  ];

  // Same validation the server uses, so problems show before saving.
  const preview = buildApplyRows(data, sections, current.full_name);
  const personalProblem = preview.skipped.find((s) => s.section === "personal");

  const dupSkills = [...data.technical_skills, ...data.tools, ...data.soft_skills, ...data.languages].filter((s) => current.skills.some((k) => sameName(k, s)));
  const dupEdu = data.education.filter((e) => current.education.some((k) => sameEducation(k, e)));
  const dupExp = data.work_experience.filter((w) => current.experience.some((k) => sameExperience(k, w)));
  const dupProj = data.projects.filter((p) => current.projects.some((k) => sameName(k, p.name)));
  const dupCert = data.certifications.filter((c) => current.certifications.some((k) => sameName(k, c.name)));

  const extras: [string, string[]][] = (
    [
      ["Achievements", data.achievements],
      ["Awards", data.awards],
      ["Publications", data.publications],
      ["Courses", data.courses],
    ] as [string, string[]][]
  ).filter(([, l]) => l.length > 0);

  async function save() {
    setError(null);
    if (sections.length === 0) return setError("Nothing is selected. Tick at least one detail, or close without saving.");
    setSaving(true);
    const res = await apiJson<{ applied: Record<string, number>; skipped: { label: string }[] }>("POST", `/api/me/autofill/${parsingId}`, {
      data,
      personal_fields: personalFields,
      summary_fields: summaryFields,
      sections,
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    const a = res.data.applied;
    const parts = [
      a.personal ? "personal details" : null,
      a.summary ? "summary" : null,
      a.skills ? `${a.skills} skill${a.skills === 1 ? "" : "s"}` : null,
      a.experience ? `${a.experience} job${a.experience === 1 ? "" : "s"}` : null,
      a.education ? `${a.education} education entr${a.education === 1 ? "y" : "ies"}` : null,
      a.projects ? `${a.projects} project${a.projects === 1 ? "" : "s"}` : null,
      a.certifications ? `${a.certifications} certification${a.certifications === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    onSaved(parts.length ? `Added ${parts.join(", ")}.` : "Everything was already in your profile.");
  }

  return (
    <div className="flex flex-col gap-5">
      <Alert tone="info" title="Check the details we found">
        <span className="inline-flex items-center gap-1.5">
          <FileText className="size-3.5" aria-hidden /> {fileName}
        </span>
        <br />
        AI can make mistakes. Edit anything that&apos;s wrong, remove what you don&apos;t want, then save. Nothing changes in your profile until you click <strong>Save to my profile</strong>.
      </Alert>

      <Section title="Personal details" hint="Ticked fields will be saved. Fields that already have a value in your profile are left unticked so nothing is replaced unless you choose.">
        <div className="flex flex-col divide-y divide-line">
          {PERSONAL.map((f) => {
            const now = current[f.key];
            const found = pi[f.from] ?? "";
            const same = Boolean(found) && norm(found) === norm(now);
            return (
              <div key={f.key} className="grid gap-2 py-3 sm:grid-cols-[9rem_1fr_1fr] sm:items-center">
                <span className="text-sm font-semibold text-fg">{f.label}</span>
                <div className="text-sm">
                  <span className="block text-[0.6875rem] font-semibold tracking-wide text-fg-subtle uppercase">In your profile</span>
                  <span className={now ? "text-fg" : "text-fg-subtle italic"}>{now || "Empty"}</span>
                </div>
                <div>
                  <span className="mb-1 flex items-center gap-1 text-[0.6875rem] font-semibold tracking-wide text-ai-ink uppercase">
                    <Sparkles className="size-3" aria-hidden /> From your resume
                  </span>
                  {found || usePersonal[f.key] ? (
                    <div className="flex flex-col gap-1.5">
                      <Input controlSize="sm" value={found} onChange={(e) => setPI(f.from, e.target.value)} aria-label={`${f.label} from your resume`} />
                      {same ? (
                        <span className="text-xs text-fg-subtle">Same as your profile</span>
                      ) : (
                        <Checkbox
                          label={now ? `Replace my current ${f.label.toLowerCase()}` : "Add to my profile"}
                          checked={usePersonal[f.key]}
                          onChange={(e) => setUsePersonal((u) => ({ ...u, [f.key]: e.target.checked }))}
                        />
                      )}
                    </div>
                  ) : (
                    <span className="text-sm text-fg-subtle italic">Not in your resume</span>
                  )}
                </div>
              </div>
            );
          })}
          <div className="grid gap-2 py-3 sm:grid-cols-[9rem_1fr_1fr] sm:items-center">
            <span className="text-sm font-semibold text-fg">Email</span>
            <span className="text-sm text-fg">{current.email}</span>
            <span className="text-xs text-fg-subtle">{pi.email && norm(pi.email) !== norm(current.email) ? `Resume shows ${pi.email}. ` : ""}Your sign-in email isn&apos;t changed.</span>
          </div>
        </div>
        {personalProblem && (
          <p className="flex items-start gap-1.5 text-xs text-warning-ink">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {personalProblem.label}: {personalProblem.reason} — fix it above or untick it.
          </p>
        )}
      </Section>

      <Section title="Summary">
        <div className="flex flex-col gap-4">
          {SUMMARY.map((f) => {
            const now = current[f.key];
            const found = data[f.key] ?? "";
            return (
              <div key={f.key} className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-fg">{f.label}</span>
                {now && (
                  <p className="line-clamp-3 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-muted">
                    <span className="font-semibold">In your profile: </span>
                    {now}
                  </p>
                )}
                {found || useSummary[f.key] ? (
                  <>
                    <Textarea rows={f.rows} value={found} onChange={(e) => set(f.key, e.target.value.trim() === "" ? null : e.target.value)} aria-label={`${f.label} from your resume`} />
                    <Checkbox label={now ? `Replace my current ${f.label.toLowerCase()}` : "Add to my profile"} checked={useSummary[f.key]} onChange={(e) => setUseSummary((u) => ({ ...u, [f.key]: e.target.checked }))} />
                  </>
                ) : (
                  <span className="text-sm text-fg-subtle italic">Not in your resume</span>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={`Skills (${skillCount})`} hint={dupSkills.length ? `${dupSkills.length} already in your profile — they won't be added twice.` : "Remove any that don't apply. Press Enter to add one."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SkillList label="Technical skills (languages, frameworks)" value={data.technical_skills} onChange={(v) => set("technical_skills", v)} max={60} />
          <SkillList label="Tools and technologies" value={data.tools} onChange={(v) => set("tools", v)} max={40} />
          <SkillList label="Soft skills" value={data.soft_skills} onChange={(v) => set("soft_skills", v)} max={30} />
          <SkillList label="Languages you speak" value={data.languages} onChange={(v) => set("languages", v)} max={15} />
        </div>
      </Section>

      <ListBlock
        title="Work experience"
        count={data.work_experience.length}
        duplicates={dupExp.map((w) => [w.job_title, w.company_name].filter(Boolean).join(" · "))}
        onAdd={() => set("work_experience", [...data.work_experience, { job_title: null, company_name: null, employment_type: null, start_date: null, end_date: null, currently_working: false, description: null, achievements: [] }])}
        problems={preview.skipped.filter((s) => s.section === "experience")}
      >
        <ExperienceItems items={data.work_experience} onChange={(v) => set("work_experience", v)} />
      </ListBlock>

      <ListBlock
        title="Education"
        count={data.education.length}
        duplicates={dupEdu.map((e) => [e.degree, e.institution].filter(Boolean).join(" · "))}
        onAdd={() => set("education", [...data.education, { level: null, degree: null, institution: null, field_of_study: null, start_date: null, end_date: null, grade: null }])}
        problems={preview.skipped.filter((s) => s.section === "education")}
      >
        <EducationItems items={data.education} onChange={(v) => set("education", v)} />
      </ListBlock>

      <ListBlock
        title="Certifications"
        count={data.certifications.length}
        duplicates={dupCert.map((c) => c.name ?? "")}
        onAdd={() => set("certifications", [...data.certifications, { name: null, issuing_organization: null, issue_date: null, expiry_date: null, credential_id: null, credential_url: null }])}
        problems={preview.skipped.filter((s) => s.section === "certifications")}
      >
        <CertificationItems items={data.certifications} onChange={(v) => set("certifications", v)} />
      </ListBlock>

      <ListBlock
        title="Projects"
        count={data.projects.length}
        duplicates={dupProj.map((p) => p.name ?? "")}
        onAdd={() => set("projects", [...data.projects, { name: null, description: null, technologies: [], url: null }])}
        problems={preview.skipped.filter((s) => s.section === "projects")}
      >
        <ProjectItems items={data.projects} onChange={(v) => set("projects", v)} />
      </ListBlock>

      {(extras.length > 0 || data.total_experience_years !== null) && (
        <Section title="Also found in your resume" hint="Your profile has no separate sections for these. They stay in your resume, which recruiters can open.">
          <dl className="flex flex-col gap-3 text-sm">
            {data.total_experience_years !== null && (
              <div>
                <dt className="font-semibold text-fg">Total experience</dt>
                <dd className="text-fg-muted">About {data.total_experience_years} years</dd>
              </div>
            )}
            {extras.map(([label, items]) => (
              <div key={label}>
                <dt className="font-semibold text-fg">{label}</dt>
                <dd>
                  <ul className="list-disc pl-5 text-fg-muted">
                    {items.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {error && <Alert tone="danger">{error}</Alert>}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-col-reverse gap-2 border-t border-line bg-surface/95 px-1 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Close without saving
        </Button>
        <div className="flex items-center gap-3">
          {preview.skipped.length > 0 && (
            <span className="text-xs text-warning-ink">
              {preview.skipped.length} item{preview.skipped.length === 1 ? "" : "s"} need{preview.skipped.length === 1 ? "s" : ""} fixing or won&apos;t be saved
            </span>
          )}
          <Button onClick={save} loading={saving}>
            Save to my profile
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card as="section" className="p-4 sm:p-5">
      <h3 className="text-base font-bold text-fg">{title}</h3>
      {hint && <p className="mt-0.5 mb-3 text-xs text-fg-muted">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </Card>
  );
}

function SkillList({ label, value, onChange, max }: { label: string; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-fg-muted">
        {label}
      </label>
      <TagInput id={id} value={value} onChange={onChange} max={max} placeholder="Add a skill and press Enter" />
    </div>
  );
}

function ListBlock({
  title,
  count,
  duplicates,
  problems,
  onAdd,
  children,
}: {
  title: string;
  count: number;
  duplicates: string[];
  problems: { label: string; reason: string }[];
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <Section title={`${title} (${count})`} hint={count === 0 ? "Nothing found in your resume. You can add an entry yourself." : undefined}>
      {duplicates.length > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
          <Info className="size-3.5" aria-hidden /> Already in your profile (won&apos;t be added twice):
          {duplicates.map((d, i) => (
            <Badge key={i}>{d || "entry"}</Badge>
          ))}
        </p>
      )}
      {children}
      {problems.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-xs text-warning-ink">
          {problems.map((p, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {p.label}: {p.reason}
            </li>
          ))}
        </ul>
      )}
      <Button variant="ghost" size="sm" className="mt-3" onClick={onAdd}>
        <Plus className="size-4" aria-hidden /> Add {title.toLowerCase().replace(/s$/, "")}
      </Button>
    </Section>
  );
}
