"use client";

import { ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

interface Props {
  userId: string;
  name: string;
  email: string;
  isSelf: boolean;
  isHr: boolean;
  isInterviewer: boolean;
  status: "active" | "deactivated" | "unconfirmed";
}

type Pending = "deactivate" | "reactivate" | "grant" | "remove" | null;

export function UserActions({ userId, name, email, isSelf, isHr, isInterviewer, status }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [fullName, setFullName] = useState(name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deactivated = status === "deactivated";
  const who = name || email;

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setNameError(null);
    setSaving(true);
    const res = await apiJson("PATCH", `/api/users/${userId}`, { full_name: fullName });
    setSaving(false);
    if (!res.ok) return setNameError(res.fieldErrors.full_name ?? res.error);
    toast.success("Name saved");
    router.refresh();
  }

  async function run() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    const res =
      pending === "deactivate" || pending === "reactivate"
        ? await apiJson("POST", `/api/users/${userId}/status`, { active: pending === "reactivate" })
        : await apiJson("POST", `/api/users/${userId}/role`, { role: pending === "grant" ? "hr" : "candidate" });
    setBusy(false);
    setPending(null);
    if (!res.ok) return setError(res.error);
    toast.success(
      { deactivate: "Account deactivated", reactivate: "Account reactivated", grant: "HR access given", remove: "HR access removed" }[pending],
    );
    router.refresh();
  }

  const dialog = {
    deactivate: {
      title: `Deactivate ${who}?`,
      description: "They won't be able to sign in until you reactivate the account. Their applications, interviews and history are kept.",
      confirm: "Deactivate account",
      tone: "danger" as const,
    },
    reactivate: { title: `Reactivate ${who}?`, description: "They'll be able to sign in again.", confirm: "Reactivate account", tone: "default" as const },
    grant: {
      title: `Give ${who} HR access?`,
      description: "They'll be able to see every candidate, change pipeline stages, schedule interviews, make hiring decisions and manage users. Only do this for people on your HR team.",
      confirm: "Give HR access",
      tone: "danger" as const,
    },
    remove: {
      title: `Remove HR access from ${who}?`,
      description: "They'll lose access to the HR workspace straight away and become a candidate account.",
      confirm: "Remove HR access",
      tone: "danger" as const,
    },
  };
  const d = pending ? dialog[pending] : null;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={saveName} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field id="full_name" label="Display name" error={nameError ?? undefined} className="flex-1">
          <Input id="full_name" value={fullName} maxLength={120} onChange={(e) => setFullName(e.target.value)} aria-invalid={!!nameError || undefined} aria-describedby="full_name-msg" />
        </Field>
        <Button type="submit" variant="secondary" loading={saving} disabled={fullName.trim() === name}>
          Save name
        </Button>
      </form>

      {error && <Alert tone="danger">{error}</Alert>}

      {isSelf ? (
        <p className="text-sm text-fg-muted">This is your account. Ask another HR team member to change its access or status.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {!isInterviewer && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-fg">Access</p>
                <p className="text-sm text-fg-muted">{isHr ? "Can use the HR workspace." : "Can use the candidate portal only."}</p>
              </div>
              {isHr ? (
                <Button variant="secondary" onClick={() => setPending("remove")}>
                  <ShieldOff className="size-4" aria-hidden /> Remove HR access
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setPending("grant")} disabled={status !== "active"} title={status !== "active" ? "Only active, confirmed accounts can be given HR access" : undefined}>
                  <ShieldCheck className="size-4" aria-hidden /> Give HR access
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-fg">Account status</p>
              <p className="text-sm text-fg-muted">{deactivated ? "Sign-in is blocked." : "Can sign in."}</p>
            </div>
            {deactivated ? (
              <Button variant="secondary" onClick={() => setPending("reactivate")}>
                <UserCheck className="size-4" aria-hidden /> Reactivate
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setPending("deactivate")}>
                <UserX className="size-4" aria-hidden /> Deactivate
              </Button>
            )}
          </div>
        </div>
      )}

      {d && <ConfirmDialog open title={d.title} description={d.description} confirmLabel={d.confirm} tone={d.tone} loading={busy} onConfirm={run} onCancel={() => setPending(null)} />}
    </div>
  );
}
