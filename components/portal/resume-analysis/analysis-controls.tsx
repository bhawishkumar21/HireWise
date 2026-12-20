"use client";

import { FileText, RefreshCw, RotateCcw, Sparkles, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { checkResumeFile, RESUME_ACCEPT } from "@/lib/candidates/storage";
import { apiJson, uploadWithProgress } from "@/lib/client-api";
import { cn } from "@/lib/cn";

export interface ResumeOption {
  resume_id: string;
  original_file_name: string;
  uploaded_at: string;
  is_primary: boolean;
}

type Busy =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; percent: number }
  | { kind: "analysing"; reanalysis: boolean }
  | { kind: "matching" };

interface Props {
  resumes: ResumeOption[];
  selectedId: string | null;
  /** Latest analysis of the selected resume, if any. */
  current: { analysis_id: string; status: "processing" | "completed" | "failed"; match_status: string | null } | null;
  /** The open jobs changed since the latest matching. */
  jobsChanged: boolean;
  aiAvailable: boolean;
}

/**
 * Analysis actions for the candidate. All work happens on the server; this
 * component only starts it, shows honest state (no invented percentages for
 * the AI steps — upload progress is real), and refreshes the page when done.
 */
export function AnalysisControls({ resumes, selectedId, current, jobsChanged, aiAvailable }: Props) {
  const router = useRouter();
  const toast = useToast();
  const selectId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<Busy>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);

  // Another tab (or a reload mid-run) left an analysis running: follow it until it settles.
  const serverProcessing = current?.status === "processing";
  useEffect(() => {
    if (!serverProcessing || busy.kind !== "idle") return;
    const t = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(t);
  }, [serverProcessing, busy.kind, router]);

  async function analyse(resumeId: string, force: boolean) {
    setError(null);
    setBusy({ kind: "analysing", reanalysis: force });
    const res = await apiJson<{ analysis_id: string; status: string; reused: boolean }>("POST", "/api/me/resume-analysis", { resume_id: resumeId, force });
    setBusy({ kind: "idle" });
    if (!res.ok) {
      setError(res.error);
      router.refresh();
      return;
    }
    if (res.data.status === "failed") toast.error("Analysis failed", "See the details on this page.");
    else toast.success(res.data.reused ? "Your latest analysis is up to date" : "Analysis complete");
    router.replace(`/portal/resume-analysis?resume=${resumeId}`, { scroll: false });
    router.refresh();
  }

  async function rematch() {
    if (!current) return;
    setError(null);
    setBusy({ kind: "matching" });
    const res = await apiJson<{ reused: boolean }>("POST", `/api/me/resume-analysis/${current.analysis_id}/matches`);
    setBusy({ kind: "idle" });
    if (!res.ok) setError(res.error);
    else toast.success(res.data.reused ? "Your job matches are already up to date" : "Job matches updated");
    router.refresh();
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    const check = checkResumeFile(file);
    if ("error" in check) {
      setError(check.error === "Choose a PDF or DOCX file" ? check.error : `${check.error}. Upload a PDF or DOCX up to 5 MB.`);
      return;
    }
    setError(null);
    const form = new FormData();
    form.append("file", file);
    setBusy({ kind: "uploading", name: file.name, percent: 0 });
    // The existing resume upload (validation, private storage, versioning) — then analyse that new version.
    const res = await uploadWithProgress<{ resume_id: string }>("/api/me/resumes", form, (percent) => setBusy({ kind: "uploading", name: file.name, percent }));
    if (!res.ok) {
      setBusy({ kind: "idle" });
      setError(res.error);
      return;
    }
    router.replace(`/portal/resume-analysis?resume=${res.data.resume_id}`, { scroll: false });
    await analyse(res.data.resume_id, false);
  }

  const working = busy.kind !== "idle" || serverProcessing;
  const selected = resumes.find((r) => r.resume_id === selectedId) ?? null;
  const showRematch = current?.status === "completed" && (jobsChanged || current.match_status === "failed");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        {resumes.length > 0 && (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <label htmlFor={selectId} className="text-xs font-semibold text-fg-subtle">
              Resume to analyse
            </label>
            <div className="relative">
              <FileText className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brand-ink" aria-hidden />
              <select
                id={selectId}
                value={selectedId ?? ""}
                disabled={working}
                onChange={(e) => router.push(`/portal/resume-analysis?resume=${e.target.value}`, { scroll: false })}
                className="h-10 w-full appearance-none truncate rounded-lg border border-line-strong bg-surface-raised pr-9 pl-9 text-sm font-medium text-fg shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] disabled:opacity-60"
              >
                {resumes.map((r) => (
                  <option key={r.resume_id} value={r.resume_id}>
                    {r.original_file_name}
                    {r.is_primary ? " (primary)" : ""}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-subtle" aria-hidden>
                ▾
              </span>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {selected && (!current || current.status === "processing") && (
            <Button onClick={() => analyse(selected.resume_id, false)} disabled={!aiAvailable || working} loading={busy.kind === "analysing"}>
              <Sparkles className="size-4" aria-hidden /> Analyse resume
            </Button>
          )}
          {selected && current?.status === "failed" && (
            <Button onClick={() => analyse(selected.resume_id, true)} disabled={!aiAvailable || working} loading={busy.kind === "analysing"}>
              <RotateCcw className="size-4" aria-hidden /> Try again
            </Button>
          )}
          {selected && current?.status === "completed" && (
            <Button variant="secondary" onClick={() => analyse(selected.resume_id, true)} disabled={!aiAvailable || working} loading={busy.kind === "analysing"}>
              <RefreshCw className="size-4" aria-hidden /> Reanalyse resume
            </Button>
          )}
          <Button variant={resumes.length ? "ghost" : "primary"} onClick={() => fileRef.current?.click()} disabled={working}>
            <UploadCloud className="size-4" aria-hidden /> {resumes.length ? "Upload new version" : "Upload resume"}
          </Button>
          <input ref={fileRef} type="file" accept={RESUME_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={upload} />
        </div>
      </div>

      {!aiAvailable && (
        <Alert tone="warning" title="AI analysis is unavailable">
          The AI service isn&apos;t configured right now. Your resumes are safe — please try again later.
        </Alert>
      )}
      {error && (
        <Alert tone="danger" title="That didn't work">
          {error}
        </Alert>
      )}
      {showRematch && busy.kind === "idle" && (
        <Alert
          tone="info"
          title={current?.match_status === "failed" ? "Job matching didn't finish" : "Open roles have changed"}
          action={
            <Button size="sm" variant="secondary" onClick={rematch} disabled={!aiAvailable}>
              <RefreshCw className="size-3.5" aria-hidden /> Refresh job matches
            </Button>
          }
        >
          {current?.match_status === "failed" ? "Your quality report is complete. Retry matching it against the open roles." : "Jobs were published, edited or closed since your last matching."}
        </Alert>
      )}

      {working && <Progress busy={busy} serverProcessing={serverProcessing} />}
    </div>
  );
}

const STEPS = ["Reading your resume", "Reviewing quality and structure", "Comparing with open roles"];

function Progress({ busy, serverProcessing }: { busy: Busy; serverProcessing: boolean }) {
  const title =
    busy.kind === "uploading"
      ? `Uploading ${busy.name}`
      : busy.kind === "matching"
        ? "Refreshing your job matches"
        : busy.kind === "analysing" && busy.reanalysis
          ? "Reanalysis in progress"
          : serverProcessing && busy.kind === "idle"
            ? "Analysis in progress"
            : "Analysing your resume";
  return (
    <div role="status" aria-live="polite" className="relative overflow-hidden rounded-2xl border border-brand/25 bg-brand-soft/40 p-4">
      <div className="flex items-center gap-3">
        <span className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--brand),var(--ai))] text-white shadow-[var(--glow-brand)]">
          <Sparkles className="size-4 animate-pulse motion-reduce:animate-none" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">{title}</p>
          <p className="text-xs text-fg-muted">
            {busy.kind === "uploading" ? `${busy.percent}% uploaded` : "This usually takes under a minute. You can leave this page — the result will be here when you come back."}
          </p>
        </div>
      </div>
      {busy.kind === "uploading" ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={busy.percent} aria-label="Upload progress">
          <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--brand),var(--ai))] transition-[width] duration-200" style={{ width: `${busy.percent}%` }} />
        </div>
      ) : (
        <>
          {/* Indeterminate: the server doesn't report intermediate progress, so none is invented. */}
          <div className="hw-indeterminate mt-3 h-1.5 overflow-hidden rounded-full bg-subtle" aria-hidden>
            <span className="block h-full w-1/3 rounded-full bg-[linear-gradient(90deg,var(--brand),var(--ai),var(--pink))]" />
          </div>
          {busy.kind !== "matching" && (
            <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-subtle">
              {STEPS.map((s, i) => (
                <li key={s} className={cn("inline-flex items-center gap-1.5")}>
                  <span className="inline-flex size-4 items-center justify-center rounded-full border border-line-strong text-[0.6rem] font-bold">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
