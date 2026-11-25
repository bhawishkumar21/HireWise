"use client";

import { Download, Eye, FileText, RefreshCw, Star, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox } from "@/components/ui/input";
import { useProfileApi } from "@/components/candidates/profile/use-profile-api";
import { cn } from "@/lib/cn";
import { checkResumeFile, fileFormatLabel, formatFileSize, RESUME_ACCEPT } from "@/lib/candidates/storage";
import type { ResumeItem } from "@/lib/candidates/types";
import { uploadWithProgress } from "@/lib/client-api";
import type { ParsingSummary } from "@/lib/ai/queries";
import { ResumeParsingControls } from "@/components/ai/resume-parsing-controls";
import { formatDateUTC } from "@/lib/format";

interface ResumeManagerProps {
  resumes: ResumeItem[];
  /** "/api/candidates/:id" (HR) or "/api/me" (candidate). */
  apiBase: string;
  title?: string;
  description?: string;
  /** HR only: AI parsing status and actions per resume version. */
  ai?: { configured: boolean; candidateId: string; parsing: Record<string, ParsingSummary> };
}

/** Upload, view, download, replace, delete and choose the primary resume. */
export function ResumeManager({ resumes, apiBase, title = "Resume", description = "PDF or DOCX, up to 5 MB. One version is primary.", ai }: ResumeManagerProps) {
  const { run, refresh, toast } = useProfileApi(apiBase);
  const primary = resumes.find((r) => r.is_primary) ?? null;
  const others = resumes.filter((r) => !r.is_primary);

  return (
    <Card as="section" id="resume" aria-labelledby="resume-title" className="scroll-mt-24">
      <CardHeader title={<span id="resume-title">{title}</span>} description={description} />
      <div className="flex flex-col gap-5 px-5 pt-4 pb-5 sm:px-6">
        <UploadZone apiBase={apiBase} hasResumes={resumes.length > 0} onUploaded={refresh} toast={toast} />

        {resumes.length === 0 ? (
          <EmptyState icon={<FileText />} title="No resume uploaded" description="Upload a resume so recruiters can review your experience." className="py-6" />
        ) : (
          <div className="flex flex-col gap-4">
            {primary && (
              <div>
                <p className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">Primary resume</p>
                <ResumeRow resume={primary} apiBase={apiBase} run={run} refresh={refresh} toast={toast} ai={ai} />
              </div>
            )}
            {others.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">Other versions ({others.length})</p>
                <ul className="flex flex-col gap-2">
                  {others.map((r) => (
                    <li key={r.resume_id}>
                      <ResumeRow resume={r} apiBase={apiBase} run={run} refresh={refresh} toast={toast} ai={ai} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

type Api = ReturnType<typeof useProfileApi>;

function UploadZone({
  apiBase,
  hasResumes,
  onUploaded,
  toast,
}: {
  apiBase: string;
  hasResumes: boolean;
  onUploaded: () => void;
  toast: Api["toast"];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [makePrimary, setMakePrimary] = useState(true);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    const check = checkResumeFile(file);
    if ("error" in check) {
      setError(check.error);
      return;
    }
    const form = new FormData();
    form.set("file", file);
    form.set("primary", String(!hasResumes || makePrimary));
    setFileName(file.name);
    setProgress(0);
    const res = await uploadWithProgress(`${apiBase}/resumes`, form, setProgress);
    setProgress(null);
    setFileName(null);
    if (inputRef.current) inputRef.current.value = "";
    if (res.ok) {
      toast.success("Resume uploaded", file.name);
      onUploaded();
    } else {
      setError(res.fieldErrors.file ?? res.error);
      toast.error("Upload failed", res.fieldErrors.file ?? res.error);
    }
  }

  const busy = progress !== null;
  return (
    <div>
      <label
        htmlFor="resume-file"
        onDragOver={(e: DragEvent) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) upload(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors",
          dragging ? "border-brand bg-brand-soft" : error ? "border-danger/50 bg-danger-soft/40" : "border-line-strong hover:border-brand/50 hover:bg-subtle/60",
          busy && "pointer-events-none",
        )}
      >
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
          <UploadCloud className="size-5" aria-hidden />
        </span>
        {busy ? (
          <span className="w-full max-w-xs">
            <span className="block truncate text-sm font-semibold text-fg">Uploading {fileName}…</span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? 0} aria-label="Upload progress">
              <span className="block h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${progress}%` }} />
            </span>
            <span className="mt-1 block text-xs text-fg-subtle tabular-nums">{progress}%</span>
          </span>
        ) : (
          <>
            <span className="text-sm font-semibold text-fg">
              Drop a file here or <span className="text-brand-ink underline">browse</span>
            </span>
            <span className="text-xs text-fg-subtle">PDF or DOCX · up to 5 MB</span>
          </>
        )}
        <input
          ref={inputRef}
          id="resume-file"
          type="file"
          accept={RESUME_ACCEPT}
          className="sr-only"
          disabled={busy}
          aria-describedby="resume-file-msg"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {hasResumes ? (
          <Checkbox label="Make the new upload my primary resume" checked={makePrimary} onChange={(e) => setMakePrimary(e.target.checked)} className="text-xs" />
        ) : (
          <span className="text-xs text-fg-subtle">Your first upload becomes the primary resume.</span>
        )}
        {error && (
          <p id="resume-file-msg" className="text-xs font-medium text-danger-ink" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function ResumeRow({
  resume: r,
  apiBase,
  run,
  refresh,
  toast,
  ai,
}: {
  resume: ResumeItem;
  apiBase: string;
  run: Api["run"];
  refresh: Api["refresh"];
  toast: Api["toast"];
  ai?: ResumeManagerProps["ai"];
}) {
  const replaceRef = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const fileUrl = `${apiBase}/resumes/${r.resume_id}/file`;

  async function replace(file: File | undefined) {
    if (!file) return;
    const check = checkResumeFile(file);
    if ("error" in check) {
      toast.error("Not replaced", check.error);
      return;
    }
    const form = new FormData();
    form.set("file", file);
    setBusy("replace");
    const res = await uploadWithProgress(`${apiBase}/resumes/${r.resume_id}`, form, () => {});
    setBusy(null);
    if (replaceRef.current) replaceRef.current.value = "";
    if (res.ok) {
      toast.success("Resume replaced", file.name);
      refresh();
    } else toast.error("Not replaced", res.fieldErrors.file ?? res.error);
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4 transition-opacity sm:flex-row sm:flex-wrap sm:items-center",
        r.is_primary ? "border-brand/30 bg-brand-soft/40" : "border-line bg-surface",
        busy && "opacity-60",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className={cn(
            "inline-flex size-10 shrink-0 flex-col items-center justify-center rounded-lg text-[0.625rem] font-bold",
            r.file_type === "application/pdf" ? "bg-danger-soft text-danger-ink" : "bg-info-soft text-info-ink",
          )}
          aria-hidden
        >
          <FileText className="size-4" />
          {fileFormatLabel(r.file_type)}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-fg" title={r.original_file_name}>
              {r.original_file_name}
            </span>
            {r.is_primary && (
              <Badge tone="brand" icon={<Star className="size-3 fill-current" aria-hidden />}>
                Primary
              </Badge>
            )}
          </p>
          <p className="text-xs text-fg-subtle">
            {fileFormatLabel(r.file_type)} · {formatFileSize(r.file_size)} · Uploaded {formatDateUTC(r.uploaded_at)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <a href={fileUrl} target="_blank" rel="noopener noreferrer" className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`View ${r.original_file_name}`}>
          <Eye className="size-4" aria-hidden /> View
        </a>
        <a href={`${fileUrl}?download=1`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Download ${r.original_file_name}`}>
          <Download className="size-4" aria-hidden /> Download
        </a>
        {!r.is_primary && (
          <Button
            variant="ghost"
            size="sm"
            loading={busy === "primary"}
            onClick={async () => {
              setBusy("primary");
              await run("PATCH", `/resumes/${r.resume_id}`, { primary: true }, "Primary resume updated");
              setBusy(null);
            }}
          >
            <Star className="size-4" aria-hidden /> Make primary
          </Button>
        )}
        <Button variant="ghost" size="sm" loading={busy === "replace"} onClick={() => replaceRef.current?.click()} aria-label={`Replace ${r.original_file_name}`}>
          <RefreshCw className="size-4" aria-hidden /> Replace
        </Button>
        <input ref={replaceRef} type="file" accept={RESUME_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => replace(e.target.files?.[0])} />
        <Button variant="ghost" size="sm" className="hover:bg-danger-soft hover:text-danger-ink" onClick={() => setConfirmDelete(true)} aria-label={`Delete ${r.original_file_name}`}>
          <Trash2 className="size-4" aria-hidden /> Delete
        </Button>
      </div>

      {ai && (
        <div className="basis-full">
          <ResumeParsingControls resumeId={r.resume_id} candidateId={ai.candidateId} parsing={ai.parsing[r.resume_id] ?? null} aiConfigured={ai.configured} />
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this resume?"
        description={
          <>
            “{r.original_file_name}” will be permanently deleted.
            {r.is_primary && " The most recent other version will become the primary resume."}
          </>
        }
        confirmLabel="Delete resume"
        tone="danger"
        loading={busy === "delete"}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setBusy("delete");
          const res = await run("DELETE", `/resumes/${r.resume_id}`, undefined, "Resume deleted");
          setBusy(null);
          if (res.ok) setConfirmDelete(false);
        }}
      />
    </div>
  );
}
