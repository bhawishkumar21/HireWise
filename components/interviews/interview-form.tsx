"use client";

import { Building2, CalendarClock, Search, TriangleAlert, UserRound, Video, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-cards";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import { ROUND_PRESETS, type InterviewType } from "@/lib/interviews/constants";
import type { Conflict } from "@/lib/interviews/mutations";
import type { InterviewerOption, SchedulableApplication } from "@/lib/interviews/queries";
import { formatDateIn, formatTimeRange, isPast, isTimeOfDay, zonedToUtc } from "@/lib/interviews/time";
import { scheduleInterviewSchema, updateInterviewSchema } from "@/lib/interviews/validation";
import { useHydrated } from "@/lib/use-hydrated";
import { fieldErrorsOf } from "@/lib/validation";

export interface InterviewFormValues {
  application_id: string;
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
  interviewId?: string;
  /** Create: applications that can be scheduled. Edit: the interview's own application only. */
  applications: SchedulableApplication[];
  interviewers: InterviewerOption[];
  initial: InterviewFormValues;
  timezones: string[];
  cancelHref: string;
}

type Errors = Record<string, string | undefined>;
const CUSTOM = "__custom__";

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function InterviewForm({ mode, interviewId, applications, interviewers, initial, timezones, cancelHref }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<InterviewFormValues>(initial);
  const [roundChoice, setRoundChoice] = useState<string>((ROUND_PRESETS as readonly string[]).includes(initial.round_name) ? initial.round_name : CUSTOM);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [checking, setChecking] = useState(false);
  const [allowConflicts, setAllowConflicts] = useState(false);
  const [appQuery, setAppQuery] = useState("");
  const [panelQuery, setPanelQuery] = useState("");
  const requestId = useRef(0);

  const set = <K extends keyof InterviewFormValues>(key: K, value: InterviewFormValues[K]) => {
    setV((p) => ({ ...p, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const selectedApp = applications.find((a) => a.application_id === v.application_id) ?? null;
  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    const list = q ? applications.filter((a) => `${a.candidate_name} ${a.candidate_email} ${a.job_title}`.toLowerCase().includes(q)) : applications;
    return selectedApp && !list.includes(selectedApp) ? [selectedApp, ...list] : list;
  }, [appQuery, applications, selectedApp]);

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

  // Live conflict check (debounced). Stale responses are ignored.
  const checkKey = JSON.stringify([v.application_id, v.date, v.start_time, v.end_time, v.timezone, [...v.interviewer_ids].sort()]);
  useEffect(() => {
    const ready = v.date && isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time > v.start_time && v.interviewer_ids.length > 0;
    const id = ++requestId.current;
    const timer = window.setTimeout(async () => {
      if (!ready) {
        setConflicts([]);
        return;
      }
      setChecking(true);
      const res = await apiJson<{ conflicts: Conflict[] }>("POST", "/api/interviews/conflicts", {
        application_id: v.application_id || undefined,
        exclude_interview_id: interviewId,
        date: v.date,
        start_time: v.start_time,
        end_time: v.end_time,
        timezone: v.timezone,
        interviewer_ids: v.interviewer_ids,
      });
      if (id !== requestId.current) return;
      setChecking(false);
      setConflicts(res.ok ? res.data.conflicts : []);
      if (res.ok && res.data.conflicts.length === 0) setAllowConflicts(false);
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey, interviewId]);

  function onStartChange(next: string) {
    // Keep the current duration when the start time moves.
    if (isTimeOfDay(next) && isTimeOfDay(v.start_time) && isTimeOfDay(v.end_time) && v.end_time > v.start_time) {
      const end = toMinutes(next) + (toMinutes(v.end_time) - toMinutes(v.start_time));
      setV((p) => ({ ...p, start_time: next, end_time: end < 24 * 60 ? fromMinutes(end) : p.end_time }));
    } else {
      set("start_time", next);
    }
    setErrors((e) => ({ ...e, start_time: undefined, end_time: undefined }));
  }

  function togglePanel(id: string) {
    set("interviewer_ids", v.interviewer_ids.includes(id) ? v.interviewer_ids.filter((x) => x !== id) : [...v.interviewer_ids, id]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const payload = { ...v, reason, allow_conflicts: allowConflicts };
    const parsed = mode === "create" ? scheduleInterviewSchema.safeParse(payload) : updateInterviewSchema.safeParse(payload);
    const next: Errors = parsed.success ? {} : Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, m]) => [k, m?.[0]]));
    const start = zonedToUtc(v.date, v.start_time, v.timezone);
    const timeChanged = mode === "create" || v.date !== initial.date || v.start_time !== initial.start_time || v.timezone !== initial.timezone;
    if (start && timeChanged && isPast(start.toISOString())) next.date = "Choose a date and time in the future";
    if (changedLogistics && reason.trim().length < 5) next.reason = "Explain why the interview is being rescheduled (at least 5 characters)";
    if (conflicts.length > 0 && !allowConflicts) next.conflicts = "Resolve the conflicts below, or confirm that you want to keep this time.";
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(next.conflicts ?? "Please fix the highlighted fields.");
      return;
    }

    setBusy(true);
    const res =
      mode === "create"
        ? await apiJson<{ interview_id: string }>("POST", "/api/interviews", payload)
        : await apiJson<{ interview_id: string; action: string }>("PATCH", `/api/interviews/${interviewId}`, payload);
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      if (res.status === 409) {
        // The server found conflicts the live check didn't (someone booked meanwhile).
        const body = await refetchConflicts();
        if (body.length) setConflicts(body);
      }
      return;
    }
    toast.success(mode === "create" ? "Interview scheduled" : "Interview updated", "Saved to the interview history.");
    router.push(`/hr/interviews/${res.data.interview_id}`);
    router.refresh();
  }

  async function refetchConflicts(): Promise<Conflict[]> {
    const res = await apiJson<{ conflicts: Conflict[] }>("POST", "/api/interviews/conflicts", {
      application_id: v.application_id || undefined,
      exclude_interview_id: interviewId,
      date: v.date,
      start_time: v.start_time,
      end_time: v.end_time,
      timezone: v.timezone,
      interviewer_ids: v.interviewer_ids,
    });
    return res.ok ? res.data.conflicts : [];
  }

  const panel = interviewers.filter((i) => `${i.full_name} ${i.designation} ${i.department ?? ""}`.toLowerCase().includes(panelQuery.trim().toLowerCase()));
  const selectedPanel = interviewers.filter((i) => v.interviewer_ids.includes(i.interviewer_id));
  // Assigned people who were deactivated since stay visible so they can be removed.
  const missing = v.interviewer_ids.filter((id) => !interviewers.some((i) => i.interviewer_id === id));

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {/* 1. Application */}
        <Card as="section" aria-labelledby="sec-app">
          <CardHeader title={<span id="sec-app">Candidate &amp; application</span>} description="Interviews are linked to an application from the recruitment pipeline." />
          <CardBody className="flex flex-col gap-4">
            {mode === "create" ? (
              <>
                {applications.length === 0 ? (
                  <Alert tone="warning" title="No applications can be scheduled">
                    Shortlist an application in the pipeline first. Only shortlisted applications, or ones already in the interview stage, can be scheduled.
                  </Alert>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
                      <input
                        type="search"
                        value={appQuery}
                        onChange={(e) => setAppQuery(e.target.value)}
                        placeholder="Search by candidate, email or job…"
                        aria-label="Search applications"
                        className="control h-10 pl-9"
                      />
                    </div>
                    <Field id="application_id" label="Application" error={errors.application_id} hint={`${applications.length} application${applications.length === 1 ? "" : "s"} can be scheduled`}>
                      <Select
                        id="application_id"
                        value={v.application_id}
                        onChange={(e) => set("application_id", e.target.value)}
                        aria-invalid={Boolean(errors.application_id) || undefined}
                        aria-describedby="application_id-msg"
                      >
                        <option value="">Choose an application…</option>
                        {filteredApps.map((a) => (
                          <option key={a.application_id} value={a.application_id}>
                            {a.candidate_name} — {a.job_title}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </>
                )}
              </>
            ) : null}
            {selectedApp ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-subtle/50 px-4 py-3">
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
                  <UserRound className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">{selectedApp.candidate_name}</p>
                  <p className="truncate text-xs text-fg-muted">
                    {selectedApp.job_title} · {selectedApp.department} · {selectedApp.candidate_email}
                  </p>
                </div>
                <StatusBadge status={selectedApp.status} />
              </div>
            ) : null}
          </CardBody>
        </Card>

        {/* 2. Round & schedule */}
        <Card as="section" aria-labelledby="sec-when">
          <CardHeader title={<span id="sec-when">Round &amp; schedule</span>} description="Times are entered in the selected time zone and stored in UTC." />
          <CardBody className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="round" label="Interview round" error={roundChoice !== CUSTOM ? errors.round_name : undefined}>
                <Select
                  id="round"
                  value={roundChoice}
                  onChange={(e) => {
                    setRoundChoice(e.target.value);
                    if (e.target.value !== CUSTOM) set("round_name", e.target.value);
                    else set("round_name", "");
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
                  <Input id="round_name" value={v.round_name} maxLength={80} placeholder="e.g. Case Study Interview" onChange={(e) => set("round_name", e.target.value)} aria-invalid={Boolean(errors.round_name) || undefined} aria-describedby="round_name-msg" />
                </Field>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field id="date" label="Date" error={errors.date} className="lg:col-span-1">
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
          <CardHeader title={<span id="sec-format">Format &amp; location</span>} />
          <CardBody className="flex flex-col gap-5">
            <RadioCards<InterviewType>
              name="interview_type"
              legend="Interview type"
              columns={2}
              value={v.interview_type}
              onChange={(t) => set("interview_type", t)}
              options={[
                { value: "online", label: "Online interview", description: "Video call with a meeting link", icon: <Video className="size-4" aria-hidden /> },
                { value: "onsite", label: "On-site interview", description: "At one of your offices", icon: <Building2 className="size-4" aria-hidden /> },
              ]}
              error={errors.interview_type}
            />
            {v.interview_type === "online" ? (
              <Field id="meeting_link" label="Meeting link" error={errors.meeting_link} hint="Shared with the candidate and the interviewers.">
                <Input id="meeting_link" type="url" inputMode="url" placeholder="https://meet.google.com/…" value={v.meeting_link} maxLength={500} onChange={(e) => set("meeting_link", e.target.value)} aria-invalid={Boolean(errors.meeting_link) || undefined} aria-describedby="meeting_link-msg" />
              </Field>
            ) : (
              <Field id="location" label="Office location" error={errors.location} hint="Address, floor or room — shared with the candidate and the interviewers.">
                <Input id="location" placeholder="e.g. 3rd floor, Arfa Tower, Lahore" value={v.location} maxLength={300} onChange={(e) => set("location", e.target.value)} aria-invalid={Boolean(errors.location) || undefined} aria-describedby="location-msg" />
              </Field>
            )}
            <Field id="instructions" label="Instructions for the candidate and interviewers" aside="Optional" error={errors.instructions} hint={v.interview_type === "onsite" ? "e.g. bring photo ID, ask for the HR desk at reception." : "e.g. test your camera, have your portfolio ready."}>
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
          <CardHeader title={<span id="sec-panel">Interviewers</span>} description="Assign one or more people." />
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
          {mode === "edit" && changedLogistics && (
            <CardBody className="pb-0">
              <Field id="reason" label="Reason for rescheduling" error={errors.reason} hint="Recorded in the interview history with the previous schedule.">
                <Textarea id="reason" rows={2} maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} aria-invalid={Boolean(errors.reason) || undefined} aria-describedby="reason-msg" />
              </Field>
            </CardBody>
          )}
          {formError && (
            <CardBody className="pb-0">
              <Alert tone="danger" title={mode === "create" ? "The interview wasn't scheduled" : "The changes weren't saved"}>
                {formError}
              </Alert>
            </CardBody>
          )}
          <CardFooter className={cn("border-t-0", (formError || (mode === "edit" && changedLogistics)) && "pt-4")}>
            <ButtonLink href={cancelHref} variant="ghost">
              Cancel
            </ButtonLink>
            <Button type="submit" loading={busy} disabled={mode === "create" && applications.length === 0}>
              <CalendarClock className="size-4" aria-hidden />
              {mode === "create" ? "Schedule interview" : changedLogistics ? "Reschedule interview" : "Save changes"}
            </Button>
          </CardFooter>
        </Card>
      </aside>
    </form>
  );
}

export function WhenPreview({ date, start, end, tz }: { date: string; start: string; end: string; tz: string }) {
  const s = zonedToUtc(date, start, tz)!.toISOString();
  const e = zonedToUtc(date, end, tz)?.toISOString() ?? s;
  // The viewer's own zone is only known in the browser.
  const hydrated = useHydrated();
  const viewer = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;
  return (
    <p className="rounded-lg bg-subtle/70 px-3 py-2 text-xs text-fg-muted">
      <span className="font-semibold text-fg">{formatDateIn(s, tz)}</span> · {formatTimeRange(s, e, tz)}
      {viewer && viewer !== tz && <span> · your time: {formatTimeRange(s, e, viewer)}</span>}
    </p>
  );
}

export function ConflictPanel({ conflicts, checking, allow, onAllow, highlight }: { conflicts: Conflict[]; checking: boolean; allow: boolean; onAllow: (v: boolean) => void; highlight: boolean }) {
  if (conflicts.length === 0) {
    return (
      <p className="flex items-center gap-2 px-1 text-xs text-fg-subtle" aria-live="polite">
        {checking ? "Checking interviewer availability…" : "No scheduling conflicts for the selected interviewers."}
      </p>
    );
  }
  return (
    <Card as="section" aria-label="Scheduling conflicts" className={cn("border-warning/40", highlight && "ring-2 ring-warning/40")}>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <TriangleAlert className="size-4 text-warning" aria-hidden /> {conflicts.length} scheduling conflict{conflicts.length === 1 ? "" : "s"}
          </span>
        }
        description="Change the time or the interviewers to resolve them."
      />
      <CardBody className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2" aria-live="polite">
          {conflicts.map((c, i) => (
            <li key={`${c.interview_id}-${c.interviewer_id ?? "candidate"}-${i}`} className="rounded-lg border border-line px-3 py-2 text-xs">
              <p className="font-semibold text-fg">
                {c.kind === "candidate" ? (
                  <Badge tone="warning">Candidate</Badge>
                ) : (
                  c.interviewer_name
                )}{" "}
                <span className="font-normal text-fg-muted">is already booked</span>
              </p>
              <p className="mt-0.5 text-fg-muted">
                {c.round_name} · {c.candidate_name} ({c.job_title})
              </p>
              <p className="text-fg-subtle">
                {formatDateIn(c.starts_at, c.timezone)} · {formatTimeRange(c.starts_at, c.ends_at, c.timezone)}
              </p>
            </li>
          ))}
        </ul>
        <Checkbox label="Keep this time anyway (recorded in the history)" checked={allow} onChange={(e) => onAllow(e.target.checked)} />
      </CardBody>
    </Card>
  );
}
