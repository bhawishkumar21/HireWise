"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

interface Values {
  organization_name: string;
  contact_email: string;
  default_min_passing_score: string;
}

export function SettingsForm({ initial, stored }: { initial: Values; stored: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Values) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: "" }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    const res = await apiJson("PUT", "/api/settings", values);
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      return;
    }
    toast.success("Settings saved");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {!stored && <Alert tone="warning">These are the default values. Saving needs the Phase 8 database update (0009) — see the setup notes.</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="organization_name" label="Organization name" error={errors.organization_name || undefined} hint="Shown at the top of downloaded reports.">
          <Input id="organization_name" value={values.organization_name} onChange={set("organization_name")} maxLength={120} aria-invalid={!!errors.organization_name || undefined} aria-describedby="organization_name-msg" />
        </Field>
        <Field id="contact_email" label="HR contact email" aside="Optional" error={errors.contact_email || undefined} hint="For your team's reference. It does not change who receives emails.">
          <Input id="contact_email" type="email" value={values.contact_email} onChange={set("contact_email")} aria-invalid={!!errors.contact_email || undefined} aria-describedby="contact_email-msg" />
        </Field>
        <Field
          id="default_min_passing_score"
          label="Default AI pass score for new jobs"
          aside="%"
          error={errors.default_min_passing_score || undefined}
          hint="Pre-filled when you create a job. Existing jobs keep their own value."
        >
          <Input
            id="default_min_passing_score"
            type="number"
            min={0}
            max={100}
            value={values.default_min_passing_score}
            onChange={set("default_min_passing_score")}
            aria-invalid={!!errors.default_min_passing_score || undefined}
            aria-describedby="default_min_passing_score-msg"
          />
        </Field>
      </div>
      {formError && <Alert tone="danger">{formError}</Alert>}
      <div>
        <Button type="submit" loading={busy}>
          Save settings
        </Button>
      </div>
    </form>
  );
}
