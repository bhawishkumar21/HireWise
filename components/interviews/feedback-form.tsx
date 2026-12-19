"use client";

import { RotateCw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import { RATING_CRITERIA, RATING_LABELS, RECOMMENDATION_META, RECOMMENDATIONS, type RatingKey, type Recommendation } from "@/lib/interviews/constants";
import { feedbackSchema } from "@/lib/interviews/validation";
import type { MyFeedback } from "@/lib/interviews/interviewer";
import { fieldErrorsOf } from "@/lib/validation";

type Ratings = Record<RatingKey, number | null>;

/**
 * Interviewer feedback: 1–5 ratings, strengths, weaknesses, detailed notes
 * and a recommendation (advice to HR — HR makes the hiring decision).
 *
 * Edits carry the version they were made from (expected_updated_at); the
 * server refuses a duplicate first submission or a stale edit with 409, so a
 * double click or a second tab never overwrites feedback silently.
 */
export function FeedbackForm({ interviewId, existing }: { interviewId: string; existing: MyFeedback | null }) {
  const router = useRouter();
  const toast = useToast();
  const [ratings, setRatings] = useState<Ratings>({
    technical_knowledge_rating: existing?.technical_knowledge_rating ?? null,
    communication_rating: existing?.communication_rating ?? null,
    problem_solving_rating: existing?.problem_solving_rating ?? null,
    experience_rating: existing?.experience_rating ?? null,
    overall_rating: existing?.overall_rating ?? null,
  });
  const [text, setText] = useState({ strengths: existing?.strengths ?? "", improvement_areas: existing?.improvement_areas ?? "", comments: existing?.comments ?? "" });
  const [recommendation, setRecommendation] = useState<Recommendation | "">(existing?.recommendation ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  // Synchronous guard: a second click before React re-renders is ignored.
  const inFlight = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    setFormError(null);
    setConflict(false);
    const payload = { ...ratings, ...text, recommendation: recommendation || undefined, expected_updated_at: existing?.updated_at ?? null };
    const parsed = feedbackSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, v]) => [k, v?.[0]])));
      setFormError("Complete every rating, the written sections and a recommendation.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    const res = await apiJson<{ updated: boolean; unchanged?: boolean }>("PUT", `/api/interviewer/interviews/${interviewId}/feedback`, parsed.data);
    inFlight.current = false;
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      setConflict(res.status === 409);
      return;
    }
    if (res.data.unchanged) toast.info("Nothing changed", "Your feedback is already saved as shown.");
    else toast.success(res.data.updated ? "Feedback updated" : "Feedback submitted", "HR can now see your evaluation.");
    router.refresh();
  }

  const setTextField = (k: keyof typeof text, v: string) => {
    setText((t) => ({ ...t, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        {RATING_CRITERIA.map((c) => (
          <RatingInput
            key={c.key}
            name={c.key}
            label={c.label}
            value={ratings[c.key]}
            error={errors[c.key]}
            onChange={(n) => {
              setRatings((r) => ({ ...r, [c.key]: n }));
              setErrors((x) => ({ ...x, [c.key]: undefined }));
            }}
          />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="strengths" label="Strengths" error={errors.strengths}>
          <Textarea id="strengths" rows={4} maxLength={4000} value={text.strengths} onChange={(e) => setTextField("strengths", e.target.value)} aria-invalid={Boolean(errors.strengths) || undefined} aria-describedby="strengths-msg" />
        </Field>
        <Field id="improvement_areas" label="Weaknesses" hint="Write “None noted” if there were none." error={errors.improvement_areas}>
          <Textarea id="improvement_areas" rows={4} maxLength={4000} value={text.improvement_areas} onChange={(e) => setTextField("improvement_areas", e.target.value)} aria-invalid={Boolean(errors.improvement_areas) || undefined} aria-describedby="improvement_areas-msg" />
        </Field>
      </div>
      <Field id="comments" label="Detailed interview notes" hint="What you asked, how the candidate answered, and anything HR should know." error={errors.comments}>
        <Textarea id="comments" rows={6} maxLength={4000} value={text.comments} onChange={(e) => setTextField("comments", e.target.value)} aria-invalid={Boolean(errors.comments) || undefined} aria-describedby="comments-msg" />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-[0.8125rem] font-semibold text-fg">Recommendation</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {RECOMMENDATIONS.map((r) => (
            <label
              key={r}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 transition-[border-color,background-color]",
                recommendation === r ? "border-brand bg-brand-soft shadow-[0_0_0_3px_var(--ring)]" : "border-line-strong bg-surface hover:border-brand/50",
              )}
            >
              <input
                type="radio"
                name="recommendation"
                value={r}
                checked={recommendation === r}
                onChange={() => {
                  setRecommendation(r);
                  setErrors((x) => ({ ...x, recommendation: undefined }));
                }}
                className="mt-0.5 size-4 accent-[var(--brand)]"
              />
              <span>
                <span className="block text-sm font-semibold text-fg">{RECOMMENDATION_META[r].label}</span>
                <span className="block text-xs text-fg-subtle">{RECOMMENDATION_META[r].description}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.recommendation && (
          <p className="text-xs font-medium text-danger-ink" role="alert">
            {errors.recommendation}
          </p>
        )}
      </fieldset>
      {formError && (
        <Alert
          tone={conflict ? "warning" : "danger"}
          title="Feedback not saved"
          action={
            conflict ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => router.refresh()}>
                <RotateCw className="size-4" aria-hidden /> Reload
              </Button>
            ) : undefined
          }
        >
          {formError}
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-xs text-fg-subtle">
          Your recommendation is advice to HR — HR makes the hiring decision. Only HR and you can see this feedback; other interviewers and the candidate cannot. Earlier versions are kept when you edit it.
        </p>
        <Button type="submit" loading={busy} disabled={busy}>
          <Send className="size-4" aria-hidden /> {existing ? "Update feedback" : "Submit feedback"}
        </Button>
      </div>
    </form>
  );
}

function RatingInput({ name, label, value, error, onChange }: { name: string; label: string; value: number | null; error?: string; onChange: (n: number) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4">
      <legend className="sr-only">{label}</legend>
      <span className="text-[0.8125rem] font-semibold text-fg" aria-hidden>
        {label}
      </span>
      <div className="flex items-center gap-3">
        <div className="inline-flex gap-1" role="presentation">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="relative">
              <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${label}: ${n} — ${RATING_LABELS[n]}`} />
              <span
                className={cn(
                  "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border text-sm font-bold tabular-nums transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                  value !== null && n <= value ? "border-brand bg-brand text-brand-fg" : "border-line-strong bg-surface text-fg-muted hover:border-brand/50",
                )}
                aria-hidden
              >
                {n}
              </span>
            </label>
          ))}
        </div>
        <span className="w-20 text-xs text-fg-subtle">{value ? RATING_LABELS[value] : "Not rated"}</span>
      </div>
      {error && (
        <p className="text-xs font-medium text-danger-ink sm:basis-full" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
