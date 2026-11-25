"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";
import { cn } from "@/lib/cn";

interface DeleteCandidateButtonProps {
  candidateId: string;
  name: string;
  hasApplications: boolean;
  /** "icon" for table rows, "button" for the profile page. */
  variant?: "icon" | "button";
  /** Navigate here after deleting (profile page → list). */
  redirectTo?: string;
}

export function DeleteCandidateButton({ candidateId, name, hasApplications, variant = "icon", redirectTo }: DeleteCandidateButtonProps) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const res = await apiJson("DELETE", `/api/candidates/${candidateId}`);
    setBusy(false);
    if (!res.ok) {
      toast.error("Candidate not deleted", res.error);
      return;
    }
    setOpen(false);
    toast.success("Candidate deleted", name);
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Delete ${name}`}
          title="Delete"
          className={cn("inline-flex size-8 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-danger-soft hover:text-danger-ink")}
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      ) : (
        <Button variant="danger-soft" size="sm" onClick={() => setOpen(true)}>
          <Trash2 className="size-4" aria-hidden /> Delete candidate
        </Button>
      )}
      <ConfirmDialog
        open={open}
        title={hasApplications ? "This candidate can't be deleted" : "Delete this candidate?"}
        description={
          hasApplications ? (
            <>
              {name} has job applications on record, so their profile is kept. Open the profile and set their status to <strong>Inactive</strong> instead.
            </>
          ) : (
            <>
              {name}&rsquo;s profile, education, experience, skills, projects, certifications, resumes and photo will be permanently deleted. This can&rsquo;t be undone.
            </>
          )
        }
        confirmLabel={hasApplications ? "OK" : "Delete permanently"}
        tone={hasApplications ? "default" : "danger"}
        loading={busy}
        onCancel={() => setOpen(false)}
        onConfirm={hasApplications ? () => setOpen(false) : remove}
      />
    </>
  );
}
