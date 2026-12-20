"use client";

import { Building2, CalendarClock, TriangleAlert, Users, Video, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import { ROUND_PRESETS, type InterviewType } from "@/lib/interviews/constants";
import type { Conflict } from "@/lib/interviews/mutations";
import type { InterviewerOption, SchedulableApplication } from "@/lib/interviews/queries";
import { isPast, isTimeOfDay, zonedToUtc } from "@/lib/interviews/time";
import { scheduleGroupInterviewSchema, updateGroupInterviewSchema } from "@/lib/interviews/validation";
import { fieldErrorsOf } from "@/lib/validation";
import { ConflictPanel, WhenPreview } from "./interview-form";

/*
 * Group interview: ONE session (one time, one shared meeting link, one panel)
 * for several shortlisted candidates of the same job. Each candidate still
 * gets their own interview record, pipeline update, invitation and feedback.
 */

export interface GroupInterviewFormValues {
  job_id: string;
  application_ids: string[];
  round_name: string;
  interview_type: InterviewType;
  date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  meeting_link: string;
  location: string;
  instructions: string;
  hr_notes: string;
  interviewer_ids: string[];
}

interface Props {
  mode: "create" | "edit";
  sessionId?: string;
  /** Create: every schedulable application (grouped by job here). Edit: the session's scheduled participants. */
  applications: SchedulableApplication[];
  interviewers: InterviewerOption[];
  initial: GroupInterviewFormValues;
  timezones: string[];
  cancelHref: string;
}

type Errors = Record<string, string | undefined>;
const CUSTOM = "__custom__";
const MAX_CANDIDATES = 20;

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function GroupInterviewForm({ mode, sessionId, applications, interviewers, initial, timezones, cancelHref }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<GroupInterviewFormValues>(initial);
  const [roundChoice, setRoundChoice] = useState<string>((ROUND_PRESETS as readonly string[]).includes(initial.round_name) ? initial.round_name : CUSTOM);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [checking, setChecking] = useState(false);
  const [allowConflicts, setAllowConflicts] = useState(false);
  const [panelQuery, setPanelQuery] = useState("");
  const requestId = useRef(0);

  const set = <K extends keyof GroupInterviewFormValues>(key: K, value: GroupInterviewFormValues[K]) => {
    setV((p) => ({ ...p, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Jobs that have at least one schedulable application.
  const jobs = useMemo(() => {
    const m = new Map<string, { job_id: string; job_title: string; department: string; count: number }>();
    for (const a of applications) {
      const j = m.get(a.job_id) ?? { job_id: a.job_id, job_title: a.job_title, department: a.department, count: 0 };
      j.count += 1;
      m.set(a.job_id, j);
    }
    return [...m.values()].sort((a, b) => a.job_title.localeCompare(b.job_title));
  }, [applications]);
  const candidates = applications.filter((a) => a.job_id === v.job_id);
  const selectedApps = candidates.filter((a) => v.application_ids.includes(a.application_id));

  const changedLogistics =
    mode === "edit" &&
    (v.date !== initial.date ||
      v.start_time !== initial.start_time ||
      v.end_time !== initial.end_time ||
      v.timezone !== initial.timezone ||
      v.interview_type !== initial.interview_type ||
      (v.interview_type === "online" && v.meeting_link.trim() !== initial.meeting_link) ||
      (v.interview_type === "onsite" && v.location.trim() !== initial.location) ||
      [...v.interviewer_ids].sort().join() !== [...initial.interviewer_ids].sort().join());

  // Live conflict check for the panel and every selected candidate (debounced; stale answers ignored).
  const checkKey = JSON.stringify([[...v.application_ids].sort(), v.date, v.start_time, v.end_time, v.timezone, [...v.interviewer_ids].sort()]);
  useEffect(() => {
    const ready = v.date && isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time > v.start_time && (v.interviewer_ids.length > 0 || v.application_ids.length > 0);
    const id = ++requestId.current;
    const timer = window.setTimeout(async () => {
      if (!ready) {
        setConflicts([]);
        return;
      }
      setChecking(true);
      const res = await apiJson<{ conflicts: Conflict[] }>("POST", "/api/interview-sessions/conflicts", conflictBody());
      if (id !== requestId.current) return;
      setChecking(false);
      setConflicts(res.ok ? res.data.conflicts : []);
      if (res.ok && res.data.conflicts.length === 0) setAllowConflicts(false);
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey, sessionId]);

  function conflictBody() {
    return {
      application_ids: v.application_ids,
      exclude_session_id: sessionId,
      date: v.date,
      start_time: v.start_time,
      end_time: v.end_time,
      timezone: v.timezone,
      interviewer_ids: v.interviewer_ids,
    };
  }

  function onStartChange(next: string) {
    if (isTimeOfDay(next) && isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time > v.start_time) {
      const end = toMinutes(next) + (toMinutes(v.end_time) - toMinutes(v.start_time));
      setV((p) => ({ ...p, start_time: next, end_time: end < 24 * 60 ? fromMinutes(end) : p.end_time }));
    } else {
      set("start_time", next);
    }
    setErrors((e) => ({ ...e, start_time: undefined, end_time: undefined }));
  }

  function toggleCandidate(id: string) {
    set("application_ids", v.application_ids.includes(id) ? v.application_ids.filter((x) => x !== id) : [...v.application_ids, id]);
  }

  function togglePanel(id: string) {
    set("interviewer_ids", v.interviewer_ids.includes(id) ? v.interviewer_ids.filter((x) => x !== id) : [...v.interviewer_ids, id]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const payload = { ...v, reason, allow_conflicts: allowConflicts };
    const parsed = mode === "create" ? scheduleGroupInterviewSchema.safeParse(payload) : updateGroupInterviewSchema.safeParse(payload);
    const next: Errors = parsed.success ? {} : Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, m]) => [k, m?.[0]]));
    const start = zonedToUtc(v.date, v.start_time, v.timezone);
    const timeChanged = mode === "create" || v.date !== initial.date || v.start_time !== initial.start_time || v.timezone !== initial.timezone;
    if (start && timeChanged && isPast(start.toISOString())) next.date = "Choose a date and time in the future";
    if (changedLogistics && reason.trim().length < 5) next.reason = "Explain why the group interview is being rescheduled (at least 5 characters)";
    if (conflicts.length > 0 && !allowConflicts) next.conflicts = "Resolve the conflicts below, or confirm that you want to keep this time.";
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(next.conflicts ?? "Please fix the highlighted fields.");
      return;
    }

    setBusy(true);
    const res =
      mode === "create"
        ? await apiJson<{ session_id: string; participants: number }>("POST", "/api/interview-sessions", payload)
        : await apiJson<{ session_id: string; action: string; participants: number }>("PATCH", `/api/interview-sessions/${sessionId}`, payload);
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      if (res.status === 409) {
        const fresh = await apiJson<{ conflicts: Conflict[] }>("POST", "/api/interview-sessions/conflicts", conflictBody());
        if (fresh.ok && fresh.data.conflicts.length) setConflicts(fresh.data.conflicts);
      }
      return;
    }
    toast.success(
      mode === "create" ? "Group interview scheduled" : "Group interview updated",
      mode === "create" ? `${res.data.participants} candidates invited to one shared session.` : "Saved to every candidate's interview history.",
    );
    router.push(`/hr/interviews/sessions/${res.data.session_id}`);
    router.refresh();
  }

  const panel = interviewers.filter((i) => `${i.full_name} ${i.designation} ${i.department ?? ""}`.toLowerCase().includes(panelQuery.trim().toLowerCase()));
  const selectedPanel = interviewers.filter((i) => v.interviewer_ids.includes(i.interviewer_id));
  const missing = v.interviewer_ids.filter((id) => !interviewers.some((i) => i.interviewer_id === id));
  const allSelected = candidates.length > 0 && candidates.every((a) => v.application_ids.includes(a.application_id));

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {/* 1. Job & candidates */}
        <Card as="section" aria-labelledby="sec-group">
          <CardHeader
            title={<span id="sec-group">Job &amp; candidates</span>}
            description={mode === "create" ? "Choose one job, then the shortlisted candidates who will join the same session." : "Candidates still scheduled in this session. Each keeps their own application, feedback and decision."}
          />
          <CardBody className="flex flex-col gap-4">
            {mode === "create" ? (
              jobs.length === 0 ? (
                <Alert tone="warning" title="No applications can be scheduled">
                  Shortlist applications in the pipeline first. Only shortlisted applications, or ones already in the interview stage, can be scheduled.
                </Alert>
              ) : (
                <>
                  <Field id="job_id" label="Job" error={errors.job_id}>
                    <Select
                      id="job_id"
                      value={v.job_id}
                      onChange={(e) => {
                        setV((p) => ({ ...p, job_id: e.target.value, application_ids: [] }));
                        setErrors((x) => ({ ...x, job_id: undefined, application_ids: undefined }));
                      }}
                      aria-invalid={Boolean(errors.job_id) || undefined}
                      aria-describedby="job_id-msg"
                    >
                      <option value="">Choose a job…</option>
                      {jobs.map((j) => (
                        <option key={j.job_id} value={j.job_id}>
                          {j.job_title} — {j.count} candidate{j.count === 1 ? "" : "s"} can be scheduled
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {v.job_id && (
                    <fieldset aria-describedby="application_ids-msg" className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <legend className="text-sm font-semibold text-fg">
                          Candidates <span className="font-normal text-fg-muted">· {v.application_ids.length} selected</span>
                        </legend>
                        {candidates.length > 1 && candidates.length <= MAX_CANDIDATES && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => set("application_ids", allSelected ? [] : candidates.map((a) => a.application_id))}>
                            {allSelected ? "Clear selection" : "Select all"}
                          </Button>
                        )}
                      </div>
                      {candidates.length < 2 && (
                        <Alert tone="info">Only one candidate for this job can be scheduled right now. A group interview needs at least two — schedule a regular interview instead.</Alert>
                      )}
                      <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto rounded-xl border border-line p-1">
                        {candidates.map((a) => {
                          const on = v.application_ids.includes(a.application_id);
                          const busyHere = conflicts.some((c) => c.kind === "candidate" && c.candidate_name === a.candidate_name);
                          return (
                            <li key={a.application_id}>
                              <label className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-subtle", on && "bg-brand-soft/60")}>
                                <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" checked={on} onChange={() => toggleCandidate(a.application_id)} />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                                    <span className="truncate">{a.candidate_name}</span>
                                    {busyHere && on && <TriangleAlert className="size-3.5 shrink-0 text-warning" aria-label="Has a conflict" />}
                                  </span>
                                  <span className="block truncate text-xs text-fg-subtle">{a.candidate_email}</span>
                                </span>
                                <StatusBadge status={a.status} />
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      {errors.application_ids && (
                        <p id="application_ids-msg" className="text-xs font-medium text-danger-ink" role="alert">
                          {errors.application_ids}
                        </p>
                      )}
                    </fieldset>
                  )}
                </>
              )
            ) : (
              <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                {applications.map((a) => (
                  <li key={a.application_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-fg">{a.candidate_name}</p>
                      <p className="truncate text-xs text-fg-subtle">{a.candidate_email}</p>
                    </div>
                    <StatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            )}
            {mode === "edit" && <p className="text-xs text-fg-subtle">To take one candidate out of the session, cancel their interview from their own interview page; the others stay scheduled.</p>}
          </CardBody>
        </Card>

        {/* 2. Round & schedule */}
        <Card as="section" aria-labelledby="sec-when">
          <CardHeader title={<span id="sec-when">Round &amp; schedule</span>} description="One date, time and duration for the whole group. Times are entered in the selected time zone and stored in UTC." />
          <CardBody className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="round" label="Interview round" error={roundChoice !== CUSTOM ? errors.round_name : undefined}>
                <Select
                  id="round"
                  value={roundChoice}
                  onChange={(e) => {
                    setRoundChoice(e.target.value);
                    set("round_name", e.target.value !== CUSTOM ? e.target.value : "");
                  }}
                >
                  {ROUND_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  <option value={CUSTOM}>Another round…</option>
                </Select>
              </Field>
              {roundChoice === CUSTOM && (
                <Field id="round_name" label="Round name" error={errors.round_name}>
                  <Input id="round_name" value={v.round_name} maxLength={80} placeholder="e.g. Group Case Discussion" onChange={(e) => set("round_name", e.target.value)} aria-invalid={Boolean(errors.round_name) || undefined} aria-describedby="round_name-msg" />
                </Field>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field id="date" label="Date" error={errors.date}>
                <Input id="date" type="date" value={v.date} onChange={(e) => set("date", e.target.value)} aria-invalid={Boolean(errors.date) || undefined} aria-describedby="date-msg" />
              </Field>
              <Field id="start_time" label="Start time" error={errors.start_time}>
                <Input id="start_time" type="time" step={300} value={v.start_time} onChange={(e) => onStartChange(e.target.value)} aria-invalid={Boolean(errors.start_time) || undefined} aria-describedby="start_time-msg" />
              </Field>
              <Field id="end_time" label="End time" error={errors.end_time}>
                <Input id="end_time" type="time" step={300} value={v.end_time} onChange={(e) => set("end_time", e.target.value)} aria-invalid={Boolean(errors.end_time) || undefined} aria-describedby="end_time-msg" />
              </Field>
              <Field id="timezone" label="Time zone" error={errors.timezone}>
                <Select id="timezone" value={v.timezone} onChange={(e) => set("timezone", e.target.value)}>
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {v.date && isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time > v.start_time && zonedToUtc(v.date, v.start_time, v.timezone) && (
              <WhenPreview date={v.date} start={v.start_time} end={v.end_time} tz={v.timezone} />
            )}
          </CardBody>
        </Card>

        {/* 3. Format */}
        <Card as="section" aria-labelledby="sec-format">
          <CardHeader title={<span id="sec-format">Format &amp; meeting link</span>} />
          <CardBody className="flex flex-col gap-5">
            <RadioCards<InterviewType>
              name="interview_type"
              legend="Interview type"
              columns={2}
              value={v.interview_type}
              onChange={(t) => set("interview_type", t)}
              options={[
                { value: "online", label: "Online interview", description: "One shared Google Meet or Zoom link", icon: <Video className="size-4" aria-hidden /> },
                { value: "onsite", label: "On-site interview", description: "Everyone meets at one office", icon: <Building2 className="size-4" aria-hidden /> },
              ]}
              error={errors.interview_type}
            />
            {v.interview_type === "online" ? (
              <Field id="meeting_link" label="Shared meeting link" error={errors.meeting_link} hint="The same link is sent to every candidate in their own invitation, and to the interviewers.">
                <Input id="meeting_link" type="url" inputMode="url" placeholder="https://meet.google.com/… or https://zoom.us/j/…" value={v.meeting_link} maxLength={500} onChange={(e) => set("meeting_link", e.target.value)} aria-invalid={Boolean(errors.meeting_link) || undefined} aria-describedby="meeting_link-msg" />
              </Field>
            ) : (
              <Field id="location" label="Office location" error={errors.location} hint="Shared with every candidate and the interviewers.">
                <Input id="location" placeholder="e.g. 3rd floor, Arfa Tower, Lahore" value={v.location} maxLength={300} onChange={(e) => set("location", e.target.value)} aria-invalid={Boolean(errors.location) || undefined} aria-describedby="location-msg" />
              </Field>
            )}
            <Field id="instructions" label="Instructions for the candidates and interviewers" aside="Optional" error={errors.instructions} hint="e.g. join five minutes early, keep your camera on.">
              <Textarea id="instructions" rows={3} maxLength={4000} value={v.instructions} onChange={(e) => set("instructions", e.target.value)} />
            </Field>
            <Field id="hr_notes" label="Internal HR notes" aside="HR only" error={errors.hr_notes} hint="Never shown to candidates or interviewers.">
              <Textarea id="hr_notes" rows={2} maxLength={4000} value={v.hr_notes} onChange={(e) => set("hr_notes", e.target.value)} />
            </Field>
          </CardBody>
        </Card>
      </div>

      {/* Sidebar: panel, conflicts, submit */}
      <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
        <Card as="section" aria-labelledby="sec-panel">
          <CardHeader title={<span id="sec-panel">Interviewers</span>} description="One panel for the whole session." />
          <CardBody className="flex flex-col gap-3">
            {(selectedPanel.length > 0 || missing.length > 0) && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Selected interviewers">
                {selectedPanel.map((i) => (
                  <li key={i.interviewer_id}>
                    <button type="button" onClick={() => togglePanel(i.interviewer_id)} className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-brand-soft py-0.5 pr-1.5 pl-2.5 text-xs font-semibold text-brand-ink hover:border-brand/50" aria-label={`Remove ${i.full_name}`}>
                      {i.full_name} <X className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
                {missing.map((id) => (
                  <li key={id}>
                    <button type="button" onClick={() => togglePanel(id)} className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-soft py-0.5 pr-1.5 pl-2.5 text-xs font-semibold text-warning-ink" aria-label="Remove inactive interviewer">
                      Inactive interviewer <X className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {interviewers.length === 0 ? (
              <Alert tone="warning" title="No active interviewers">
                Add interviewers under Interviews → Interviewers first.
              </Alert>
            ) : (
              <>
                {interviewers.length > 6 && (
                  <input type="search" value={panelQuery} onChange={(e) => setPanelQuery(e.target.value)} placeholder="Filter interviewers…" aria-label="Filter interviewers" className="control h-9 text-[0.8125rem]" />
                )}
                <fieldset aria-describedby="interviewer_ids-msg">
                  <legend className="sr-only">Interviewers</legend>
                  <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-xl border border-line p-1">
                    {panel.map((i) => {
                      const on = v.interviewer_ids.includes(i.interviewer_id);
                      const busyHere = conflicts.some((c) => c.kind === "interviewer" && c.interviewer_id === i.interviewer_id);
                      return (
                        <li key={i.interviewer_id}>
                          <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-subtle", on && "bg-brand-soft/60")}>
                            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" checked={on} onChange={() => togglePanel(i.interviewer_id)} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                                <span className="truncate">{i.full_name}</span>
                                {busyHere && on && <TriangleAlert className="size-3.5 shrink-0 text-warning" aria-label="Has a conflict" />}
                                {i.has_account === false && (
                                  <span className="shrink-0 rounded-full bg-subtle px-1.5 py-px text-[0.6875rem] font-medium text-fg-subtle" title="Invite them from Interviews → Interviewers so they can see this interview and submit feedback">
                                    No login yet
                                  </span>
                                )}
                              </span>
                              <span className="block truncate text-xs text-fg-subtle">{[i.designation, i.department].filter(Boolean).join(" · ") || i.email}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                    {panel.length === 0 && <li className="px-2.5 py-2 text-sm text-fg-subtle">No interviewers match.</li>}
                  </ul>
                </fieldset>
              </>
            )}
            {errors.interviewer_ids && (
              <p id="interviewer_ids-msg" className="text-xs font-medium text-danger-ink" role="alert">
                {errors.interviewer_ids}
              </p>
            )}
          </CardBody>
        </Card>

        <ConflictPanel conflicts={conflicts} checking={checking} allow={allowConflicts} onAllow={setAllowConflicts} highlight={Boolean(errors.conflicts)} />

        <Card as="section" aria-label="Save">
          {mode === "create" && selectedApps.length > 0 && (
            <CardBody className="pb-0">
              <p className="flex items-start gap-2 text-xs text-fg-muted">
                <Users className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" aria-hidden />
                <span>
                  <Badge tone="brand">{selectedApps.length}</Badge> candidates will each get their own invitation e-mail with the same session details.
                </span>
              </p>
            </CardBody>
          )}
          {mode === "edit" && changedLogistics && (
            <CardBody className="pb-0">
              <Field id="reason" label="Reason for rescheduling" error={errors.reason} hint="Recorded in every candidate's interview history; each candidate and interviewer is e-mailed the new details.">
                <Textarea id="reason" rows={2} maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} aria-invalid={Boolean(errors.reason) || undefined} aria-describedby="reason-msg" />
              </Field>
            </CardBody>
          )}
          {formError && (
            <CardBody className="pb-0">
              <Alert tone="danger" title={mode === "create" ? "The group interview wasn't scheduled" : "The changes weren't saved"}>
                {formError}
              </Alert>
            </CardBody>
          )}
          <CardFooter className={cn("border-t-0", (formError || (mode === "edit" && changedLogistics) || (mode === "create" && selectedApps.length > 0)) && "pt-4")}>
            <ButtonLink href={cancelHref} variant="ghost">
              Cancel
            </ButtonLink>
            <Button type="submit" loading={busy} disabled={mode === "create" && jobs.length === 0}>
              <CalendarClock className="size-4" aria-hidden />
              {mode === "create" ? "Schedule group interview" : changedLogistics ? "Reschedule group" : "Save changes"}
            </Button>
          </CardFooter>
        </Card>
      </aside>
    </form>
  );
}
