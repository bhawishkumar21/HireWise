"use client";

import { FileText, LoaderCircle, Sparkles, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import type { ParsedResume } from "@/lib/ai/schemas";
import { checkResumeFile, RESUME_ACCEPT } from "@/lib/candidates/storage";
import { apiJson, uploadWithProgress } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import { AutofillReview, type ProfileSnapshot } from "./autofill-review";

type Step =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; percent: number }
  | { kind: "reading"; name: string }
  | { kind: "review"; parsingId: string; fileName: string; extracted: ParsedResume }
  | { kind: "done"; summary: string };

interface Props {
  current: ProfileSnapshot;
  /** The candidate's primary resume, if any (to fill from it without re-uploading). */
  primary: { resume_id: string; original_file_name: string } | null;
  /** Big card for a mostly empty profile, a slimmer one otherwise. */
  prominent: boolean;
  aiAvailable: boolean;
}

/**
 * "Upload your resume" on the candidate's profile: upload (PDF/DOCX, with
 * progress) → the AI reads it → the candidate reviews and saves. Nothing is
 * saved to the profile and no job application is made automatically.
 */
export function ResumeAutofill({ current, primary, prominent, aiAvailable }: Props) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const busy = step.kind === "uploading" || step.kind === "reading";

  async function read(resumeId: string, name: string) {
    setStep({ kind: "reading", name });
    const res = await apiJson<{ parsing_id: string; file_name: string; extracted: ParsedResume }>("POST", "/api/me/autofill", { resume_id: resumeId });
    if (!res.ok) {
      setStep({ kind: "idle" });
      setError(res.error);
      router.refresh(); // the upload itself succeeded
      return;
    }
    setStep({ kind: "review", parsingId: res.data.parsing_id, fileName: res.data.file_name, extracted: res.data.extracted });
  }

  async function upload(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    const check = checkResumeFile(file);
    if ("error" in check) return setError(check.error);
    const form = new FormData();
    form.append("file", file);
    form.append("primary", "true");
    setStep({ kind: "uploading", name: file.name, percent: 0 });
    const res = await uploadWithProgress<{ resume_id: string }>("/api/me/resumes", form, (percent) => setStep({ kind: "uploading", name: file.name, percent }));
    if (inputRef.current) inputRef.current.value = "";
    if (!res.ok) {
      setStep({ kind: "idle" });
      setError(res.fieldErrors.file ?? res.error);
      return;
    }
    toast.success("Resume uploaded", file.name);
    if (!aiAvailable) {
      setStep({ kind: "done", summary: "Your resume was saved. Reading it with AI isn't available right now, so please fill in your profile by hand." });
      router.refresh();
      return;
    }
    await read(res.data.resume_id, file.name);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void upload(e.dataTransfer.files?.[0]);
  }

  if (step.kind === "review") {
    return (
      <section aria-labelledby="autofill-title" className="flex flex-col gap-4">
        <h2 id="autofill-title" className="flex items-center gap-2 text-lg font-bold text-fg">
          <Sparkles className="size-5 text-ai-ink" aria-hidden /> Review the details from your resume
        </h2>
        <AutofillReview
          parsingId={step.parsingId}
          fileName={step.fileName}
          extracted={step.extracted}
          current={current}
          onCancel={() => {
            setStep({ kind: "idle" });
            router.refresh();
          }}
          onSaved={(summary) => {
            toast.success("Your profile was updated", summary);
            setStep({ kind: "done", summary });
            router.refresh();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </section>
    );
  }

  return (
    <Card as="section" aria-labelledby="autofill-title" className={cn("overflow-hidden", prominent && "border-brand/30")}>
      <div className={cn("flex flex-col gap-4 p-5 sm:p-6", prominent && "bg-brand-soft/40")}>
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-ai/25 bg-ai-soft text-ai-ink">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 id="autofill-title" className="text-lg font-bold text-fg">
              {prominent ? "Upload Your Resume" : "Update your profile from a resume"}
            </h2>
            <p className="text-sm text-fg-muted">Upload your resume and let AI automatically extract your information to complete your profile.</p>
          </div>
        </div>

        {step.kind === "done" && <Alert tone="success">{step.summary}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}

        {busy ? (
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4" role="status" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-semibold text-fg">
              <FileText className="size-4 text-fg-subtle" aria-hidden /> <span className="truncate">{step.name}</span>
            </p>
            {step.kind === "uploading" ? (
              <>
                <div className="h-2 overflow-hidden rounded-full bg-subtle" aria-hidden>
                  <div className="h-2 rounded-full bg-brand transition-[width]" style={{ width: `${step.percent}%` }} />
                </div>
                <p className="text-xs text-fg-muted">Uploading… {step.percent}%</p>
              </>
            ) : (
              <p className="flex items-center gap-2 text-xs text-fg-muted">
                <LoaderCircle className="size-4 animate-spin text-ai-ink" aria-hidden /> Reading your resume with AI. This usually takes 10–40 seconds…
              </p>
            )}
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
              dragging ? "border-brand bg-brand-soft" : "border-line-strong bg-surface",
            )}
          >
            <UploadCloud className="size-7 text-fg-subtle" aria-hidden />
            <div className="flex flex-col items-center gap-2 sm:flex-row">
              <Button onClick={() => inputRef.current?.click()}>
                <UploadCloud className="size-4" aria-hidden /> Upload Your Resume
              </Button>
              {primary && aiAvailable && (
                <Button variant="secondary" onClick={() => read(primary.resume_id, primary.original_file_name)}>
                  <Sparkles className="size-4" aria-hidden /> Use my current resume
                </Button>
              )}
            </div>
            <p className="text-xs text-fg-subtle">
              PDF or DOCX, up to 5 MB. Or drag a file here.{primary ? ` Current resume: ${primary.original_file_name}.` : ""}
            </p>
            <input ref={inputRef} type="file" accept={RESUME_ACCEPT} className="sr-only" tabIndex={-1} aria-label="Choose a resume file" onChange={(e) => upload(e.target.files?.[0])} />
          </div>
        )}
        <p className="text-xs text-fg-subtle">You&apos;ll review everything before it&apos;s saved. Uploading a resume doesn&apos;t apply for any job.</p>
      </div>
    </Card>
  );
}
