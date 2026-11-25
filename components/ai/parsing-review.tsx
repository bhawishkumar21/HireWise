"use client";

import { CheckCircle2, TriangleAlert, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TagInput } from "@/components/ui/tag-input";
import { useToast } from "@/components/ui/toast";
import { APPLY_SECTIONS, buildApplyRows, type ApplySection } from "@/lib/ai/apply-parsed";
import type { ParsedResume } from "@/lib/ai/schemas";
import { apiJson } from "@/lib/client-api";
import { CertificationItems, EducationItems, ExperienceItems, ProjectItems } from "./parsing-review-items";

export interface CurrentProfileSnapshot {
  full_name: string;
  phone: string | null;
  location: string;
  professional_headline: string;
  professional_summary: string;
  career_objective: string;
  skillCount: number;
  educationCount: number;
  experienceCount: number;
  projectCount: number;
  certificationCount: number;
}

const SECTION_LABEL: Record<ApplySection, string> = {
  personal: "Personal information",
  summary: "Professional summary",
  skills: "Skills",
  education: "Education",
  experience: "Work experience",
  projects: "Projects",
  certifications: "Certifications",
};

interface Props {
  parsingId: string;
  candidateId: string;
  extracted: ParsedResume;
  current: CurrentProfileSnapshot;
}

/**
 * HR reviews AI-extracted data, corrects it, chooses which sections to apply,
 * then approves or rejects. Nothing touches the profile before approval, and
 * personal details are off by default when the profile already has them.
 */
export function ParsingReview({ parsingId, candidateId, extracted, current }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<ParsedResume>(extracted);
  const [confirm, setConfirm] = useState<"approve" | "reject" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPersonal = Boolean(current.phone || current.location || current.professional_headline);
  const hasSummary = Boolean(current.professional_summary || current.career_objective);
  const [include, setInclude] = useState<Record<ApplySection, boolean>>({
    personal: !hasPersonal,
    summary: !hasSummary,
    skills: true,
    education: true,
    experience: true,
    projects: true,
    certifications: true,
  });

  const sections = useMemo(() => APPLY_SECTIONS.filter((s) => include[s]), [include]);
  const preview = useMemo(() => buildApplyRows(data, sections, current.full_name), [data, sections, current.full_name]);
  const counts = {
    skills: preview.rows.skills?.length ?? 0,
    education: preview.rows.education?.length ?? 0,
    experience: preview.rows.experience?.length ?? 0,
    projects: preview.rows.projects?.length ?? 0,
    certifications: preview.rows.certifications?.length ?? 0,
  };

  const set = <K extends keyof ParsedResume>(k: K, val: ParsedResume[K]) => setData((d) => ({ ...d, [k]: val }));
  const setPI = (k: keyof ParsedResume["personal_information"], val: string) =>
    setData((d) => ({ ...d, personal_information: { ...d.personal_information, [k]: val.trim() === "" ? null : val } }));

  async function submit(decision: "approve" | "reject") {
    setBusy(true);
    setError(null);
    const res = await apiJson<{ applied?: Record<string, number>; skipped?: unknown[] }>(
      "POST",
      `/api/ai/parsing/${parsingId}/review`,
      decision === "reject" ? { decision } : { decision, data, sections },
    );
    setBusy(false);
    setConfirm(null);
    if (!res.ok) {
      setError(res.error);
      toast.error(decision === "approve" ? "Not applied" : "Not rejected", res.error);
      return;
    }
    if (decision === "approve") {
      const applied = res.data.applied ?? {};
      const added = Object.entries(applied)
        .filter(([k]) => k !== "personal" && k !== "summary")
        .reduce((s, [, n]) => s + n, 0);
      toast.success("Extraction approved", `${added} new record${added === 1 ? "" : "s"} added to the profile.`);
    } else toast.info("Extraction rejected", "The profile was not changed.");
    router.push(`/hr/candidates/${candidateId}#resume`);
    router.refresh();
  }

  const toggle = (s: ApplySection) => (
    <Switch checked={include[s]} onChange={(v) => setInclude((x) => ({ ...x, [s]: v }))} label={include[s] ? "Apply" : "Don't apply"} className="-my-1.5" />
  );

  return (
    <div className="flex flex-col gap-6">
      <Section title={SECTION_LABEL.personal} description={hasPersonal ? "The profile already has personal details — applying replaces the fields extracted below." : "The profile has no personal details yet."} action={toggle("personal")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Compare label="Full name" current={current.full_name}>
            <Input value={data.personal_information.full_name ?? ""} onChange={(e) => setPI("full_name", e.target.value)} />
          </Compare>
          <Compare label="Phone" current={current.phone}>
            <Input value={data.personal_information.phone ?? ""} onChange={(e) => setPI("phone", e.target.value)} />
          </Compare>
          <Compare label="Location" current={current.location}>
            <Input value={data.personal_information.location ?? ""} onChange={(e) => setPI("location", e.target.value)} />
          </Compare>
          <Compare label="Professional headline" current={current.professional_headline}>
            <Input value={data.personal_information.headline ?? ""} onChange={(e) => setPI("headline", e.target.value)} />
          </Compare>
          <p className="text-xs text-fg-subtle sm:col-span-2">
            Email found: <span className="font-medium text-fg">{data.personal_information.email ?? "none"}</span> — shown for reference only; the profile email is never changed by AI.
          </p>
        </div>
      </Section>

      <Section title={SECTION_LABEL.summary} description={hasSummary ? "The profile already has a summary — applying replaces it." : "Empty fields are left unchanged."} action={toggle("summary")}>
        <div className="grid gap-4">
          <Field id="r-summary" label="About">
            <Textarea id="r-summary" rows={4} value={data.professional_summary ?? ""} onChange={(e) => set("professional_summary", e.target.value || null)} />
          </Field>
          <Field id="r-objective" label="Career objective">
            <Textarea id="r-objective" rows={2} value={data.career_objective ?? ""} onChange={(e) => set("career_objective", e.target.value || null)} />
          </Field>
        </div>
      </Section>

      <Section title={SECTION_LABEL.skills} description={`Skills already on the profile are skipped automatically (${current.skillCount} existing).`} action={toggle("skills")}>
        <div className="grid gap-4">
          <Field id="r-tech" label={`Technical skills (${data.technical_skills.length})`}>
            <TagInput id="r-tech" tone="brand" max={60} value={data.technical_skills} onChange={(v) => set("technical_skills", v)} />
          </Field>
          <Field id="r-soft" label={`Soft skills (${data.soft_skills.length})`}>
            <TagInput id="r-soft" max={30} value={data.soft_skills} onChange={(v) => set("soft_skills", v)} />
          </Field>
        </div>
      </Section>

      <ListSection title={SECTION_LABEL.experience} toggle={toggle("experience")} count={data.work_experience.length} ready={counts.experience} existing={current.experienceCount}>
        <ExperienceItems items={data.work_experience} onChange={(v) => set("work_experience", v)} />
      </ListSection>
      <ListSection title={SECTION_LABEL.education} toggle={toggle("education")} count={data.education.length} ready={counts.education} existing={current.educationCount}>
        <EducationItems items={data.education} onChange={(v) => set("education", v)} />
      </ListSection>
      <ListSection title={SECTION_LABEL.projects} toggle={toggle("projects")} count={data.projects.length} ready={counts.projects} existing={current.projectCount}>
        <ProjectItems items={data.projects} onChange={(v) => set("projects", v)} />
      </ListSection>
      <ListSection title={SECTION_LABEL.certifications} toggle={toggle("certifications")} count={data.certifications.length} ready={counts.certifications} existing={current.certificationCount}>
        <CertificationItems items={data.certifications} onChange={(v) => set("certifications", v)} />
      </ListSection>

      <Card as="section" aria-label="Other extracted information">
        <CardHeader title="Other extracted information" description="Not stored on the profile. Used as evidence when screening against jobs." />
        <div className="grid gap-4 px-5 pt-4 pb-5 text-sm sm:grid-cols-2 sm:px-6">
          <div>
            <p className="text-xs font-semibold text-fg-subtle">Total experience</p>
            <p className="text-fg">{data.total_experience_years === null ? "Not stated" : `${data.total_experience_years} years`}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-fg-subtle">Achievements</p>
            {data.achievements.length ? (
              <ul className="list-disc pl-5 text-fg-muted">
                {data.achievements.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-subtle">None found</p>
            )}
          </div>
        </div>
      </Card>

      {preview.skipped.length > 0 && (
        <Alert tone="warning" title={`${preview.skipped.length} item${preview.skipped.length === 1 ? "" : "s"} will be skipped unless corrected`}>
          <ul className="mt-1 list-disc pl-5">
            {preview.skipped.map((s, i) => (
              <li key={i}>
                <span className="font-medium text-fg">{SECTION_LABEL[s.section]}:</span> {s.label} — {s.reason}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-canvas/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-fg-subtle">{sections.length ? `Applying: ${sections.map((s) => SECTION_LABEL[s]).join(", ")}` : "No sections selected"}</span>
          <Button variant="danger-soft" onClick={() => setConfirm("reject")} disabled={busy}>
            <XCircle className="size-4" aria-hidden /> Reject extraction
          </Button>
          <Button onClick={() => setConfirm("approve")} disabled={busy || sections.length === 0}>
            <CheckCircle2 className="size-4" aria-hidden /> Approve &amp; apply
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === "approve"}
        title="Apply the approved information?"
        description={
          <>
            <p>The following will be written to the candidate&rsquo;s profile:</p>
            <ul className="mt-2 list-disc pl-5">
              {include.personal && <li>Personal details (non-empty fields)</li>}
              {include.summary && <li>Professional summary (non-empty fields)</li>}
              {include.skills && <li>{counts.skills} skills (existing ones skipped)</li>}
              {include.experience && <li>{counts.experience} roles</li>}
              {include.education && <li>{counts.education} education records</li>}
              {include.projects && <li>{counts.projects} projects</li>}
              {include.certifications && <li>{counts.certifications} certifications</li>}
            </ul>
            <p className="mt-2">Records that duplicate existing ones are skipped.</p>
          </>
        }
        confirmLabel="Approve & apply"
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => submit("approve")}
      />
      <ConfirmDialog
        open={confirm === "reject"}
        title="Reject this extraction?"
        description="Nothing will be added to the profile, and this extraction won't be used for screening. You can re-parse the resume later."
        confirmLabel="Reject"
        tone="danger"
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => submit("reject")}
      />
    </div>
  );
}

function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" aria-label={title}>
      <CardHeader title={title} description={description} action={action} />
      <div className="px-5 pt-4 pb-5 sm:px-6">{children}</div>
    </Card>
  );
}

function ListSection({ title, toggle, count, ready, existing, children }: { title: string; toggle: ReactNode; count: number; ready: number; existing: number; children: ReactNode }) {
  return (
    <Section title={`${title} (${count})`} description={`${ready} ready to add · ${existing} already on the profile (duplicates are skipped).`} action={toggle}>
      {count === 0 ? <p className="text-sm text-fg-subtle">Nothing extracted.</p> : children}
    </Section>
  );
}

function Compare({ label, current, children }: { label: string; current: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.8125rem] font-semibold text-fg">{label}</span>
      {children}
      <span className="flex items-center gap-1 text-xs text-fg-subtle">
        {current ? (
          <>
            Current: <span className="truncate font-medium text-fg-muted">{current}</span>
          </>
        ) : (
          <>
            <TriangleAlert className="size-3" aria-hidden /> Currently empty
          </>
        )}
      </span>
    </div>
  );
}
