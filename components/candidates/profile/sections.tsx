"use client";

import { Award, Briefcase, ExternalLink, FolderGit2, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { TagInput } from "@/components/ui/tag-input";
import { dateRange, EDUCATION_LEVEL_LABEL, monthYear } from "@/lib/candidates/format";
import {
  EDUCATION_LEVELS,
  EXPERIENCE_TYPES,
  type CertificationItem,
  type EducationItem,
  type EducationLevel,
  type ExperienceItem,
  type ExperienceType,
  type ProjectItem,
} from "@/lib/candidates/types";
import { certificationSchema, educationSchema, experienceSchema, projectSchema } from "@/lib/candidates/validation";
import { ListSectionCard, type FieldsProps, type ListSectionConfig } from "./list-section";

interface SectionProps<Item> {
  items: Item[];
  apiBase: string;
}

const err = (errors: FieldsProps<unknown>["errors"], k: string) => errors[k] ?? null;

/* ---------------------------------------------------------------- Education */

interface EducationForm {
  level: EducationLevel;
  degree: string;
  institution: string;
  field_of_study: string;
  start_date: string;
  end_date: string;
  grade: string;
}

const educationConfig: ListSectionConfig<EducationItem, EducationForm> = {
  section: "education",
  title: "Education",
  description: "Degrees, diplomas and other qualifications.",
  noun: "education",
  icon: GraduationCap,
  emptyText: "Add schools, universities and qualifications.",
  idOf: (i) => i.education_id,
  labelOf: (i) => `${i.degree} · ${i.institution}`,
  emptyForm: { level: "bachelor", degree: "", institution: "", field_of_study: "", start_date: "", end_date: "", grade: "" },
  toForm: (i) => ({
    level: i.level,
    degree: i.degree,
    institution: i.institution,
    field_of_study: i.field_of_study,
    start_date: i.start_date ?? "",
    end_date: i.end_date ?? "",
    grade: i.grade,
  }),
  schema: educationSchema,
  Fields: ({ values, set, errors }) => (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="f-level" label="Level" error={err(errors, "level")}>
        <Select id="f-level" value={values.level} onChange={(e) => set("level", e.target.value as EducationLevel)}>
          {EDUCATION_LEVELS.map((l) => (
            <option key={l} value={l}>
              {EDUCATION_LEVEL_LABEL[l]}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="f-degree" label="Degree" error={err(errors, "degree")}>
        <Input id="f-degree" value={values.degree} onChange={(e) => set("degree", e.target.value)} placeholder="e.g. BS Computer Science" maxLength={150} aria-invalid={!!errors.degree || undefined} />
      </Field>
      <Field id="f-institution" label="Institution" error={err(errors, "institution")} className="sm:col-span-2">
        <Input id="f-institution" value={values.institution} onChange={(e) => set("institution", e.target.value)} maxLength={150} aria-invalid={!!errors.institution || undefined} />
      </Field>
      <Field id="f-field" label="Field of study" aside="Optional" error={err(errors, "field_of_study")}>
        <Input id="f-field" value={values.field_of_study} onChange={(e) => set("field_of_study", e.target.value)} maxLength={150} />
      </Field>
      <Field id="f-grade" label="Grade / GPA" aside="Optional" error={err(errors, "grade")}>
        <Input id="f-grade" value={values.grade} onChange={(e) => set("grade", e.target.value)} placeholder="e.g. 3.6 / 4.0" maxLength={30} />
      </Field>
      <Field id="f-start" label="Start date" aside="Optional" error={err(errors, "start_date")}>
        <Input id="f-start" type="date" value={values.start_date} onChange={(e) => set("start_date", e.target.value)} aria-invalid={!!errors.start_date || undefined} />
      </Field>
      <Field id="f-end" label="End date" aside="Optional" error={err(errors, "end_date")}>
        <Input id="f-end" type="date" value={values.end_date} onChange={(e) => set("end_date", e.target.value)} aria-invalid={!!errors.end_date || undefined} />
      </Field>
    </div>
  ),
  Item: ({ item }) => (
    <>
      <p className="font-semibold text-fg">{item.degree}</p>
      <p className="text-sm text-fg-muted">
        {item.institution}
        {item.field_of_study && ` · ${item.field_of_study}`}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-subtle">
        <Badge>{EDUCATION_LEVEL_LABEL[item.level]}</Badge>
        {dateRange(item.start_date, item.end_date)}
        {item.grade && <span>· Grade {item.grade}</span>}
      </p>
    </>
  ),
};

export function EducationSection({ items, apiBase }: SectionProps<EducationItem>) {
  return <ListSectionCard config={educationConfig} items={items} apiBase={apiBase} />;
}

/* ---------------------------------------------------------------- Experience */

interface ExperienceForm {
  company_name: string;
  job_title: string;
  employment_type: ExperienceType;
  start_date: string;
  end_date: string;
  currently_working: boolean;
  description: string;
}

const experienceConfig: ListSectionConfig<ExperienceItem, ExperienceForm> = {
  section: "experience",
  title: "Work experience",
  description: "Roles, most recent first.",
  noun: "role",
  icon: Briefcase,
  emptyText: "Add jobs, internships and freelance work.",
  idOf: (i) => i.experience_id,
  labelOf: (i) => `${i.job_title} · ${i.company_name}`,
  emptyForm: { company_name: "", job_title: "", employment_type: "Full-time", start_date: "", end_date: "", currently_working: false, description: "" },
  toForm: (i) => ({
    company_name: i.company_name,
    job_title: i.job_title,
    employment_type: i.employment_type,
    start_date: i.start_date,
    end_date: i.end_date ?? "",
    currently_working: i.currently_working,
    description: i.description,
  }),
  schema: experienceSchema,
  Fields: ({ values, set, errors }) => (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="f-title" label="Job title" error={err(errors, "job_title")}>
        <Input id="f-title" value={values.job_title} onChange={(e) => set("job_title", e.target.value)} maxLength={150} aria-invalid={!!errors.job_title || undefined} />
      </Field>
      <Field id="f-company" label="Company" error={err(errors, "company_name")}>
        <Input id="f-company" value={values.company_name} onChange={(e) => set("company_name", e.target.value)} maxLength={150} aria-invalid={!!errors.company_name || undefined} />
      </Field>
      <Field id="f-type" label="Employment type" error={err(errors, "employment_type")}>
        <Select id="f-type" value={values.employment_type} onChange={(e) => set("employment_type", e.target.value as ExperienceType)}>
          {EXPERIENCE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </Field>
      <div className="flex items-end pb-2">
        <Checkbox
          label="I currently work here"
          checked={values.currently_working}
          onChange={(e) => {
            set("currently_working", e.target.checked);
            if (e.target.checked) set("end_date", "");
          }}
        />
      </div>
      <Field id="f-start" label="Start date" error={err(errors, "start_date")}>
        <Input id="f-start" type="date" value={values.start_date} onChange={(e) => set("start_date", e.target.value)} aria-invalid={!!errors.start_date || undefined} />
      </Field>
      <Field id="f-end" label="End date" error={err(errors, "end_date")} hint={values.currently_working ? "Not needed for a current role" : undefined}>
        <Input id="f-end" type="date" value={values.end_date} disabled={values.currently_working} onChange={(e) => set("end_date", e.target.value)} aria-invalid={!!errors.end_date || undefined} />
      </Field>
      <Field id="f-desc" label="Description" aside="Optional" error={err(errors, "description")} className="sm:col-span-2">
        <Textarea id="f-desc" rows={4} maxLength={5000} value={values.description} onChange={(e) => set("description", e.target.value)} placeholder="What you did and what you achieved" />
      </Field>
    </div>
  ),
  Item: ({ item }) => (
    <>
      <p className="font-semibold text-fg">{item.job_title}</p>
      <p className="text-sm text-fg-muted">
        {item.company_name} · {item.employment_type}
      </p>
      <p className="mt-0.5 text-xs text-fg-subtle">{dateRange(item.start_date, item.end_date, item.currently_working)}</p>
      {item.description && <p className="mt-2 text-sm whitespace-pre-line text-fg-muted">{item.description}</p>}
    </>
  ),
};

export function ExperienceSection({ items, apiBase }: SectionProps<ExperienceItem>) {
  return <ListSectionCard config={experienceConfig} items={items} apiBase={apiBase} />;
}

/* ---------------------------------------------------------------- Projects */

interface ProjectForm {
  project_name: string;
  description: string;
  technologies: string[];
  project_url: string;
}

const projectConfig: ListSectionConfig<ProjectItem, ProjectForm> = {
  section: "projects",
  title: "Projects",
  description: "Things built, shipped or contributed to.",
  noun: "project",
  icon: FolderGit2,
  emptyText: "Showcase portfolio pieces, open-source work or side projects.",
  idOf: (i) => i.project_id,
  labelOf: (i) => i.project_name,
  emptyForm: { project_name: "", description: "", technologies: [], project_url: "" },
  toForm: (i) => ({ project_name: i.project_name, description: i.description, technologies: i.technologies, project_url: i.project_url ?? "" }),
  schema: projectSchema,
  Fields: ({ values, set, errors }) => (
    <div className="grid gap-5">
      <Field id="f-pname" label="Project name" error={err(errors, "project_name")}>
        <Input id="f-pname" value={values.project_name} onChange={(e) => set("project_name", e.target.value)} maxLength={150} aria-invalid={!!errors.project_name || undefined} />
      </Field>
      <Field id="f-pdesc" label="Description" aside="Optional" error={err(errors, "description")}>
        <Textarea id="f-pdesc" rows={4} maxLength={3000} value={values.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <Field id="f-ptech" label="Technologies used" aside={`${values.technologies.length}/20`} error={err(errors, "technologies")}>
        <TagInput id="f-ptech" value={values.technologies} onChange={(v) => set("technologies", v)} max={20} placeholder="e.g. React, PostgreSQL — press Enter after each" />
      </Field>
      <Field id="f-purl" label="Project URL" aside="Optional" error={err(errors, "project_url")}>
        <Input id="f-purl" type="url" value={values.project_url} onChange={(e) => set("project_url", e.target.value)} placeholder="https://" aria-invalid={!!errors.project_url || undefined} />
      </Field>
    </div>
  ),
  Item: ({ item }) => (
    <>
      <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">
        {item.project_name}
        {item.project_url && (
          <a href={item.project_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline">
            Visit <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </p>
      {item.description && <p className="mt-1 text-sm whitespace-pre-line text-fg-muted">{item.description}</p>}
      {item.technologies.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1">
          {item.technologies.map((t) => (
            <li key={t} className="rounded-md border border-line bg-subtle px-1.5 py-0.5 text-xs text-fg-muted">
              {t}
            </li>
          ))}
        </ul>
      )}
    </>
  ),
};

export function ProjectsSection({ items, apiBase }: SectionProps<ProjectItem>) {
  return <ListSectionCard config={projectConfig} items={items} apiBase={apiBase} />;
}

/* ---------------------------------------------------------------- Certifications */

interface CertificationForm {
  certification_name: string;
  issuing_organization: string;
  issue_date: string;
  expiry_date: string;
  credential_id: string;
  credential_url: string;
}

const certificationConfig: ListSectionConfig<CertificationItem, CertificationForm> = {
  section: "certifications",
  title: "Certifications",
  description: "Licences and certificates.",
  noun: "certification",
  icon: Award,
  emptyText: "Add professional certifications and licences.",
  idOf: (i) => i.certification_id,
  labelOf: (i) => i.certification_name,
  emptyForm: { certification_name: "", issuing_organization: "", issue_date: "", expiry_date: "", credential_id: "", credential_url: "" },
  toForm: (i) => ({
    certification_name: i.certification_name,
    issuing_organization: i.issuing_organization,
    issue_date: i.issue_date ?? "",
    expiry_date: i.expiry_date ?? "",
    credential_id: i.credential_id ?? "",
    credential_url: i.credential_url ?? "",
  }),
  schema: certificationSchema,
  Fields: ({ values, set, errors }) => (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="f-cname" label="Certification name" error={err(errors, "certification_name")} className="sm:col-span-2">
        <Input id="f-cname" value={values.certification_name} onChange={(e) => set("certification_name", e.target.value)} maxLength={150} aria-invalid={!!errors.certification_name || undefined} />
      </Field>
      <Field id="f-corg" label="Issuing organization" error={err(errors, "issuing_organization")}>
        <Input id="f-corg" value={values.issuing_organization} onChange={(e) => set("issuing_organization", e.target.value)} maxLength={150} aria-invalid={!!errors.issuing_organization || undefined} />
      </Field>
      <Field id="f-cdate" label="Issue date" aside="Optional" error={err(errors, "issue_date")}>
        <Input id="f-cdate" type="date" value={values.issue_date} onChange={(e) => set("issue_date", e.target.value)} aria-invalid={!!errors.issue_date || undefined} />
      </Field>
      <Field id="f-cexp" label="Expiry date" aside="Optional" error={err(errors, "expiry_date")}>
        <Input id="f-cexp" type="date" value={values.expiry_date} onChange={(e) => set("expiry_date", e.target.value)} aria-invalid={!!errors.expiry_date || undefined} />
      </Field>
      <Field id="f-cid" label="Credential ID" aside="Optional" error={err(errors, "credential_id")}>
        <Input id="f-cid" value={values.credential_id} onChange={(e) => set("credential_id", e.target.value)} maxLength={120} aria-invalid={!!errors.credential_id || undefined} />
      </Field>
      <Field id="f-curl" label="Credential URL" aside="Optional" error={err(errors, "credential_url")} className="sm:col-span-2">
        <Input id="f-curl" type="url" value={values.credential_url} onChange={(e) => set("credential_url", e.target.value)} placeholder="https://" aria-invalid={!!errors.credential_url || undefined} />
      </Field>
    </div>
  ),
  Item: ({ item }) => (
    <>
      <p className="font-semibold text-fg">{item.certification_name}</p>
      <p className="text-sm text-fg-muted">{item.issuing_organization}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-fg-subtle">
        {item.issue_date && <span>Issued {monthYear(item.issue_date)}</span>}
        {item.expiry_date && <span>Expires {monthYear(item.expiry_date)}</span>}
        {item.credential_id && <span>ID {item.credential_id}</span>}
        {item.credential_url && (
          <a href={item.credential_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline">
            View credential <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </p>
    </>
  ),
};

export function CertificationsSection({ items, apiBase }: SectionProps<CertificationItem>) {
  return <ListSectionCard config={certificationConfig} items={items} apiBase={apiBase} />;
}
