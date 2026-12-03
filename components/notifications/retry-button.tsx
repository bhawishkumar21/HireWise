"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

export function RetryNotificationButton({ eventId, recipient, permanent }: { eventId: string; recipient: string; permanent: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    const res = await apiJson("POST", `/api/notifications/${eventId}/retry`);
    setBusy(false);
    setOpen(false);
    if (!res.ok) return toast.error("Not retried", res.error);
    toast.success("E-mail queued again", "It will be handed to n8n now.");
    router.refresh();
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <RotateCcw className="size-3.5" aria-hidden /> Retry
      </Button>
      <ConfirmDialog
        open={open}
        title="Send this e-mail again?"
        description={
          permanent
            ? `The last attempt failed permanently (for example an invalid address). Retrying sends to ${recipient} again — fix the address first if it was wrong.`
            : `It will be re-sent to ${recipient} with up to three more attempts. If the previous outcome was unknown, check the n8n execution log first so the person isn't e-mailed twice.`
        }
        confirmLabel="Retry"
        loading={busy}
        onConfirm={retry}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
