"use client";

import { RotateCcw, ScanText, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LocalTime } from "@/components/ui/local-time";
import { useToast } from "@/components/ui/toast";
import type { ParsingSummary } from "@/lib/ai/queries";
import { apiJson } from "@/lib/client-api";
import { ParsingStatusBadge } from "./ai-badges";

interface Props {
  resumeId: string;
  candidateId: string;
  parsing: ParsingSummary | null;
  aiConfigured: boolean;
}

/** AI parsing status + actions for one resume version (HR only). */
export function ResumeParsingControls({ resumeId, candidateId, parsing, aiConfigured }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmReparse, setConfirmReparse] = useState(false);
  const status = busy ? "processing" : (parsing?.status ?? null);
  const reviewHref = parsing ? `/hr/candidates/${candidateId}/parsing/${parsing.parsing_id}` : "#";

  async function parse(force: boolean) {
    setBusy(true);
    setConfirmReparse(false);
    const res = await apiJson<{ parsing_id: string }>("POST", "/api/ai/parse", { resume_id: resumeId, force });
    setBusy(false);
    if (res.ok) {
      toast.success("Resume parsed", "Review the extracted information before applying it.");
      router.push(`/hr/candidates/${candidateId}/parsing/${res.data.parsing_id}`);
    } else {
      toast.error("Parsing failed", res.error);
      router.refresh();
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-ai/15 bg-ai-soft/40 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-ai-ink">
          <Sparkles className="size-3.5" aria-hidden /> AI parsing
        </span>
        <ParsingStatusBadge status={status} />
        {parsing?.review_status && <span className="text-xs text-fg-subtle">· review {parsing.review_status}</span>}
        <div className="ml-auto flex flex-wrap gap-1">
          {(!parsing || parsing.status === "failed") && (
            <Button size="sm" variant="secondary" loading={busy} disabled={!aiConfigured} onClick={() => parse(false)} title={aiConfigured ? undefined : "AI is not configured"}>
              {parsing ? <RotateCcw className="size-3.5" aria-hidden /> : <ScanText className="size-3.5" aria-hidden />}
              {busy ? "Parsing… (up to a minute)" : parsing ? "Retry parsing" : "Parse with AI"}
            </Button>
          )}
          {parsing?.status === "review_required" && !busy && (
            <ButtonLink href={reviewHref} size="sm">
              Review extracted data
            </ButtonLink>
          )}
          {parsing?.status === "completed" && !busy && (
            <>
              <ButtonLink href={reviewHref} size="sm" variant="ghost">
                View review
              </ButtonLink>
              <Button size="sm" variant="ghost" disabled={!aiConfigured} onClick={() => setConfirmReparse(true)}>
                <RotateCcw className="size-3.5" aria-hidden /> Re-parse
              </Button>
            </>
          )}
        </div>
      </div>
      {parsing && (
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[0.6875rem] text-fg-subtle">
          {parsing.started_at && (
            <span>
              Started <LocalTime iso={parsing.started_at} />
            </span>
          )}
          {parsing.completed_at && parsing.status !== "processing" && (
            <span>
              Finished <LocalTime iso={parsing.completed_at} />
            </span>
          )}
          {parsing.attempt_count > 1 && <span>{parsing.attempt_count} attempts</span>}
        </p>
      )}
      {parsing?.status === "failed" && parsing.error_message && !busy && (
        <p className="text-xs font-medium text-danger-ink" role="alert">
          {parsing.error_message}
        </p>
      )}
      <ConfirmDialog
        open={confirmReparse}
        title="Parse this resume again?"
        description="A new extraction is created for review. The previous result and its review stay in the history; nothing on the profile changes until you approve."
        confirmLabel="Re-parse"
        onCancel={() => setConfirmReparse(false)}
        onConfirm={() => parse(true)}
      />
    </div>
  );
}
