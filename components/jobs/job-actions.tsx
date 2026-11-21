"use client";

import { Archive, ArchiveRestore, Lock, Pencil, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { ApiError, JobAction, JobStatus } from "@/lib/types";

type ActionKey = JobAction | "delete";

interface ActionDef {
  key: ActionKey;
  label: string;
  icon: ReactNode;
  variant: "primary" | "secondary" | "danger-soft";
  confirm: { title: string; body: (title: string) => ReactNode; cta: string; danger?: boolean };
}

const DEFS: Record<ActionKey, ActionDef> = {
  publish: {
    key: "publish",
    label: "Publish",
    icon: <Send className="size-4" aria-hidden />,
    variant: "primary",
    confirm: {
      title: "Publish this job?",
      body: (t) => <>“{t}” will open for applications. If it&rsquo;s public, it will appear on the candidate portal.</>,
      cta: "Publish job",
    },
  },
  unpublish: {
    key: "unpublish",
    label: "Unpublish",
    icon: <Undo2 className="size-4" aria-hidden />,
    variant: "secondary",
    confirm: {
      title: "Move back to draft?",
      body: (t) => <>“{t}” will stop accepting applications and be hidden from the portal until you publish it again.</>,
      cta: "Unpublish",
    },
  },
  close: {
    key: "close",
    label: "Close job",
    icon: <Lock className="size-4" aria-hidden />,
    variant: "primary",
    confirm: {
      title: "Close this job?",
      body: (t) => <>“{t}” will stop accepting new applications. Existing applications are kept, and you can reopen it later.</>,
      cta: "Close job",
    },
  },
  archive: {
    key: "archive",
    label: "Archive",
    icon: <Archive className="size-4" aria-hidden />,
    variant: "danger-soft",
    confirm: {
      title: "Archive this job?",
      body: (t) => <>“{t}” will be hidden from active lists and become read-only. Its applications are kept. You can restore it as a draft later.</>,
      cta: "Archive job",
      danger: true,
    },
  },
  restore: {
    key: "restore",
    label: "Restore as draft",
    icon: <ArchiveRestore className="size-4" aria-hidden />,
    variant: "primary",
    confirm: {
      title: "Restore this job?",
      body: (t) => <>“{t}” will return as a draft that you can edit and publish again.</>,
      cta: "Restore",
    },
  },
  delete: {
    key: "delete",
    label: "Delete draft",
    icon: <Trash2 className="size-4" aria-hidden />,
    variant: "danger-soft",
    confirm: {
      title: "Delete this draft permanently?",
      body: (t) => <>“{t}” will be deleted. This can&rsquo;t be undone.</>,
      cta: "Delete permanently",
      danger: true,
    },
  },
};

/** Which actions each status offers (primary first). */
function actionsFor(status: JobStatus, applications: number): ActionKey[] {
  switch (status) {
    case "draft":
      return applications === 0 ? ["publish", "archive", "delete"] : ["publish", "archive"];
    case "published":
      return applications === 0 ? ["close", "unpublish", "archive"] : ["close", "archive"];
    case "closed":
      return ["publish", "archive"];
    case "archived":
      return ["restore"];
  }
}

interface JobActionsProps {
  jobId: string;
  title: string;
  status: JobStatus;
  applicationCount: number;
}

export function JobActions({ jobId, title, status, applicationCount }: JobActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<ActionKey | null>(null);
  const [busy, setBusy] = useState(false);

  const keys = actionsFor(status, applicationCount);

  async function run(key: ActionKey) {
    setBusy(true);
    try {
      const res =
        key === "delete"
          ? await fetch(`/api/jobs/${jobId}`, { method: "DELETE" })
          : await fetch(`/api/jobs/${jobId}/status`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action: key }),
            });
      const body = (await res.json().catch(() => ({}))) as Partial<ApiError> & { message?: string };

      if (!res.ok) {
        toast.error("Action failed", body.error ?? "Please try again.");
        return;
      }
      setPending(null);
      if (key === "delete") {
        toast.success("Draft deleted");
        router.push("/hr/jobs");
        router.refresh();
      } else {
        toast.success(body.message ?? "Job updated");
        router.refresh();
      }
    } catch {
      toast.error("Network error", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const current = pending ? DEFS[pending] : null;
  const label = (k: ActionKey) => (k === "publish" && status === "closed" ? "Reopen" : DEFS[k].label);

  return (
    <div className="flex flex-wrap gap-2">
      {status !== "archived" && (
        <Link href={`/hr/jobs/${jobId}/edit`} className={buttonStyles({ variant: "secondary" })}>
          <Pencil className="size-4" aria-hidden /> Edit
        </Link>
      )}
      {keys.map((k) => (
        <Button key={k} variant={DEFS[k].variant} onClick={() => setPending(k)}>
          {k === "publish" && status === "closed" ? <RotateCcw className="size-4" aria-hidden /> : DEFS[k].icon}
          {label(k)}
        </Button>
      ))}

      <ConfirmDialog
        open={current !== null}
        title={current && pending === "publish" && status === "closed" ? "Reopen this job?" : (current?.confirm.title ?? "")}
        description={current?.confirm.body(title)}
        confirmLabel={current && pending === "publish" && status === "closed" ? "Reopen job" : (current?.confirm.cta ?? "")}
        tone={current?.confirm.danger ? "danger" : "default"}
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && run(pending)}
      />
    </div>
  );
}
