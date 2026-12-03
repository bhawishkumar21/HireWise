"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

/** Re-runs only the Google Sheets update for an event (no e-mail is sent). */
export function ResyncRecordsButton({ eventId }: { eventId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function resync() {
    setBusy(true);
    const res = await apiJson<{ sheets_status: "synced" | "failed"; error: string | null }>("POST", `/api/notifications/${eventId}/resync`);
    setBusy(false);
    if (!res.ok) return toast.error("Records not resynced", res.error);
    if (res.data.sheets_status === "synced") toast.success("Google Sheets updated", "No e-mail was sent.");
    else toast.error("Google Sheets still failing", res.data.error ?? undefined);
    router.refresh();
  }

  return (
    <Button size="sm" variant="ghost" loading={busy} onClick={resync}>
      <RefreshCw className="size-3.5" aria-hidden /> Resync records
    </Button>
  );
}
