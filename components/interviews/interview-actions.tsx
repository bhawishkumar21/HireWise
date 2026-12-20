"use client";

import { CalendarCheck2, CalendarClock, CalendarX2, PencilLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import type { InterviewStatus } from "@/lib/interviews/constants";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";

interface Props {
  interviewId: string;
  status: InterviewStatus;
  started: boolean;
  candidateName: string;
  roundName: string;
  /** Other interviews of this application still scheduled (affects the pipeline sync message). */
  otherScheduled: number;
  /** Part of a group interview (0013): time, link and panel are edited on the session. */
  sessionId?: string | null;
}

/** Edit / reschedule / cancel / complete controls on the interview details page (HR). */
export function InterviewActions({ interviewId, status, started, candidateName, roundName, otherScheduled, sessionId }: Props) {
  const [open, setOpen] = useState<"cancel" | "complete" | null>(null);
  if (status !== "scheduled") {
    return <p className="text-sm text-fg-muted">This interview is {status}. Its record and history are kept for reporting.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <ButtonLink href={sessionId ? `/hr/interviews/sessions/${sessionId}/edit` : `/hr/interviews/${interviewId}/edit`} variant="secondary" size="sm" className="justify-start">
        <PencilLine className="size-4" aria-hidden /> {sessionId ? "Edit group session" : "Edit details"}
      </ButtonLink>
      <ButtonLink href={sessionId ? `/hr/interviews/sessions/${sessionId}/edit?reschedule=1` : `/hr/interviews/${interviewId}/edit?reschedule=1`} variant="secondary" size="sm" className="justify-start">
        <CalendarClock className="size-4" aria-hidden /> {sessionId ? "Reschedule group" : "Reschedule"}
      </ButtonLink>
      <Button
        variant="secondary"
        size="sm"
        className="justify-start"
        onClick={() => setOpen("complete")}
        disabled={!started}
        title={started ? undefined : "Available once the interview has started"}
      >
        <CalendarCheck2 className="size-4" aria-hidden /> Mark as completed
      </Button>
      <Button variant="danger-soft" size="sm" className="justify-start" onClick={() => setOpen("cancel")}>
        <CalendarX2 className="size-4" aria-hidden /> {sessionId ? "Cancel for this candidate only" : "Cancel interview"}
      </Button>
      {sessionId && <p className="text-xs text-fg-subtle">Part of a group interview: time, link and panel are changed on the group session. Cancelling here removes only this candidate; the others stay scheduled.</p>}
      {!started && <p className="text-xs text-fg-subtle">You can mark it completed once it has started.</p>}
      {open && (
        <ReasonDialog
          kind={open}
          interviewId={interviewId}
          candidateName={candidateName}
          roundName={roundName}
          otherScheduled={otherScheduled}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function ReasonDialog({
  kind,
  interviewId,
  candidateName,
  roundName,
  otherScheduled,
  onClose,
}: {
  kind: "cancel" | "complete";
  interviewId: string;
  candidateName: string;
  roundName: string;
  otherScheduled: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelling = kind === "cancel";
  const invalid = cancelling && text.trim().length < 5;

  async function confirm() {
    setTouched(true);
    if (invalid || busy) return;
    setBusy(true);
    setError(null);
    const res = await apiJson<{ application_status: ApplicationStatus }>(
      "POST",
      `/api/interviews/${interviewId}/${cancelling ? "cancel" : "complete"}`,
      cancelling ? { reason: text.trim() } : { note: text.trim() },
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(cancelling ? "Interview cancelled" : "Interview marked as completed", `Application stage: ${STATUS_META[res.data.application_status]?.label ?? res.data.application_status}`);
    onClose();
    router.refresh();
  }

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={cancelling ? "Cancel this interview?" : "Mark as completed?"}
      description={
        <>
          <span className="font-semibold text-fg">{candidateName}</span> · {roundName}
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelling ? "Keep interview" : "Not yet"}
          </Button>
          <Button variant={cancelling ? "danger" : "primary"} loading={busy} onClick={confirm}>
            {cancelling ? "Cancel interview" : "Mark completed"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-fg-muted">
          {cancelling
            ? otherScheduled > 0
              ? "The interview is kept as cancelled (never deleted). The application stays in the interview stage because other rounds are still scheduled."
              : "The interview is kept as cancelled (never deleted). With no other interview scheduled, the application moves back to the matching pipeline stage."
            : otherScheduled > 0
              ? "Interviewers can keep submitting feedback. The application stays in Interview scheduled until the remaining rounds are done."
              : "Interviewers can keep submitting feedback. The application moves to Interview completed so you can review feedback and decide."}
        </p>
        <Field
          id="action-text"
          label={cancelling ? "Cancellation reason" : "Note for the history"}
          aside={cancelling ? undefined : "Optional"}
          error={touched && invalid ? "Explain why the interview is cancelled (at least 5 characters)" : null}
          hint={cancelling ? "Internal — the candidate sees only that the interview was cancelled." : "Visible to HR only."}
        >
          <Textarea id="action-text" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={(touched && invalid) || undefined} aria-describedby="action-text-msg" />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  );
}
