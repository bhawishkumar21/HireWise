"use client";

import { CalendarSearch, KeyRound, Mail, PencilLine, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import { ACCOUNT_STATE_META } from "@/lib/interviews/constants";
import type { InterviewerRow } from "@/lib/interviews/queries";
import { interviewerSchema } from "@/lib/interviews/validation";
import type { Department } from "@/lib/types";
import { fieldErrorsOf } from "@/lib/validation";

type Draft = { full_name: string; email: string; designation: string; department_id: string; is_active: boolean; email_notifications: boolean; send_invite: boolean };
const EMPTY: Draft = { full_name: "", email: "", designation: "", department_id: "", is_active: true, email_notifications: true, send_invite: true };

type InviteResult = { ok: true; outcome: "invited" | "reinvited" | "linked_existing"; message: string } | { ok: false; status: number; error: string };

export function InterviewerManager({ rows, departments }: { rows: InterviewerRow[]; departments: Department[] }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [toggling, setToggling] = useState<InterviewerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState<string | null>(null);

  async function invite(r: InterviewerRow) {
    setInviting(r.interviewer_id);
    const res = await apiJson<InviteResult>("POST", `/api/interviewers/${r.interviewer_id}/invite`);
    setInviting(null);
    if (!res.ok) return toast.error("Invitation not sent", res.error);
    if (res.data.ok) toast.success(res.data.outcome === "linked_existing" ? "Login linked" : "Invitation sent", res.data.message);
    router.refresh();
  }

  async function toggleActive(r: InterviewerRow) {
    setBusy(true);
    const res = await apiJson("PATCH", `/api/interviewers/${r.interviewer_id}`, {
      full_name: r.full_name,
      email: r.email,
      designation: r.designation,
      department_id: r.department_id,
      is_active: !r.is_active,
      email_notifications: r.email_notifications ?? true,
    });
    setBusy(false);
    setToggling(null);
    if (!res.ok) return toast.error("Not changed", res.error);
    toast.success(r.is_active ? `${r.full_name} deactivated` : `${r.full_name} reactivated`);
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <p className="text-sm text-fg-muted">
          {rows.filter((r) => r.is_active).length} active of {rows.length}
        </p>
        <Button onClick={() => setEditing({ id: null, draft: EMPTY })}>
          <UserPlus className="size-4" aria-hidden /> Add interviewer
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<UsersRound />} title="No interviewers yet" description="Add the people who conduct interviews. They can then be assigned to interviews and submit feedback." />
      ) : (
        <div className="mt-4">
          <Table caption="Interviewers">
            <THead>
              <tr>
                <TH>Interviewer</TH>
                <TH>Designation</TH>
                <TH>Department</TH>
                <TH>Upcoming</TH>
                <TH>Assigned</TH>
                <TH>Feedback</TH>
                <TH>Account</TH>
                <TH>
                  <span className="sr-only">Actions</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.interviewer_id} className={r.is_active ? undefined : "opacity-60"}>
                  <TD>
                    <div className="flex min-w-48 items-center gap-3">
                      <Avatar name={r.full_name} size="sm" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate font-semibold text-fg">
                          {r.full_name} {!r.is_active && <Badge>Inactive</Badge>}
                        </p>
                        <p className="truncate text-xs text-fg-subtle">{r.email}</p>
                      </div>
                    </div>
                  </TD>
                  <TD>{r.designation || <span className="text-fg-subtle">—</span>}</TD>
                  <TD>{r.department ?? <span className="text-fg-subtle">—</span>}</TD>
                  <TD className="tabular-nums">{r.upcoming}</TD>
                  <TD className="tabular-nums">
                    {r.total_assigned}
                    <span className="text-xs text-fg-subtle"> ({r.completed} done)</span>
                  </TD>
                  <TD className="tabular-nums">{r.feedback_submitted}</TD>
                  <TD>
                    <div className="flex min-w-36 flex-col items-start gap-1" title={ACCOUNT_STATE_META[r.account_state].hint}>
                      <Badge tone={ACCOUNT_STATE_META[r.account_state].tone} icon={r.account_state === "active" ? <KeyRound className="size-3" aria-hidden /> : undefined}>
                        {ACCOUNT_STATE_META[r.account_state].label}
                      </Badge>
                      {r.account_state === "invited" && r.invited_at && <span className="text-xs text-fg-subtle">Sent {new Date(r.invited_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                      {r.account_state === "active" && <span className="text-xs text-fg-subtle">{r.last_sign_in_at ? `Last sign-in ${new Date(r.last_sign_in_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "Not signed in yet"}</span>}
                    </div>
                  </TD>
                  <TD>
                    <div className="flex items-center justify-end gap-1">
                      {r.is_active && (r.account_state === "none" || r.account_state === "invited") && (
                        <Button variant="ghost" size="sm" loading={inviting === r.interviewer_id} disabled={inviting !== null} onClick={() => invite(r)} title={r.account_state === "invited" ? "Send the invitation e-mail again" : "E-mail a link to set up their login"}>
                          <Mail className="size-4" aria-hidden /> {r.account_state === "invited" ? "Resend" : "Invite"}
                        </Button>
                      )}
                      <Link href={`/hr/interviews?show=all&interviewer=${r.interviewer_id}`} className="inline-flex size-8 items-center justify-center rounded-md text-fg-subtle hover:bg-subtle hover:text-fg" title="Interview history" aria-label={`Interview history for ${r.full_name}`}>
                        <CalendarSearch className="size-4" aria-hidden />
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setEditing({
                            id: r.interviewer_id,
                            draft: { full_name: r.full_name, email: r.email, designation: r.designation, department_id: r.department_id ? String(r.department_id) : "", is_active: r.is_active, email_notifications: r.email_notifications ?? true, send_invite: false },
                          })
                        }
                        aria-label={`Edit ${r.full_name}`}
                      >
                        <PencilLine className="size-4" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setToggling(r)}>
                        {r.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}

      {editing && <InterviewerDialog key={editing.id ?? "new"} id={editing.id} initial={editing.draft} departments={departments} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(toggling)}
        title={toggling?.is_active ? `Deactivate ${toggling.full_name}?` : `Reactivate ${toggling?.full_name}?`}
        description={
          toggling?.is_active
            ? `They lose access to the interviewer workspace on their next page load and can no longer be assigned. Their past interviews and feedback are kept.${toggling.upcoming ? ` They are still on ${toggling.upcoming} upcoming interview${toggling.upcoming === 1 ? "" : "s"} — reassign ${toggling.upcoming === 1 ? "it" : "them"} from the interview page.` : ""}`
            : "They can be assigned to interviews and use the interviewer workspace again."
        }
        confirmLabel={toggling?.is_active ? "Deactivate" : "Reactivate"}
        tone={toggling?.is_active ? "danger" : "default"}
        loading={busy}
        onConfirm={() => toggling && toggleActive(toggling)}
        onCancel={() => setToggling(null)}
      />
    </>
  );
}

function InterviewerDialog({ id, initial, departments, onClose }: { id: string | null; initial: Draft; departments: Department[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState<Draft>(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailChanged = id !== null && d.email.trim().toLowerCase() !== initial.email;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const payload = { ...d, department_id: d.department_id ? Number(d.department_id) : null, send_invite: id === null && d.send_invite };
    const parsed = interviewerSchema.safeParse(payload);
    if (!parsed.success) return setErrors(Object.fromEntries(Object.entries(fieldErrorsOf(parsed.error)).map(([k, v]) => [k, v?.[0]])));
    setBusy(true);
    const res = id ? await apiJson<{ invite?: null }>("PATCH", `/api/interviewers/${id}`, parsed.data) : await apiJson<{ invite: InviteResult | null }>("POST", "/api/interviewers", parsed.data);
    setBusy(false);
    if (!res.ok) {
      setErrors(res.fieldErrors);
      setFormError(res.error);
      return;
    }
    const inv = res.data.invite;
    if (id) toast.success("Interviewer updated");
    else if (!inv) toast.success("Interviewer added", "Send an invitation when they need a login.");
    else if (inv.ok) toast.success("Interviewer added", inv.message);
    else toast.error("Interviewer added, but the invitation was not sent", `${inv.error} Use “Invite” in the list to try again.`);
    onClose();
    router.refresh();
  }

  const upd = (k: keyof Draft, v: string | boolean) => {
    setD((p) => ({ ...p, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={id ? "Edit interviewer" : "Add interviewer"}
      description="Interviewers see only the interviews they are assigned to."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="interviewer-form" loading={busy}>
            {id ? "Save" : "Add interviewer"}
          </Button>
        </>
      }
    >
      <form id="interviewer-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field id="iv-name" label="Full name" error={errors.full_name}>
          <Input id="iv-name" value={d.full_name} maxLength={120} onChange={(e) => upd("full_name", e.target.value)} aria-invalid={Boolean(errors.full_name) || undefined} aria-describedby="iv-name-msg" />
        </Field>
        <Field id="iv-email" label="Work email" error={errors.email} hint="Their login and interview e-mails use this address.">
          <Input id="iv-email" type="email" value={d.email} maxLength={254} onChange={(e) => upd("email", e.target.value)} aria-invalid={Boolean(errors.email) || undefined} aria-describedby="iv-email-msg" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="iv-designation" label="Designation" aside="Optional" error={errors.designation}>
            <Input id="iv-designation" value={d.designation} maxLength={120} placeholder="e.g. Senior Engineer" onChange={(e) => upd("designation", e.target.value)} />
          </Field>
          <Field id="iv-dept" label="Department" aside="Optional" error={errors.department_id}>
            <Select id="iv-dept" value={d.department_id} onChange={(e) => upd("department_id", e.target.value)}>
              <option value="">No department</option>
              {departments.map((dep) => (
                <option key={dep.department_id} value={dep.department_id}>
                  {dep.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Checkbox label="Active (can be assigned to interviews and use the interviewer workspace)" checked={d.is_active} onChange={(e) => upd("is_active", e.target.checked)} />
        {id === null && d.is_active && <Checkbox label="E-mail an invitation so they can set up their login now" checked={d.send_invite} onChange={(e) => upd("send_invite", e.target.checked)} />}
        <Checkbox label="Send this interviewer e-mails when their interviews are scheduled or rescheduled" checked={d.email_notifications} onChange={(e) => upd("email_notifications", e.target.checked)} />
        {emailChanged && <Alert tone="warning">Changing the email unlinks the current login. Send a new invitation to the new address afterwards.</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
      </form>
    </Modal>
  );
}
