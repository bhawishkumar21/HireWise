"use client";

import { useRef, useState, type FormEvent } from "react";
import { BriefcaseBusiness, CircleCheck, FileText, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import type { ApiError, ApplyResponse, OpenJob } from "@/lib/types";
import { applicationSchema, fieldErrorsOf, validateResumeFile } from "@/lib/validation";

type FieldName = "job_id" | "full_name" | "email" | "phone" | "resume";
type Errors = Partial<Record<FieldName, string>>;

export function ApplicationForm({ jobs }: { jobs: OpenJob[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState<{ id: string; job: string } | null>(null);

  function setFieldError(name: FieldName, message: string | undefined) {
    setErrors((prev) => ({ ...prev, [name]: message }));
  }

  /** Client-side duplicate check as soon as both job and email are known. */
  async function checkDuplicate() {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const jobId = String(data.get("job_id") ?? "");
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const parsed = applicationSchema.pick({ job_id: true, email: true }).safeParse({ job_id: jobId, email });
    if (!parsed.success) return;

    setChecking(true);
    try {
      const res = await fetch(`/api/apply/check?${new URLSearchParams({ job_id: jobId, email })}`);
      if (res.ok) {
        const { duplicate } = (await res.json()) as { duplicate: boolean };
        setFieldError("email", duplicate ? "You have already applied for this position with this email." : undefined);
      }
    } catch {
      /* network hiccup — the server re-checks on submit */
    } finally {
      setChecking(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const data = new FormData(e.currentTarget);

    // Client-side validation (same schema as the server).
    const parsed = applicationSchema.safeParse(Object.fromEntries(data));
    const next: Errors = {};
    if (!parsed.success) {
      for (const [k, v] of Object.entries(fieldErrorsOf(parsed.error))) {
        if (v?.[0]) next[k as FieldName] = v[0];
      }
    }
    const fileError = validateResumeFile(file);
    if (fileError) next.resume = fileError;
    if (errors.email?.startsWith("You have already applied")) next.email = errors.email;
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/apply", { method: "POST", body: data });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({ error: "Submission failed." }))) as ApiError;
        setFormError(body.error);
        const fe: Errors = {};
        for (const [k, v] of Object.entries(body.fieldErrors ?? {})) if (v?.[0]) fe[k as FieldName] = v[0];
        setErrors(fe);
        return;
      }
      const body = (await res.json()) as ApplyResponse;
      const job = jobs.find((j) => j.job_id === data.get("job_id"));
      setDone({ id: body.application_id, job: job?.title ?? "the position" });
    } catch {
      setFormError("Network error — please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <Card className="flex animate-rise flex-col items-center gap-4 p-10 text-center" role="status">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-success-soft text-success-ink">
          <CircleCheck className="size-7" aria-hidden />
        </span>
        <h2 className="text-2xl font-extrabold tracking-tight text-fg">Application received</h2>
        <p className="max-w-sm text-sm text-fg-muted">
          Thanks for applying for <strong className="text-fg">{done.job}</strong>. We&rsquo;ll email
          you as soon as a recruiter has reviewed your profile.
        </p>
        <p className="rounded-md border border-line bg-subtle px-3 py-1.5 font-mono text-xs text-fg-muted">Ref: {done.id}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setDone(null);
            setFile(null);
            setErrors({});
          }}
        >
          Apply for another role
        </Button>
      </Card>
    );
  }

  if (jobs.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<BriefcaseBusiness />}
          title="No open positions right now"
          description="New roles are posted regularly — please check back soon."
        />
      </Card>
    );
  }

  const aria = (name: FieldName) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": `${name}-msg`,
  });

  return (
    <Card as="section" aria-labelledby="application-title">
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-6 p-6 sm:p-8">
        <div>
          <h2 id="application-title" className="text-xl font-bold tracking-tight text-fg">
            Your application
          </h2>
          <p className="mt-1 text-sm text-fg-muted">All fields are required.</p>
        </div>

        <Field id="job_id" label="Position" error={errors.job_id}>
          <Select
            id="job_id"
            name="job_id"
            defaultValue=""
            onChange={() => {
              setFieldError("job_id", undefined);
              void checkDuplicate();
            }}
            {...aria("job_id")}
          >
            <option value="" disabled>
              Select an open position…
            </option>
            {jobs.map((j) => (
              <option key={j.job_id} value={j.job_id}>
                {j.title} — {j.department ?? "General"} · {j.location} · {j.employment_type}
              </option>
            ))}
          </Select>
        </Field>

        <Field id="full_name" label="Full name" error={errors.full_name}>
          <Input
            id="full_name"
            name="full_name"
            autoComplete="name"
            placeholder="Jane Doe"
            onInput={() => setFieldError("full_name", undefined)}
            {...aria("full_name")}
          />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            id="email"
            label="Email"
            error={errors.email}
            hint={checking ? "Checking for an existing application…" : undefined}
          >
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="jane@example.com"
              onInput={() => setFieldError("email", undefined)}
              onBlur={() => void checkDuplicate()}
              {...aria("email")}
            />
          </Field>
          <Field id="phone" label="Phone" error={errors.phone}>
            <Input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+92 300 1234567"
              onInput={() => setFieldError("phone", undefined)}
              {...aria("phone")}
            />
          </Field>
        </div>

        <Field id="resume" label="Resume" error={errors.resume}>
          <label
            htmlFor="resume"
            className={cn(
              "group flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed px-5 py-5 transition-colors",
              errors.resume
                ? "border-danger/60 bg-danger-soft/40"
                : file
                  ? "border-brand/40 bg-brand-soft/50"
                  : "border-line-strong hover:border-brand/50 hover:bg-subtle/60",
            )}
          >
            <span
              className={cn(
                "inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors",
                file ? "bg-brand text-brand-fg" : "bg-subtle text-fg-subtle group-hover:text-brand-ink",
              )}
            >
              {file ? <FileText className="size-5" aria-hidden /> : <Upload className="size-5" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-fg">{file ? file.name : "Upload your resume"}</span>
              <span className="block text-xs text-fg-subtle">
                {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB · click to replace` : "PDF only, up to 5 MB"}
              </span>
            </span>
            <input
              id="resume"
              name="resume"
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0] ?? null;
                setFile(f);
                setFieldError("resume", f ? (validateResumeFile(f) ?? undefined) : undefined);
              }}
              {...aria("resume")}
            />
          </label>
        </Field>

        {formError && <Alert tone="danger">{formError}</Alert>}

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? "Submitting…" : "Submit application"}
        </Button>
      </form>
    </Card>
  );
}
