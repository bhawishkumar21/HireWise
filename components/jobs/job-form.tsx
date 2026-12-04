"use client";

import { Building2, Globe, House, Lock, MapPinned, Send, FilePen } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { DonutChart } from "@/components/ui/donut-chart";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
import { TagInput } from "@/components/ui/tag-input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { JOB_STATUS_META } from "@/lib/labels";
import {
  EMPLOYMENT_TYPES,
  type ApiError,
  type Department,
  type EmploymentType,
  type Job,
  type JobVisibility,
  type WorkplaceType,
} from "@/lib/types";
import { createJobSchema, fieldErrorsOf, MAX_SKILLS_PER_LIST, updateJobSchema, WEIGHT_FIELDS } from "@/lib/validation";

interface FormValues {
  title: string;
  department_id: string;
  employment_type: EmploymentType | "";
  workplace_type: WorkplaceType;
  location: string;
  summary: string;
  description: string;
  responsibilities: string;
  required_qualifications: string;
  preferred_qualifications: string;
  required_skills: string[];
  optional_skills: string[];
  minimum_experience: string;
  maximum_experience: string;
  education_requirements: string;
  application_deadline: string;
  vacancies: string;
  visibility: JobVisibility;
  status: "draft" | "published";
  screening_criteria: string;
  min_passing_score: string;
  technical_skills_weight: string;
  experience_weight: string;
  education_weight: string;
  projects_weight: string;
}

type Errors = Partial<Record<keyof FormValues | "weights", string>>;

const DEFAULT_WEIGHTS = { technical_skills_weight: "40", experience_weight: "30", education_weight: "15", projects_weight: "15" };

const WEIGHT_META: Record<(typeof WEIGHT_FIELDS)[number], { label: string; color: string }> = {
  technical_skills_weight: { label: "Technical skills", color: "var(--series-1)" },
  experience_weight: { label: "Experience", color: "var(--series-3)" },
  education_weight: { label: "Education", color: "var(--series-7)" },
  projects_weight: { label: "Projects / relevance", color: "var(--series-4)" },
};

/** Order used to focus the first invalid field after submit. */
const FIELD_ORDER: (keyof Errors)[] = [
  "title", "department_id", "employment_type", "workplace_type", "location",
  "summary", "description", "responsibilities", "required_qualifications", "preferred_qualifications",
  "required_skills", "optional_skills", "minimum_experience", "maximum_experience", "education_requirements",
  "application_deadline", "vacancies", "visibility", "status",
  "screening_criteria", "min_passing_score", "weights",
  ...WEIGHT_FIELDS,
];

function initialValues(job?: Job, defaultPassScore = 70): FormValues {
  if (!job) {
    return {
      title: "", department_id: "", employment_type: "", workplace_type: "on_site", location: "",
      summary: "", description: "", responsibilities: "", required_qualifications: "", preferred_qualifications: "",
      required_skills: [], optional_skills: [], minimum_experience: "0", maximum_experience: "",
      education_requirements: "", application_deadline: "", vacancies: "1", visibility: "public", status: "draft",
      screening_criteria: "", min_passing_score: String(defaultPassScore), ...DEFAULT_WEIGHTS,
    };
  }
  return {
    title: job.title,
    department_id: String(job.department_id),
    employment_type: job.employment_type,
    workplace_type: job.workplace_type,
    location: job.location,
    summary: job.summary,
    description: job.description,
    responsibilities: job.responsibilities,
    required_qualifications: job.required_qualifications,
    preferred_qualifications: job.preferred_qualifications,
    required_skills: job.required_skills,
    optional_skills: job.optional_skills,
    minimum_experience: String(job.minimum_experience),
    maximum_experience: job.maximum_experience === null ? "" : String(job.maximum_experience),
    education_requirements: job.education_requirements,
    application_deadline: job.application_deadline ?? "",
    vacancies: String(job.vacancies),
    visibility: job.visibility,
    status: job.status === "published" ? "published" : "draft",
    screening_criteria: job.screening_criteria,
    min_passing_score: String(job.min_passing_score),
    technical_skills_weight: String(job.technical_skills_weight),
    experience_weight: String(job.experience_weight),
    education_weight: String(job.education_weight),
    projects_weight: String(job.projects_weight),
  };
}

interface JobFormProps {
  mode: "create" | "edit";
  departments: Department[];
  job?: Job;
  /** Pass threshold for a new job (System Settings). */
  defaultPassScore?: number;
}

export function JobForm({ mode, departments, job, defaultPassScore }: JobFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<FormValues>(() => initialValues(job, defaultPassScore));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const weightTotal = WEIGHT_FIELDS.reduce((sum, f) => sum + (Number(values[f]) || 0), 0);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => {
      if (!e[key] && !(WEIGHT_FIELDS as readonly string[]).includes(key)) return e;
      const next = { ...e, [key]: undefined };
      if ((WEIGHT_FIELDS as readonly string[]).includes(key)) next.weights = undefined;
      return next;
    });
  }

  function applyErrors(fieldErrors: Record<string, string[] | undefined>) {
    const next: Errors = {};
    for (const [k, msgs] of Object.entries(fieldErrors)) if (msgs?.[0]) next[k as keyof Errors] = msgs[0];
    setErrors(next);
    const first = FIELD_ORDER.find((k) => next[k]);
    if (first) {
      const el = document.getElementById(first === "weights" ? "technical_skills_weight" : `field-${first}`) ?? document.getElementById(first);
      el?.focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const payload: Partial<FormValues> = { ...values };
    if (mode === "edit") delete payload.status; // status changes go through the job actions
    const parsed = (mode === "create" ? createJobSchema : updateJobSchema).safeParse(payload);
    if (!parsed.success) {
      applyErrors(fieldErrorsOf(parsed.error));
      setFormError("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(mode === "create" ? "/api/jobs" : `/api/jobs/${job!.job_id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await res.json().catch(() => ({ error: "Unexpected response from the server." }))) as
        | ApiError
        | { job_id: string };

      if (!res.ok || !("job_id" in body)) {
        const err = body as ApiError;
        setFormError(err.error ?? "Could not save the job.");
        if (err.fieldErrors) applyErrors(err.fieldErrors);
        toast.error(mode === "create" ? "Job not created" : "Changes not saved", err.error);
        return;
      }

      if (mode === "create") {
        toast.success(
          values.status === "published" ? "Job published" : "Draft saved",
          values.status === "published" ? "It's now open for applications." : "Publish it when you're ready.",
        );
      } else {
        toast.success("Changes saved");
      }
      router.push(`/hr/jobs/${body.job_id}`);
      router.refresh();
    } catch {
      setFormError("Network error — check your connection and try again.");
      toast.error("Network error", "Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const err = (k: keyof Errors) => errors[k] ?? null;
  const aria = (k: keyof FormValues) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": `field-${k}-msg`,
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      // Keep focused fields clear of the sticky action bar (WCAG 2.4.11).
      className="flex flex-col gap-6 [&_:is(input,select,textarea,button)]:scroll-mb-28"
    >
      {/* ------------------------------------------------ Basic information */}
      <Section title="Basic information" description="What the role is and where it's based.">
        <Field id="field-title" label="Job title" error={err("title")} className="sm:col-span-2">
          <Input id="field-title" value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Senior Backend Engineer" maxLength={150} {...aria("title")} />
        </Field>
        <Field id="field-department_id" label="Department" error={err("department_id")}>
          <Select id="field-department_id" value={values.department_id} onChange={(e) => set("department_id", e.target.value)} {...aria("department_id")}>
            <option value="" disabled>
              Select a department…
            </option>
            {departments.map((d) => (
              <option key={d.department_id} value={d.department_id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="field-employment_type" label="Employment type" error={err("employment_type")}>
          <Select
            id="field-employment_type"
            value={values.employment_type}
            onChange={(e) => set("employment_type", e.target.value as EmploymentType)}
            {...aria("employment_type")}
          >
            <option value="" disabled>
              Select a type…
            </option>
            {EMPLOYMENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <RadioCards
            name="workplace_type"
            legend="Workplace type"
            value={values.workplace_type}
            onChange={(v) => set("workplace_type", v)}
            error={err("workplace_type")}
            options={[
              { value: "on_site", label: "On-site", description: "Works from the office", icon: <Building2 className="size-4 text-fg-subtle" aria-hidden /> },
              { value: "remote", label: "Remote", description: "Works from anywhere", icon: <House className="size-4 text-fg-subtle" aria-hidden /> },
              { value: "hybrid", label: "Hybrid", description: "Mix of office and remote", icon: <MapPinned className="size-4 text-fg-subtle" aria-hidden /> },
            ]}
          />
        </div>
        <Field id="field-location" label="Job location" error={err("location")} hint="City and country, or a region for remote roles." className="sm:col-span-2">
          <Input id="field-location" value={values.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Lahore, Pakistan" maxLength={120} {...aria("location")} />
        </Field>
      </Section>

      {/* ------------------------------------------------ Description */}
      <Section title="Job description" description="Tip: put each responsibility or qualification on its own line — it's shown as a list.">
        <Field id="field-summary" label="Job summary" aside={`${values.summary.length}/500`} error={err("summary")} hint="One or two sentences shown in job listings." className="sm:col-span-2">
          <Textarea id="field-summary" rows={2} maxLength={500} value={values.summary} onChange={(e) => set("summary", e.target.value)} className="resize-none" {...aria("summary")} />
        </Field>
        <Field id="field-description" label="Job description" error={err("description")} className="sm:col-span-2">
          <Textarea
            id="field-description"
            rows={6}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="About the team, the role and what success looks like…"
            {...aria("description")}
          />
        </Field>
        <Field id="field-responsibilities" label="Responsibilities" aside="Optional" error={err("responsibilities")} className="sm:col-span-2">
          <Textarea id="field-responsibilities" rows={4} value={values.responsibilities} onChange={(e) => set("responsibilities", e.target.value)} placeholder={"Design and build REST APIs\nReview pull requests"} {...aria("responsibilities")} />
        </Field>
        <Field id="field-required_qualifications" label="Required qualifications" aside="Optional" error={err("required_qualifications")}>
          <Textarea id="field-required_qualifications" rows={4} value={values.required_qualifications} onChange={(e) => set("required_qualifications", e.target.value)} {...aria("required_qualifications")} />
        </Field>
        <Field id="field-preferred_qualifications" label="Preferred qualifications" aside="Optional" error={err("preferred_qualifications")}>
          <Textarea id="field-preferred_qualifications" rows={4} value={values.preferred_qualifications} onChange={(e) => set("preferred_qualifications", e.target.value)} {...aria("preferred_qualifications")} />
        </Field>
      </Section>

      {/* ------------------------------------------------ Requirements */}
      <Section title="Requirements" description="Skills and experience used for screening.">
        <Field
          id="field-required_skills"
          label="Required skills"
          aside={`${values.required_skills.length}/${MAX_SKILLS_PER_LIST}`}
          error={err("required_skills")}
          hint="Must-haves. Candidates missing one are flagged during screening."
          className="sm:col-span-2"
        >
          <TagInput
            id="field-required_skills"
            tone="brand"
            value={values.required_skills}
            onChange={(v) => set("required_skills", v)}
            blocked={values.optional_skills.map((s) => s.toLowerCase())}
            invalid={Boolean(errors.required_skills)}
            describedBy="field-required_skills-msg"
            placeholder="e.g. TypeScript, PostgreSQL — press Enter after each"
          />
        </Field>
        <Field
          id="field-optional_skills"
          label="Optional skills"
          aside={`${values.optional_skills.length}/${MAX_SKILLS_PER_LIST}`}
          error={err("optional_skills")}
          hint="Nice-to-haves that improve the match."
          className="sm:col-span-2"
        >
          <TagInput
            id="field-optional_skills"
            value={values.optional_skills}
            onChange={(v) => set("optional_skills", v)}
            blocked={values.required_skills.map((s) => s.toLowerCase())}
            invalid={Boolean(errors.optional_skills)}
            describedBy="field-optional_skills-msg"
            placeholder="e.g. Docker, GraphQL"
          />
        </Field>
        <div className="grid grid-cols-2 gap-5">
          <Field id="field-minimum_experience" label="Min. years" error={err("minimum_experience")}>
            <Input id="field-minimum_experience" type="number" inputMode="decimal" min={0} max={50} step={0.5} value={values.minimum_experience} onChange={(e) => set("minimum_experience", e.target.value)} {...aria("minimum_experience")} />
          </Field>
          <Field id="field-maximum_experience" label="Max. years" aside="Optional" error={err("maximum_experience")}>
            <Input id="field-maximum_experience" type="number" inputMode="decimal" min={0} max={50} step={0.5} value={values.maximum_experience} onChange={(e) => set("maximum_experience", e.target.value)} placeholder="No limit" {...aria("maximum_experience")} />
          </Field>
        </div>
        <Field id="field-education_requirements" label="Education requirements" aside="Optional" error={err("education_requirements")}>
          <Input id="field-education_requirements" value={values.education_requirements} onChange={(e) => set("education_requirements", e.target.value)} placeholder="e.g. BS in Computer Science or equivalent" maxLength={2000} {...aria("education_requirements")} />
        </Field>
      </Section>

      {/* ------------------------------------------------ Application settings */}
      <Section title="Application settings" description="When and how candidates can apply.">
        <Field id="field-application_deadline" label="Application deadline" aside="Optional" error={err("application_deadline")} hint="Leave empty to accept applications until you close the job.">
          <Input id="field-application_deadline" type="date" value={values.application_deadline} onChange={(e) => set("application_deadline", e.target.value)} {...aria("application_deadline")} />
        </Field>
        <Field id="field-vacancies" label="Number of vacancies" error={err("vacancies")}>
          <Input id="field-vacancies" type="number" inputMode="numeric" min={1} max={1000} step={1} value={values.vacancies} onChange={(e) => set("vacancies", e.target.value)} {...aria("vacancies")} />
        </Field>
        <div className="sm:col-span-2">
          <RadioCards
            name="visibility"
            legend="Job visibility"
            columns={2}
            value={values.visibility}
            onChange={(v) => set("visibility", v)}
            error={err("visibility")}
            options={[
              { value: "public", label: "Public", description: "Listed on the candidate portal", icon: <Globe className="size-4 text-fg-subtle" aria-hidden /> },
              { value: "internal", label: "Internal", description: "Hidden from the portal", icon: <Lock className="size-4 text-fg-subtle" aria-hidden /> },
            ]}
          />
        </div>
        {mode === "create" ? (
          <div className="sm:col-span-2">
            <RadioCards
              name="status"
              legend="Job status"
              columns={2}
              value={values.status}
              onChange={(v) => set("status", v)}
              error={err("status")}
              options={[
                { value: "draft", label: "Save as draft", description: "Only HR can see it; publish later", icon: <FilePen className="size-4 text-fg-subtle" aria-hidden /> },
                { value: "published", label: "Publish now", description: "Open for applications immediately", icon: <Send className="size-4 text-fg-subtle" aria-hidden /> },
              ]}
            />
          </div>
        ) : (
          job && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-subtle/50 px-4 py-3 text-sm text-fg-muted sm:col-span-2">
              Current status:
              <Badge tone={JOB_STATUS_META[job.status].tone} dot={JOB_STATUS_META[job.status].dot} size="md">
                {JOB_STATUS_META[job.status].label}
              </Badge>
              <span className="text-xs">Use the actions on the job page to publish, close or archive.</span>
            </div>
          )
        )}
      </Section>

      {/* ------------------------------------------------ Screening configuration */}
      <Section
        title="Screening configuration"
        description="Stored with the job for AI screening, which arrives in a later phase."
        badge={<Badge tone="ai">Used by AI screening</Badge>}
      >
        <Field id="field-screening_criteria" label="Job-specific screening criteria" aside="Optional" error={err("screening_criteria")} hint="Plain-language guidance, e.g. “Prioritise candidates who have led a migration.”" className="sm:col-span-2">
          <Textarea id="field-screening_criteria" rows={3} maxLength={4000} value={values.screening_criteria} onChange={(e) => set("screening_criteria", e.target.value)} {...aria("screening_criteria")} />
        </Field>
        <Field id="field-min_passing_score" label="Pass threshold" aside="%" error={err("min_passing_score")} hint="Minimum overall match score to pass automatic screening.">
          <Input id="field-min_passing_score" type="number" inputMode="numeric" min={0} max={100} value={values.min_passing_score} onChange={(e) => set("min_passing_score", e.target.value)} {...aria("min_passing_score")} />
        </Field>
        <div className="hidden sm:block" aria-hidden />

        <fieldset className="flex flex-col gap-4 sm:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <legend className="text-[0.8125rem] font-semibold text-fg">Scoring weights</legend>
            <Badge tone={weightTotal === 100 ? "success" : "danger"} className="tabular-nums">
              Total {weightTotal}%{weightTotal === 100 ? "" : " · must be 100%"}
            </Badge>
            <button
              type="button"
              onClick={() => (Object.entries(DEFAULT_WEIGHTS) as [keyof typeof DEFAULT_WEIGHTS, string][]).forEach(([k, v]) => set(k, v))}
              className="ml-auto text-xs font-semibold text-brand-ink hover:underline"
            >
              Reset to 40 / 30 / 15 / 15
            </button>
          </div>
          <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
            <div className="grid grid-cols-2 gap-4">
              {WEIGHT_FIELDS.map((f) => (
                <Field key={f} id={f} label={<span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: WEIGHT_META[f].color }} aria-hidden />{WEIGHT_META[f].label}</span>} aside="%" error={err(f)}>
                  <Input
                    id={f}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    step={1}
                    value={values[f]}
                    onChange={(e) => set(f, e.target.value)}
                    aria-invalid={errors[f] || errors.weights ? true : undefined}
                    aria-describedby={errors.weights ? "weights-msg" : `${f}-msg`}
                  />
                </Field>
              ))}
            </div>
            <div className="rounded-xl border border-line bg-subtle/40 p-4 lg:w-72">
              <DonutChart
                bare
                stacked
                title="Weight split"
                unit="of score"
                showValues={false}
                size={112}
                emptyText="Set the weights"
                data={WEIGHT_FIELDS.map((f) => ({ key: f, label: WEIGHT_META[f].label, value: Math.max(0, Number(values[f]) || 0), color: WEIGHT_META[f].color }))}
              />
            </div>
          </div>
          {errors.weights && (
            <p id="weights-msg" className="text-xs font-medium text-danger-ink" role="alert">
              {errors.weights}
            </p>
          )}
        </fieldset>
      </Section>

      {formError && <Alert tone="danger">{formError}</Alert>}

      {/* Sticky action bar */}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-canvas/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link href={mode === "edit" && job ? `/hr/jobs/${job.job_id}` : "/hr/jobs"} className={buttonStyles({ variant: "ghost" })}>
            Cancel
          </Link>
          <Button type="submit" loading={submitting}>
            {mode === "edit" ? "Save changes" : values.status === "published" ? "Publish job" : "Save draft"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Section({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card as="section" aria-label={title}>
      <CardHeader title={title} description={description} action={badge} />
      <div className={cn("grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6 sm:py-6")}>{children}</div>
    </Card>
  );
}
