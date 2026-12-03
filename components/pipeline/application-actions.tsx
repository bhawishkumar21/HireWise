"use client";

import { Pencil, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select, Textarea } from "@/components/ui/input";
import { LocalTime } from "@/components/ui/local-time";
import { useToast } from "@/components/ui/toast";
import type { NoteEntry } from "@/lib/applications/queries";
import { apiJson } from "@/lib/client-api";

/* ---------- Assign HR ---------- */

export function AssignmentSelector({
  applicationId,
  assignedTo,
  hrUsers,
  actorId,
}: {
  applicationId: string;
  assignedTo: string | null;
  hrUsers: { id: string; full_name: string }[];
  actorId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState(assignedTo ?? "");
  const [busy, setBusy] = useState(false);

  async function assign(next: string) {
    const previous = value;
    setValue(next);
    setBusy(true);
    const res = await apiJson("PATCH", `/api/pipeline/applications/${applicationId}`, { assigned_to: next || null });
    setBusy(false);
    if (!res.ok) {
      setValue(previous);
      toast.error("Assignment not saved", res.error);
      return;
    }
    toast.success(next ? `Assigned to ${hrUsers.find((u) => u.id === next)?.full_name ?? "HR user"}` : "Unassigned");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="assign-hr" className="text-[0.8125rem] font-semibold text-fg">
        Assigned HR
      </label>
      <Select id="assign-hr" controlSize="sm" value={value} disabled={busy} onChange={(e) => assign(e.target.value)}>
        <option value="">Unassigned</option>
        {hrUsers.map((u) => (
          <option key={u.id} value={u.id}>
            {u.full_name}
            {u.id === actorId ? " (you)" : ""}
          </option>
        ))}
      </Select>
      {value !== actorId && (
        <button type="button" onClick={() => assign(actorId)} disabled={busy} className="w-fit text-xs font-semibold text-brand-ink hover:underline disabled:opacity-50">
          Assign to me
        </button>
      )}
    </div>
  );
}

/* ---------- AI screening for this application ---------- */

export function ScreenApplicationButton({ applicationId, aiConfigured, label = "Run AI screening", variant = "primary" }: { applicationId: string; aiConfigured: boolean; label?: string; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const res = await apiJson<{ screening_id: string; status: string }>("POST", `/api/pipeline/applications/${applicationId}/screen`);
    setBusy(false);
    if (!res.ok) {
      toast.error("Screening not started", res.error);
      return;
    }
    if (res.data.status === "failed") toast.error("Screening failed", "Open the AI screening for details. You can run it again.");
    else toast.success("Screening complete", "The application's stage was not changed.");
    router.refresh();
  }

  return (
    <Button size="sm" variant={variant} loading={busy} disabled={!aiConfigured} onClick={run} title={aiConfigured ? undefined : "AI is not configured"}>
      {!busy && <Sparkles className="size-4" aria-hidden />}
      {busy ? "Screening… (up to a minute)" : label}
    </Button>
  );
}

/* ---------- HR notes ---------- */

export function NotesSection({ applicationId, notes, actorId }: { applicationId: string; notes: NoteEntry[]; actorId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function add() {
    if (!draft.trim()) return;
    setBusy(true);
    const res = await apiJson("POST", `/api/pipeline/applications/${applicationId}/notes`, { content: draft });
    setBusy(false);
    if (!res.ok) return toast.error("Note not added", res.error);
    setDraft("");
    toast.success("Note added");
    router.refresh();
  }

  async function saveEdit() {
    if (!editing || !editing.text.trim()) return;
    setBusy(true);
    const res = await apiJson("PATCH", `/api/pipeline/notes/${editing.id}`, { content: editing.text });
    setBusy(false);
    if (!res.ok) return toast.error("Note not saved", res.error);
    setEditing(null);
    toast.success("Note updated");
    router.refresh();
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    const res = await apiJson("DELETE", `/api/pipeline/notes/${deleting}`);
    setDeleteBusy(false);
    if (!res.ok) return toast.error("Note not deleted", res.error);
    setDeleting(null);
    toast.success("Note deleted");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="new-note" className="sr-only">
          New note
        </label>
        <Textarea id="new-note" rows={3} maxLength={5000} placeholder="Add an internal note — never visible to the candidate…" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-fg-subtle">{draft.length > 0 ? `${draft.length}/5000` : "Visible to HR only"}</span>
          <Button size="sm" onClick={add} loading={busy && !editing} disabled={!draft.trim() || busy}>
            Add note
          </Button>
        </div>
      </div>

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-fg-subtle">No notes yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="HR notes">
          {notes.map((n) => {
            const own = n.author_id === actorId;
            const isEditing = editing?.id === n.note_id;
            return (
              <li key={n.note_id} className="rounded-xl border border-line bg-surface px-3.5 py-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-fg-subtle">
                  <span className="font-semibold text-fg">{n.author_name}</span>
                  <LocalTime iso={n.created_at} />
                  {n.updated_at !== n.created_at && <span>(edited)</span>}
                  {own && !isEditing && (
                    <span className="ml-auto flex gap-1">
                      <button type="button" onClick={() => setEditing({ id: n.note_id, text: n.note_content })} className="rounded p-1 hover:bg-subtle hover:text-fg" aria-label="Edit note">
                        <Pencil className="size-3.5" aria-hidden />
                      </button>
                      <button type="button" onClick={() => setDeleting(n.note_id)} className="rounded p-1 hover:bg-danger-soft hover:text-danger-ink" aria-label="Delete note">
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </span>
                  )}
                </div>
                {isEditing ? (
                  <div className="mt-2 flex flex-col gap-2">
                    <label htmlFor={`edit-${n.note_id}`} className="sr-only">
                      Edit note
                    </label>
                    <Textarea id={`edit-${n.note_id}`} rows={3} maxLength={5000} value={editing.text} onChange={(e) => setEditing({ id: n.note_id, text: e.target.value })} />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={saveEdit} loading={busy} disabled={!editing.text.trim()}>
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm whitespace-pre-line text-fg-muted">{n.note_content}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this note?"
        description="The note is removed permanently. Status history is not affected."
        confirmLabel="Delete note"
        tone="danger"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
