"use client";

import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { TagInput } from "@/components/ui/tag-input";
import type { ParsedResume } from "@/lib/ai/schemas";
import { EDUCATION_LEVEL_LABEL } from "@/lib/candidates/format";
import { EDUCATION_LEVELS, EXPERIENCE_TYPES } from "@/lib/candidates/types";

/* Compact inline editors for each extracted record type. */

type Edu = ParsedResume["education"][number];
type Work = ParsedResume["work_experience"][number];
type Proj = ParsedResume["projects"][number];
type Cert = ParsedResume["certifications"][number];

const v = (s: string | null) => s ?? "";
const n = (s: string) => (s.trim() === "" ? null : s);

function ItemShell({ index, label, onRemove, children }: { index: number; label: string; onRemove: () => void; children: ReactNode }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-xs font-semibold text-fg-subtle">#{index + 1}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{label}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="rounded-md p-1.5 text-fg-subtle hover:bg-danger-soft hover:text-danger-ink">
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </li>
  );
}

function L({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-semibold text-fg-muted ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      {children}
    </label>
  );
}

export function EducationItems({ items, onChange }: { items: Edu[]; onChange: (next: Edu[]) => void }) {
  const set = (i: number, patch: Partial<Edu>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((e, i) => (
        <ItemShell key={i} index={i} label={[e.degree, e.institution].filter(Boolean).join(" · ") || "Education"} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <L label="Level">
            <Select controlSize="sm" value={e.level ?? ""} onChange={(ev) => set(i, { level: (ev.target.value || null) as Edu["level"] })}>
              <option value="">Not stated (saved as “Other”)</option>
              {EDUCATION_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {EDUCATION_LEVEL_LABEL[l]}
                </option>
              ))}
            </Select>
          </L>
          <L label="Degree">
            <Input controlSize="sm" value={v(e.degree)} onChange={(ev) => set(i, { degree: n(ev.target.value) })} />
          </L>
          <L label="Institution">
            <Input controlSize="sm" value={v(e.institution)} onChange={(ev) => set(i, { institution: n(ev.target.value) })} />
          </L>
          <L label="Field of study">
            <Input controlSize="sm" value={v(e.field_of_study)} onChange={(ev) => set(i, { field_of_study: n(ev.target.value) })} />
          </L>
          <L label="Start date">
            <Input controlSize="sm" type="date" value={v(e.start_date)} onChange={(ev) => set(i, { start_date: n(ev.target.value) })} />
          </L>
          <L label="End date">
            <Input controlSize="sm" type="date" value={v(e.end_date)} onChange={(ev) => set(i, { end_date: n(ev.target.value) })} />
          </L>
          <L label="Grade / GPA">
            <Input controlSize="sm" value={v(e.grade)} onChange={(ev) => set(i, { grade: n(ev.target.value) })} />
          </L>
        </ItemShell>
      ))}
    </ul>
  );
}

export function ExperienceItems({ items, onChange }: { items: Work[]; onChange: (next: Work[]) => void }) {
  const set = (i: number, patch: Partial<Work>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((w, i) => (
        <ItemShell key={i} index={i} label={[w.job_title, w.company_name].filter(Boolean).join(" · ") || "Role"} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <L label="Job title">
            <Input controlSize="sm" value={v(w.job_title)} onChange={(ev) => set(i, { job_title: n(ev.target.value) })} />
          </L>
          <L label="Company">
            <Input controlSize="sm" value={v(w.company_name)} onChange={(ev) => set(i, { company_name: n(ev.target.value) })} />
          </L>
          <L label="Employment type">
            <Select controlSize="sm" value={w.employment_type ?? ""} onChange={(ev) => set(i, { employment_type: (ev.target.value || null) as Work["employment_type"] })}>
              <option value="">Not stated (saved as Full-time)</option>
              {EXPERIENCE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </L>
          <div className="flex items-end pb-1.5">
            <Checkbox label="Current role" checked={Boolean(w.currently_working)} onChange={(ev) => set(i, { currently_working: ev.target.checked, end_date: ev.target.checked ? null : w.end_date })} className="text-xs" />
          </div>
          <L label="Start date">
            <Input controlSize="sm" type="date" value={v(w.start_date)} onChange={(ev) => set(i, { start_date: n(ev.target.value) })} />
          </L>
          <L label="End date">
            <Input controlSize="sm" type="date" value={v(w.end_date)} disabled={Boolean(w.currently_working)} onChange={(ev) => set(i, { end_date: n(ev.target.value) })} />
          </L>
          <L label="Description" wide>
            <Textarea rows={2} value={v(w.description)} onChange={(ev) => set(i, { description: n(ev.target.value) })} />
          </L>
        </ItemShell>
      ))}
    </ul>
  );
}

export function ProjectItems({ items, onChange }: { items: Proj[]; onChange: (next: Proj[]) => void }) {
  const set = (i: number, patch: Partial<Proj>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((p, i) => (
        <ItemShell key={i} index={i} label={p.name || "Project"} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <L label="Project name">
            <Input controlSize="sm" value={v(p.name)} onChange={(ev) => set(i, { name: n(ev.target.value) })} />
          </L>
          <L label="URL">
            <Input controlSize="sm" type="url" value={v(p.url)} onChange={(ev) => set(i, { url: n(ev.target.value) })} placeholder="https://" />
          </L>
          <L label="Description" wide>
            <Textarea rows={2} value={v(p.description)} onChange={(ev) => set(i, { description: n(ev.target.value) })} />
          </L>
          <div className="sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold text-fg-muted">Technologies</span>
            <TagInput id={`proj-tech-${i}`} value={p.technologies} max={20} onChange={(t) => set(i, { technologies: t })} />
          </div>
        </ItemShell>
      ))}
    </ul>
  );
}

export function CertificationItems({ items, onChange }: { items: Cert[]; onChange: (next: Cert[]) => void }) {
  const set = (i: number, patch: Partial<Cert>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((c, i) => (
        <ItemShell key={i} index={i} label={c.name || "Certification"} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <L label="Name">
            <Input controlSize="sm" value={v(c.name)} onChange={(ev) => set(i, { name: n(ev.target.value) })} />
          </L>
          <L label="Issuing organization">
            <Input controlSize="sm" value={v(c.issuing_organization)} onChange={(ev) => set(i, { issuing_organization: n(ev.target.value) })} />
          </L>
          <L label="Issue date">
            <Input controlSize="sm" type="date" value={v(c.issue_date)} onChange={(ev) => set(i, { issue_date: n(ev.target.value) })} />
          </L>
          <L label="Expiry date">
            <Input controlSize="sm" type="date" value={v(c.expiry_date ?? null)} onChange={(ev) => set(i, { expiry_date: n(ev.target.value) })} />
          </L>
          <L label="Credential ID">
            <Input controlSize="sm" value={v(c.credential_id ?? null)} onChange={(ev) => set(i, { credential_id: n(ev.target.value) })} />
          </L>
          <L label="Credential URL" wide>
            <Input controlSize="sm" type="url" value={v(c.credential_url)} onChange={(ev) => set(i, { credential_url: n(ev.target.value) })} placeholder="https://" />
          </L>
        </ItemShell>
      ))}
    </ul>
  );
}
