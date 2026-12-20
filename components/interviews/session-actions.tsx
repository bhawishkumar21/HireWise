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

interface Props {
  sessionId: string;
  /** Candidates still scheduled in the session. */
  scheduledCount: number;
  started: boolean;
  title: string;
}

/** HR controls for a whole group session. Per-candidate actions stay on each candidate's interview page. */
export function SessionActions({ sessionId, scheduledCount, started, title }: Props) {
  const [open, setOpen] = useState<"cancel" | "complete" | null>(null);
  if (scheduledCount === 0) {
    return <p className="text-sm text-fg-muted">No candidate is still scheduled in this session. Every record and its history are kept for reporting.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <ButtonLink href={`/hr/interviews/sessions/${sessionId}/edit`} variant="secondary" size="sm" className="justify-start">
        <PencilLine className="size-4" aria-hidden /> Edit details
      </ButtonLink>
      <ButtonLink href={`/hr/interviews/sessions/${sessionId}/edit?reschedule=1`} variant="secondary" size="sm" className="justify-start">
        <CalendarClock className="size-4" aria-hidden /> Reschedule group
      </ButtonLink>
      <Button variant="secondary" size="sm" className="justify-start" onClick={() => setOpen("complete")} disabled={!started} title={started ? undefined : "Available once the session has started"}>
        <CalendarCheck2 className="size-4" aria-hidden /> Mark session completed
      </Button>
      <Button variant="danger-soft" size="sm" className="justify-start" onClick={() => setOpen("cancel")}>
        <CalendarX2 className="size-4" aria-hidden /> Cancel group interview
      </Button>
      {!started && <p className="text-xs text-fg-subtle">You can mark it completed once it has started.</p>}
      {open && <SessionDialog kind={open} sessionId={sessionId} scheduledCount={scheduledCount} title={title} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SessionDialog({ kind, sessionId, scheduledCount, title, onClose }: { kind: "cancel" | "complete"; sessionId: string; scheduledCount: number; title: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelling = kind === "cancel";
  const invalid = cancelling && text.trim().length < 5;
  const people = `${scheduledCount} candidate${scheduledCount === 1 ? "" : "s"}`;

  async function confirm() {
    setTouched(true);
    if (invalid || busy) return;
    setBusy(true);
    setError(null);
    const res = await apiJson<{ cancelled?: number; completed?: number }>(
      "POST",
      `/api/interview-sessions/${sessionId}/${cancelling ? "cancel" : "complete"}`,
      cancelling ? { reason: text.trim() } : { note: text.trim() },
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const n = (cancelling ? res.data.cancelled : res.data.completed) ?? scheduledCount;
    toast.success(cancelling ? "Group interview cancelled" : "Session marked as completed", `${n} candidate interview${n === 1 ? "" : "s"} updated; each application was synced on its own.`);
    onClose();
    router.refresh();
  }

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={cancelling ? "Cancel this group interview?" : "Mark the session as completed?"}
      description={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelling ? "Keep session" : "Not yet"}
          </Button>
          <Button variant={cancelling ? "danger" : "primary"} loading={busy} onClick={confirm}>
            {cancelling ? "Cancel for everyone" : "Mark completed"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-fg-muted">
          {cancelling
            ? `The interview of each of the ${people} still scheduled is kept as cancelled (never deleted). Each application moves back to the matching pipeline stage unless it has another interview scheduled.`
            : `The ${people} still scheduled are marked as completed. Interviewers can keep submitting separate feedback for each candidate, and each application moves to Interview completed unless it has another round scheduled.`}
        </p>
        <Field
          id="session-action-text"
          label={cancelling ? "Cancellation reason" : "Note for the history"}
          aside={cancelling ? undefined : "Optional"}
          error={touched && invalid ? "Explain why the group interview is cancelled (at least 5 characters)" : null}
          hint={cancelling ? "Internal — candidates see only that the interview was cancelled." : "Visible to HR only."}
        >
          <Textarea id="session-action-text" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={(touched && invalid) || undefined} aria-describedby="session-action-text-msg" />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  );
}
