"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Plus, Split, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import { DonutChart } from "@/components/ui/donut-chart";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { EMPLOYMENT_TYPES, type ApiError, type Department, type EmploymentType } from "@/lib/types";
import { fieldErrorsOf, jobSchema, MAX_SKILLS, totalWeight } from "@/lib/validation";

interface SkillRow {
  id: number;
  skill_name: string;
  weightage: string;
  is_mandatory: boolean;
}

const SLOT_ORDER = [1, 2, 3, 4, 5, 6, 7, 8] as const;
let rowSeq = 0;
const newRow = (skill_name = "", weightage = "", is_mandatory = false): SkillRow => ({
  id: ++rowSeq,
  skill_name,
  weightage,
  is_mandatory,
});

export function JobForm({ departments }: { departments: Department[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [location, setLocation] = useState("Remote");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("Full-time");
  const [description, setDescription] = useState("");
  const [threshold, setThreshold] = useState(70);
  const [skills, setSkills] = useState<SkillRow[]>(() => [newRow("", "50", true), newRow("", "50")]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedSkills = skills.map((s) => ({
    skill_name: s.skill_name,
    weightage: Number(s.weightage) || 0,
    is_mandatory: s.is_mandatory,
  }));
  const total = totalWeight(parsedSkills);
  const remaining = Math.round((100 - total) * 100) / 100;

  function updateSkill(id: number, patch: Partial<SkillRow>) {
    setSkills((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setErrors((e) => ({ ...e, skills: "" }));
  }

  function distributeEvenly() {
    const n = skills.length;
    const base = Math.floor((100 / n) * 100) / 100;
    setSkills((rows) =>
      rows.map((r, i) => ({ ...r, weightage: String(i === 0 ? Math.round((100 - base * (n - 1)) * 100) / 100 : base) })),
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    const payload = {
      title,
      department_id: departmentId,
      description,
      location,
      employment_type: employmentType,
      min_passing_score: threshold,
      skills: parsedSkills,
    };
    const parsed = jobSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(flatten(fieldErrorsOf(parsed.error)));
      return;
    }
    setErrors({});

    setSubmitting(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({ error: "Request failed." }))) as ApiError;
        setFormError(body.error);
        setErrors(flatten(body.fieldErrors ?? {}));
        return;
      }
      setSuccess(`“${parsed.data.title}” is now open for applications.`);
      setTitle("");
      setDescription("");
      setSkills([newRow("", "50", true), newRow("", "50")]);
      router.refresh();
    } catch {
      setFormError("Network error — please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card as="section" aria-labelledby="new-job-title">
      <CardHeader
        title={<span id="new-job-title">Create a job posting</span>}
        description="Published roles appear on the candidate portal immediately."
      />
      <form onSubmit={onSubmit} noValidate>
        <div className="grid gap-x-10 gap-y-8 px-5 py-6 sm:px-6 lg:grid-cols-2">
          {/* Role details */}
          <fieldset className="flex flex-col gap-5">
            <legend className="mb-4 text-xs font-semibold tracking-wider text-fg-subtle uppercase">Role details</legend>
            <Field id="title" label="Job title" error={errors.title}>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Backend Engineer"
                aria-invalid={!!errors.title || undefined}
                aria-describedby="title-msg"
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="department" label="Department" error={errors.department_id}>
                <Select
                  id="department"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  aria-invalid={!!errors.department_id || undefined}
                  aria-describedby="department-msg"
                >
                  <option value="" disabled>
                    Select…
                  </option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="employment" label="Employment type">
                <Select id="employment" value={employmentType} onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field id="location" label="Location" error={errors.location}>
              <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Lahore / Hybrid" />
            </Field>

            <Field id="description" label="Description" aside="Optional" error={errors.description}>
              <Textarea
                id="description"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="resize-y"
                placeholder="Responsibilities, requirements, perks…"
              />
            </Field>
          </fieldset>

          {/* Screening criteria */}
          <fieldset className="flex flex-col gap-6">
            <legend className="mb-4 text-xs font-semibold tracking-wider text-fg-subtle uppercase">Screening criteria</legend>

            <Field
              id="threshold"
              label="Minimum passing AI score"
              aside={<span className="text-sm font-bold text-fg tabular-nums">{threshold}%</span>}
              error={errors.min_passing_score}
              hint="Applicants below this score, or missing a must-have skill, are auto-rejected."
            >
              <div className="flex items-center gap-3">
                <input
                  id="threshold"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-[var(--brand)]"
                  aria-describedby="threshold-msg"
                />
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={threshold}
                  onChange={(e) => setThreshold(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  controlSize="sm"
                  className="w-16 text-center tabular-nums"
                  aria-label="Minimum passing score"
                />
              </div>
            </Field>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <p className="text-[0.8125rem] font-semibold text-fg">Skill weightage</p>
                <Badge tone={remaining === 0 ? "success" : "danger"} className="ml-auto tabular-nums">
                  {remaining === 0 ? "100% allocated" : remaining > 0 ? `${remaining}% left` : `${-remaining}% over`}
                </Badge>
              </div>

              <ul className="flex flex-col gap-2">
                {skills.map((s, i) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--series-${SLOT_ORDER[i]})` }} aria-hidden />
                    <Input
                      aria-label={`Skill ${i + 1} name`}
                      value={s.skill_name}
                      onChange={(e) => updateSkill(s.id, { skill_name: e.target.value })}
                      placeholder="Skill, e.g. SQL"
                      controlSize="sm"
                      className="min-w-0 flex-1 basis-40"
                    />
                    <div className="relative w-[4.5rem] shrink-0">
                      <Input
                        aria-label={`Skill ${i + 1} weightage percent`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100}
                        value={s.weightage}
                        onChange={(e) => updateSkill(s.id, { weightage: e.target.value })}
                        controlSize="sm"
                        className="pr-6 text-right tabular-nums"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-fg-subtle">%</span>
                    </div>
                    <Checkbox
                      checked={s.is_mandatory}
                      onChange={(e) => updateSkill(s.id, { is_mandatory: e.target.checked })}
                      label="Must-have"
                      className="shrink-0 text-xs"
                      title="Candidates without this skill are auto-rejected"
                    />
                    <button
                      type="button"
                      onClick={() => setSkills((rows) => rows.filter((r) => r.id !== s.id))}
                      disabled={skills.length === 1}
                      aria-label={`Remove skill ${i + 1}`}
                      className="ml-auto rounded-md p-1.5 text-fg-subtle transition-colors hover:bg-danger-soft hover:text-danger-ink disabled:opacity-30 sm:ml-0"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" disabled={skills.length >= MAX_SKILLS} onClick={() => setSkills((r) => [...r, newRow()])}>
                  <Plus className="size-4" aria-hidden /> Add skill
                </Button>
                <Button variant="ghost" size="sm" onClick={distributeEvenly}>
                  <Split className="size-4" aria-hidden /> Split evenly
                </Button>
              </div>
              {errors.skills && (
                <p className="text-xs font-medium text-danger-ink" role="alert">
                  {errors.skills}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <DonutChart
                bare
                title="Weight split"
                data={skills.map((s, i) => ({
                  key: String(s.id),
                  label: s.skill_name.trim() || `Skill ${i + 1}`,
                  value: Number(s.weightage) || 0,
                  color: `var(--series-${SLOT_ORDER[i]})`,
                }))}
                unit="allocated"
                showValues={false}
                size={120}
                emptyText="Set weightages to preview the split"
              />
            </div>
          </fieldset>
        </div>

        {(formError || success) && (
          <div className="px-5 pb-5 sm:px-6">
            {formError && <Alert tone="danger">{formError}</Alert>}
            {success && <Alert tone="success">{success}</Alert>}
          </div>
        )}

        <CardFooter>
          <Button type="submit" loading={submitting}>
            Publish job
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

/** Collapse zod paths like "skills.0.skill_name" into one message per top-level field. */
function flatten(fieldErrors: Record<string, string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages?.[0]) out[key] = messages[0];
  }
  return out;
}
