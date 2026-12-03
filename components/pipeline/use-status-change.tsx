"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { REJECTION_CATEGORIES, REJECTION_LABEL, transitionKind, type RejectionCategory } from "@/lib/applications/status";
import { apiJson } from "@/lib/client-api";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";

export interface StatusTarget {
  application_id: string;
  candidate_name: string;
  status: ApplicationStatus;
}

interface Pending {
  target: StatusTarget;
  to: ApplicationStatus;
  askNote: boolean;
  resolve: (ok: boolean) => void;
}

/**
 * Stage changes with the right confirmation. Plain moves go straight to the
 * API (unless `askNote`); rejecting, selecting and reopening a closed
 * application open a dialog first. Resolves true once the change is saved.
 */
export function useStatusChange() {
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);

  const submit = useCallback(
    async (target: StatusTarget, to: ApplicationStatus, extra: { note?: string; override?: boolean; rejection?: { category: RejectionCategory; reason: string } } = {}) => {
      const res = await apiJson(
        "POST",
        `/api/pipeline/applications/${target.application_id}/status`,
        { status: to, note: extra.note || undefined, override: extra.override ?? false, rejection: extra.rejection },
      );
      if (!res.ok) return res;
      toast.success(`${target.candidate_name} → ${STATUS_META[to].label}`, "Stage change saved to the history.");
      return res;
    },
    [toast],
  );

  const change = useCallback(
    (target: StatusTarget, to: ApplicationStatus, opts: { askNote?: boolean } = {}) =>
      new Promise<boolean>((resolve) => {
        if (target.status === to) return resolve(false);
        if (transitionKind(target.status, to) === "move" && !opts.askNote) {
          void submit(target, to).then((res) => {
            if (!res.ok) toast.error("Stage not changed", res.error);
            resolve(res.ok);
          });
          return;
        }
        setPending({ target, to, askNote: Boolean(opts.askNote), resolve });
      }),
    [submit, toast],
  );

  const dialog: ReactNode = pending ? (
    <StatusChangeDialog
      key={`${pending.target.application_id}:${pending.to}`}
      pending={pending}
      submit={submit}
      onDone={(ok) => {
        pending.resolve(ok);
        setPending(null);
      }}
    />
  ) : null;

  return { change, dialog };
}

function StatusChangeDialog({
  pending,
  submit,
  onDone,
}: {
  pending: Pending;
  submit: (t: StatusTarget, to: ApplicationStatus, extra: { note?: string; override?: boolean; rejection?: { category: RejectionCategory; reason: string } }) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>;
  onDone: (ok: boolean) => void;
}) {
  const { target, to } = pending;
  const kind = transitionKind(target.status, to);
  const reopening = kind === "reopen";
  const rejecting = to === "rejected";
  const selecting = to === "selected";

  const [category, setCategory] = useState<RejectionCategory | "">("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const busyRef = useRef(false);

  const errors = {
    category: rejecting && !category ? "Choose a rejection category" : null,
    reason: rejecting && reason.trim().length < 10 ? "Explain the rejection (at least 10 characters)" : null,
    note: reopening && note.trim().length < 5 ? "Explain why it is being reopened (at least 5 characters)" : null,
  };
  const invalid = Boolean(errors.category || errors.reason || errors.note);

  async function confirm() {
    setTouched(true);
    if (invalid || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const res = await submit(target, to, {
      note: note.trim() || undefined,
      override: reopening,
      rejection: rejecting ? { category: category as RejectionCategory, reason: reason.trim() } : undefined,
    });
    busyRef.current = false;
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Something went wrong.");
      return;
    }
    onDone(true);
  }

  const from = STATUS_META[target.status].label;
  const toLabel = STATUS_META[to].label;
  const title = reopening ? `Reopen ${from.toLowerCase()} application?` : rejecting ? "Reject application?" : selecting ? "Mark as selected?" : `Move to ${toLabel}?`;

  return (
    <Modal
      open
      onClose={() => !busy && onDone(false)}
      title={title}
      description={
        <>
          <span className="font-semibold text-fg">{target.candidate_name}</span> · {from} → {toLabel}
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={() => onDone(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant={rejecting ? "danger" : "primary"} loading={busy} onClick={confirm}>
            {rejecting ? "Reject application" : selecting ? "Mark as selected" : reopening ? "Reopen and move" : "Move application"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {reopening && (
          <Alert tone="warning" title="This is a closed decision">
            Reopening a {from.toLowerCase()} application is an exception. Your reason is recorded permanently in the status history.
          </Alert>
        )}
        {selecting && !reopening && (
          <p className="text-sm text-fg-muted">
            This records a final hiring decision. The candidate will see their application as <strong className="text-fg">Selected</strong>. It can only be
            reopened later with a written reason.
          </p>
        )}
        {rejecting && (
          <>
            <p className="text-sm text-fg-muted">
              The candidate will see <strong className="text-fg">Not selected</strong>. The category and explanation are internal and never shown to them.
            </p>
            <Field id="rej-category" label="Rejection category" error={touched ? errors.category : null}>
              <Select
                id="rej-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RejectionCategory)}
                aria-invalid={touched && Boolean(errors.category)}
                aria-describedby="rej-category-msg"
              >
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
            <Field id="rej-reason" label="Explanation" aside={`${reason.length}/2000`} error={touched ? errors.reason : null} hint="Be specific and factual — this is part of the hiring record.">
              <Textarea
                id="rej-reason"
                rows={3}
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                aria-invalid={touched && Boolean(errors.reason)}
                aria-describedby="rej-reason-msg"
              />
            </Field>
          </>
        )}
        <Field
          id="status-note"
          label={reopening ? "Reason for reopening" : "Note for the history"}
          aside={reopening ? undefined : "Optional"}
          error={touched ? errors.note : null}
          hint={reopening ? undefined : "Visible to HR only."}
        >
          <Textarea
            id="status-note"
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={touched && Boolean(errors.note)}
            aria-describedby="status-note-msg"
          />
        </Field>
        {error && (
          <Alert tone="danger" title="The stage wasn't changed">
            {error}
          </Alert>
        )}
      </div>
    </Modal>
  );
}
