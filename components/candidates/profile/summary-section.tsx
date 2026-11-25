"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EditorModal } from "@/components/ui/editor-modal";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { summarySchema } from "@/lib/candidates/validation";
import { fieldErrorsOf } from "@/lib/validation";
import { useProfileApi } from "./use-profile-api";

export function SummarySection({ summary, objective, apiBase }: { summary: string; objective: string; apiBase: string }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card as="section" id="summary" aria-labelledby="summary-title" className="scroll-mt-24">
      <CardHeader
        title={<span id="summary-title">Professional summary</span>}
        description="A short introduction and career goals."
        action={
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden /> Edit
          </Button>
        }
      />
      <CardBody className="grid gap-6 md:grid-cols-[1.6fr_1fr]">
        <div>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-fg-subtle uppercase">About</h3>
          {summary ? <p className="text-sm leading-relaxed whitespace-pre-line text-fg">{summary}</p> : <p className="text-sm text-fg-subtle">Not written yet.</p>}
        </div>
        <div>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-fg-subtle uppercase">Career objective</h3>
          {objective ? <p className="text-sm leading-relaxed whitespace-pre-line text-fg-muted">{objective}</p> : <p className="text-sm text-fg-subtle">Not written yet.</p>}
        </div>
      </CardBody>
      {editing && <SummaryEditor summary={summary} objective={objective} apiBase={apiBase} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function SummaryEditor({ summary, objective, apiBase, onClose }: { summary: string; objective: string; apiBase: string; onClose: () => void }) {
  const [values, setValues] = useState({ professional_summary: summary, career_objective: objective });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { run } = useProfileApi(apiBase);

  async function submit() {
    const parsed = summarySchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, v]) => [k, v?.[0]])));
      return;
    }
    setSaving(true);
    const res = await run("PATCH", "", { part: "summary", ...parsed.data }, "Professional summary saved");
    setSaving(false);
    if (res.ok) onClose();
    else {
      setErrors(res.fieldErrors);
      setFormError(res.error);
    }
  }

  return (
    <EditorModal
      title="Professional summary"
      dirty={values.professional_summary !== summary || values.career_objective !== objective}
      saving={saving}
      error={formError}
      submitLabel="Save changes"
      size="lg"
      onSubmit={submit}
      onClose={onClose}
    >
      <Field id="s-about" label="About" aside={`${values.professional_summary.length}/5000`} error={errors.professional_summary} hint="Who you are, what you're good at, what you've achieved.">
        <Textarea id="s-about" rows={7} maxLength={5000} value={values.professional_summary} onChange={(e) => setValues((v) => ({ ...v, professional_summary: e.target.value }))} />
      </Field>
      <Field id="s-objective" label="Career objective" aside={`${values.career_objective.length}/2000`} error={errors.career_objective}>
        <Textarea id="s-objective" rows={4} maxLength={2000} value={values.career_objective} onChange={(e) => setValues((v) => ({ ...v, career_objective: e.target.value }))} />
      </Field>
    </EditorModal>
  );
}
