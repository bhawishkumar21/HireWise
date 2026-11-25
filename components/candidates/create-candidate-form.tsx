"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { CandidateStatus } from "@/lib/candidates/types";
import { createCandidateSchema } from "@/lib/candidates/validation";
import { apiJson } from "@/lib/client-api";
import { fieldErrorsOf } from "@/lib/validation";

const EMPTY = {
  full_name: "",
  email: "",
  phone: "",
  location: "",
  professional_headline: "",
  status: "active" as CandidateStatus,
  professional_summary: "",
  career_objective: "",
};

/** HR creates the core profile; sections are added on the profile page next. */
export function CreateCandidateForm() {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = !saved && JSON.stringify(values) !== JSON.stringify(EMPTY);

  // Warn before leaving the page with unsaved input.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = createCandidateSchema.safeParse(values);
    if (!parsed.success) {
      const fe = Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, v]) => [k, v?.[0]]));
      setErrors(fe);
      setFormError("Please fix the highlighted fields.");
      document.getElementById(`c-${Object.keys(fe)[0]}`)?.focus();
      return;
    }
    setSaving(true);
    const res = await apiJson<{ candidate_id: string }>("POST", "/api/candidates", parsed.data);
    setSaving(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      toast.error("Candidate not created", res.error);
      return;
    }
    setSaved(true);
    toast.success("Candidate created", "Now add education, experience, skills and a resume.");
    router.push(`/hr/candidates/${res.data.candidate_id}`);
  }

  const aria = (k: string) => ({ "aria-invalid": errors[k] ? true : undefined, "aria-describedby": `c-${k}-msg` });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Card as="section" aria-label="Personal information">
        <CardHeader title="Personal information" description="Contact details and how the candidate presents themselves." />
        <div className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6">
          <Field id="c-full_name" label="Full name" error={errors.full_name}>
            <Input id="c-full_name" value={values.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={120} {...aria("full_name")} />
          </Field>
          <Field id="c-email" label="Email" error={errors.email} hint="If the candidate signs up with this email, the profile links to their account.">
            <Input id="c-email" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...aria("email")} />
          </Field>
          <Field id="c-phone" label="Phone" aside="Optional" error={errors.phone}>
            <Input id="c-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+92 300 1234567" {...aria("phone")} />
          </Field>
          <Field id="c-location" label="Location" aside="Optional" error={errors.location}>
            <Input id="c-location" value={values.location} onChange={(e) => set("location", e.target.value)} placeholder="City, Country" maxLength={120} />
          </Field>
          <Field id="c-professional_headline" label="Professional headline" aside="Optional" error={errors.professional_headline} className="sm:col-span-2">
            <Input id="c-professional_headline" value={values.professional_headline} onChange={(e) => set("professional_headline", e.target.value)} maxLength={160} placeholder="e.g. Senior data analyst · SQL & Power BI" />
          </Field>
          <Field id="c-status" label="Status">
            <Select id="c-status" value={values.status} onChange={(e) => set("status", e.target.value as CandidateStatus)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
      </Card>

      <Card as="section" aria-label="Professional summary">
        <CardHeader title="Professional summary" description="Optional — can also be added later." />
        <div className="grid gap-5 px-5 py-5 sm:px-6">
          <Field id="c-professional_summary" label="About" aside={`${values.professional_summary.length}/5000`} error={errors.professional_summary}>
            <Textarea id="c-professional_summary" rows={5} maxLength={5000} value={values.professional_summary} onChange={(e) => set("professional_summary", e.target.value)} />
          </Field>
          <Field id="c-career_objective" label="Career objective" aside={`${values.career_objective.length}/2000`} error={errors.career_objective}>
            <Textarea id="c-career_objective" rows={3} maxLength={2000} value={values.career_objective} onChange={(e) => set("career_objective", e.target.value)} />
          </Field>
        </div>
      </Card>

      {formError && <Alert tone="danger">{formError}</Alert>}

      <div className="flex justify-end gap-2">
        <Link href="/hr/candidates" className={buttonStyles({ variant: "ghost" })}>
          Cancel
        </Link>
        <Button type="submit" loading={saving}>
          Create candidate
        </Button>
      </div>
    </form>
  );
}
