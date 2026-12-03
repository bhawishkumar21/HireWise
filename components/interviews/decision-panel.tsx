"use client";

import { CalendarPlus, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { RadioCards } from "@/components/ui/radio-cards";
import { useToast } from "@/components/ui/toast";
import { REJECTION_CATEGORIES, REJECTION_LABEL, type RejectionCategory } from "@/lib/applications/status";
import { apiJson } from "@/lib/client-api";
import { DECISION_META, DECISIONS, type InterviewDecision } from "@/lib/interviews/constants";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";

interface Props {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  applicationStatus: ApplicationStatus;
  feedbackCount: number;
  assignedCount: number;
  otherScheduled: number;
}

/**
 * HR's decision after a completed interview. Selecting or rejecting is a
 * final decision and asks for confirmation; nothing here is automatic.
 */
export function DecisionPanel({ interviewId, applicationId, candidateName, applicationStatus, feedbackCount, assignedCount, otherScheduled }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [decision, setDecision] = useState<InterviewDecision>("on_hold");
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<RejectionCategory | "">("");
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleNext, setScheduleNext] = useState(false);

  const closed = applicationStatus === "selected" || applicationStatus === "rejected";
  if (closed) {
    return (
      <Alert tone={applicationStatus === "selected" ? "success" : "info"} title={`Final decision: ${STATUS_META[applicationStatus].label}`}>
        Reopening a closed application is done from the pipeline, with a written reason.
      </Alert>
    );
  }

  const final = decision === "selected" || decision === "rejected";
  const errors = {
    category: decision === "rejected" && !category ? "Choose a rejection category" : null,
    reason: decision === "rejected" && reason.trim().length < 10 ? "Explain the rejection (at least 10 characters)" : null,
  };
  const invalid = Boolean(errors.category || errors.reason);
  const blockedFinal = final && otherScheduled > 0;

  async function save() {
    setBusy(true);
    setError(null);
    const res = await apiJson<{ application_status: ApplicationStatus }>("POST", `/api/interviews/${interviewId}/decision`, {
      decision,
      reason: reason.trim(),
      rejection_category: decision === "rejected" ? category : undefined,
    });
    setBusy(false);
    setConfirming(false);
    if (!res.ok) return setError(res.error);
    toast.success(`Decision recorded: ${DECISION_META[decision].label}`, `Application stage: ${STATUS_META[res.data.application_status].label}`);
    setReason("");
    if (decision === "next_round") setScheduleNext(true);
    router.refresh();
  }

  function submit() {
    setTouched(true);
    if (invalid || blockedFinal) return;
    if (final) setConfirming(true);
    else void save();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">
        {feedbackCount}/{assignedCount} interviewer{assignedCount === 1 ? "" : "s"} submitted feedback. Ratings are advisory — the decision is yours.
      </p>
      <RadioCards<InterviewDecision>
        name="decision"
        legend="Decision"
        columns={2}
        value={decision}
        onChange={(d) => {
          setDecision(d);
          setError(null);
        }}
        options={DECISIONS.map((d) => ({ value: d, label: DECISION_META[d].label, description: DECISION_META[d].description }))}
      />
      {decision === "rejected" && (
        <Field id="decision-category" label="Rejection category" error={touched ? errors.category : null}>
          <Select id="decision-category" value={category} onChange={(e) => setCategory(e.target.value as RejectionCategory)} aria-invalid={(touched && Boolean(errors.category)) || undefined} aria-describedby="decision-category-msg">
            <option value="" disabled>
              Choose a category…
            </option>
            {REJECTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {REJECTION_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field
        id="decision-reason"
        label={decision === "rejected" ? "Explanation" : "Reason"}
        aside={decision === "rejected" ? `${reason.length}/2000` : "Optional"}
        error={touched ? errors.reason : null}
        hint="Internal — part of the hiring record, never shown to the candidate."
      >
        <Textarea id="decision-reason" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={(touched && Boolean(errors.reason)) || undefined} aria-describedby="decision-reason-msg" />
      </Field>
      {blockedFinal && (
        <Alert tone="warning">
          {otherScheduled} other interview{otherScheduled === 1 ? " is" : "s are"} still scheduled. Complete or cancel {otherScheduled === 1 ? "it" : "them"} before a final decision.
        </Alert>
      )}
      {error && <Alert tone="danger" title="The decision wasn't recorded">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={submit} loading={busy && !confirming} disabled={blockedFinal} variant={decision === "rejected" ? "danger" : "primary"}>
          <Scale className="size-4" aria-hidden /> Record decision
        </Button>
        {scheduleNext && (
          <ButtonLink href={`/hr/interviews/new?application=${applicationId}`} variant="secondary">
            <CalendarPlus className="size-4" aria-hidden /> Schedule next round
          </ButtonLink>
        )}
      </div>

      {confirming && (
        <Modal
          open
          onClose={() => !busy && setConfirming(false)}
          title={decision === "selected" ? "Select this candidate?" : "Reject this candidate?"}
          description={
            <>
              <span className="font-semibold text-fg">{candidateName}</span> · {STATUS_META[applicationStatus].label} → {decision === "selected" ? "Selected" : "Rejected"}
            </>
          }
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                Go back
              </Button>
              <Button variant={decision === "rejected" ? "danger" : "primary"} loading={busy} onClick={save}>
                {decision === "selected" ? "Confirm selection" : "Confirm rejection"}
              </Button>
            </>
          }
        >
          <p className="text-sm leading-relaxed text-fg-muted">
            This is a final hiring decision. It is recorded with your name and the time, and the application moves to{" "}
            <strong className="text-fg">{decision === "selected" ? "Selected" : "Rejected"}</strong>. The candidate will see{" "}
            <strong className="text-fg">{decision === "selected" ? "Selected" : "Not selected"}</strong>; your reasons stay internal. Reopening later needs a written reason.
          </p>
        </Modal>
      )}
    </div>
  );
}
