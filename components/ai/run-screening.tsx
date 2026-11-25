"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiJson } from "@/lib/client-api";

async function startScreening(candidateId: string, jobId: string) {
  return apiJson<{ screening_id: string; status: string }>("POST", "/api/ai/screenings", { candidate_id: candidateId, job_id: jobId });
}

/** Runs a NEW screening (history is kept) and opens the result. */
export function RunScreeningButton({
  candidateId,
  jobId,
  aiConfigured,
  label = "Run AI screening",
  variant = "primary",
  size = "sm",
}: {
  candidateId: string;
  jobId: string;
  aiConfigured: boolean;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const res = await startScreening(candidateId, jobId);
    setBusy(false);
    if (!res.ok) {
      toast.error("Screening not started", res.error);
      return;
    }
    if (res.data.status === "failed") toast.error("Screening failed", "Open the result for details. You can run it again.");
    else toast.success("Screening complete");
    router.push(`/hr/screening/${res.data.screening_id}`);
  }

  return (
    <Button variant={variant} size={size} loading={busy} disabled={!aiConfigured} onClick={run} title={aiConfigured ? undefined : "AI is not configured"}>
      {!busy && <Sparkles className="size-4" aria-hidden />}
      {busy ? "Screening… (up to a minute)" : label}
    </Button>
  );
}

/** Pick a job and a candidate, then screen. One of the two can be fixed. */
export function RunScreeningForm({
  jobs,
  candidates,
  fixedJobId,
  fixedCandidateId,
  aiConfigured,
}: {
  jobs: { job_id: string; title: string }[];
  candidates: { candidate_id: string; full_name: string; email: string }[];
  fixedJobId?: string;
  fixedCandidateId?: string;
  aiConfigured: boolean;
}) {
  const [jobId, setJobId] = useState(fixedJobId ?? "");
  const [candidateId, setCandidateId] = useState(fixedCandidateId ?? "");

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {!fixedJobId && (
        <Select aria-label="Job to screen against" controlSize="sm" wrapperClassName="w-full sm:flex-1" className="h-9" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">Choose a job…</option>
          {jobs.map((j) => (
            <option key={j.job_id} value={j.job_id}>
              {j.title}
            </option>
          ))}
        </Select>
      )}
      {!fixedCandidateId && (
        <Select aria-label="Candidate to screen" controlSize="sm" wrapperClassName="w-full sm:flex-1" className="h-9" value={candidateId} onChange={(e) => setCandidateId(e.target.value)}>
          <option value="">{candidates.length ? "Choose a candidate with a resume…" : "No candidates with resumes yet"}</option>
          {candidates.map((c) => (
            <option key={c.candidate_id} value={c.candidate_id}>
              {c.full_name} · {c.email}
            </option>
          ))}
        </Select>
      )}
      {jobId && candidateId ? (
        <RunScreeningButton candidateId={candidateId} jobId={jobId} aiConfigured={aiConfigured} size="md" />
      ) : (
        <Button size="md" disabled>
          <Sparkles className="size-4" aria-hidden /> Run AI screening
        </Button>
      )}
    </div>
  );
}
