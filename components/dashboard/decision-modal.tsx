"use client";

import { CalendarX2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";
import { formatDayKey, formatTime } from "@/lib/format";
import type { ApiError, DecisionResponse, InterviewMode, InterviewSlot, ScreeningCard } from "@/lib/types";
import { INTERVIEW_MODES } from "@/lib/types";
import type { DecisionKind } from "./candidate-card";

interface DecisionModalProps {
  card: ScreeningCard;
  kind: DecisionKind;
  slots: InterviewSlot[];
  onClose: () => void;
  onDone: (result: DecisionResponse, message: string) => void;
}

/** Rendered only while open (client-side), so local-time formatting is safe here. */
export function DecisionModal({ card, kind, slots, onClose, onDone }: DecisionModalProps) {
  const [slotId, setSlotId] = useState<string | null>(null);
  const [mode, setMode] = useState<InterviewMode>("online");
  const [meetingLink, setMeetingLink] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<"schedule" | "approve" | "reject" | null>(null);

  const hasDeptMatch = slots.some((s) => s.interviewer_department === card.department);
  const [deptOnly, setDeptOnly] = useState(hasDeptMatch);

  const grouped = useMemo(() => {
    const visible = deptOnly ? slots.filter((s) => s.interviewer_department === card.department) : slots;
    const groups = new Map<string, InterviewSlot[]>();
    for (const s of visible) {
      const day = formatDayKey(s.start_time);
      groups.set(day, [...(groups.get(day) ?? []), s]);
    }
    return [...groups.entries()];
  }, [slots, deptOnly, card.department]);

  const who = card.pii?.full_name ?? card.candidate_code;

  async function submit(action: "schedule" | "approve" | "reject") {
    setError(null);
    setSubmitting(action);
    try {
      const res = await fetch("/api/decision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          application_id: card.application_id,
          decision: action === "reject" ? "reject" : "approve",
          slot_id: action === "schedule" ? slotId : null,
          mode,
          meeting_link: action === "schedule" && mode === "online" ? meetingLink : null,
          notes: notes || null,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({ error: "Request failed." }))) as ApiError;
        const fieldMsg = Object.values(body.fieldErrors ?? {}).flat().find(Boolean);
        setError(fieldMsg ? `${body.error} ${fieldMsg}` : body.error);
        return;
      }
      const result = (await res.json()) as DecisionResponse;
      const verb =
        result.status === "scheduled" ? "Interview scheduled for" : result.status === "rejected" ? "Rejected" : "Approved";
      onDone(result, `${verb} ${who}.`);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setSubmitting(null);
    }
  }

  const subtitle = (
    <>
      <strong className="font-semibold text-fg">{who}</strong> · {card.job_title} · {card.department}
    </>
  );

  if (kind === "reject") {
    return (
      <Modal
        open
        onClose={onClose}
        title="Reject application"
        description={subtitle}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" loading={submitting === "reject"} onClick={() => submit("reject")}>
              Confirm rejection
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-muted">The candidate will be notified by email.</p>
          <Field id="reject-notes" label="Internal note" aside="Optional" hint="Saved to the status audit log.">
            <Textarea
              id="reject-notes"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="resize-none"
              placeholder="e.g. Lacks required PostgreSQL experience"
            />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={card.status === "approved" ? "Schedule interview" : "Approve & schedule"}
      description={subtitle}
      footer={
        <>
          {card.status !== "approved" && (
            <Button variant="secondary" loading={submitting === "approve"} disabled={submitting !== null} onClick={() => submit("approve")}>
              Approve only
            </Button>
          )}
          <Button loading={submitting === "schedule"} disabled={!slotId || submitting !== null} onClick={() => submit("schedule")}>
            {card.status === "approved" ? "Book slot" : "Approve & book"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[0.8125rem] font-semibold text-fg">Available interviewer slots</p>
            {hasDeptMatch && (
              <Checkbox checked={deptOnly} onChange={(e) => setDeptOnly(e.target.checked)} label={`${card.department} only`} className="text-xs" />
            )}
          </div>

          {grouped.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong">
              <EmptyState
                icon={<CalendarX2 />}
                title="No open slots"
                description={
                  <>
                    Add rows to <code className="font-mono text-xs">interviewer_availability</code> to offer interview times.
                  </>
                }
                className="py-8"
              />
            </div>
          ) : (
            <div className="flex max-h-72 flex-col gap-4 overflow-y-auto pr-1" role="radiogroup" aria-label="Interview slot">
              {grouped.map(([day, daySlots]) => (
                <div key={day}>
                  <p className="mb-2 text-xs font-semibold text-fg-subtle">{day}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                    {daySlots.map((s) => {
                      const selected = s.slot_id === slotId;
                      return (
                        <button
                          key={s.slot_id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setSlotId(s.slot_id)}
                          className={cn(
                            "flex flex-col rounded-lg border px-3 py-2 text-left text-sm transition-[border-color,box-shadow,background-color]",
                            selected
                              ? "border-brand bg-brand-soft shadow-[0_0_0_3px_var(--ring)]"
                              : "border-line-strong bg-surface hover:border-brand/50",
                          )}
                        >
                          <span className="font-semibold text-fg tabular-nums">
                            {formatTime(s.start_time)} – {formatTime(s.end_time)}
                          </span>
                          <span className="truncate text-xs text-fg-muted">
                            {s.interviewer_name}
                            {s.interviewer_department ? ` · ${s.interviewer_department}` : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <Field id="mode" label="Format">
            <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value as InterviewMode)} className="capitalize">
              {INTERVIEW_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          {mode === "online" && (
            <Field id="meeting-link" label="Meeting link" aside="Optional">
              <Input
                id="meeting-link"
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/…"
              />
            </Field>
          )}
        </div>

        <Field id="approve-notes" label="Note for the audit log" aside="Optional">
          <Textarea id="approve-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className="resize-none" />
        </Field>

        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  );
}
