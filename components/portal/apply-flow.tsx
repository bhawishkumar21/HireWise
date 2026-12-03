"use client";

import { CircleCheck, FileText, Pencil, Send, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { LocalTime } from "@/components/ui/local-time";
import { cn } from "@/lib/cn";
import { apiJson } from "@/lib/client-api";

export interface ApplyResume {
  resume_id: string;
  original_file_name: string;
  is_primary: boolean;
  uploaded_at: string;
  formatLabel: string;
  sizeLabel: string;
}

interface Props {
  jobId: string;
  jobTitle: string;
  person: { full_name: string; email: string; phone: string | null; location: string };
  resumes: ApplyResume[];
}

/**
 * Candidate apply flow: 1) review the job (the page), 2) confirm personal
 * details, 3) choose a resume, then submit. The server re-checks everything.
 */
export function ApplyFlow({ jobId, jobTitle, person, resumes }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [confirmed, setConfirmed] = useState(false);
  const [resumeId, setResumeId] = useState(resumes.find((r) => r.is_primary)?.resume_id ?? resumes[0]?.resume_id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await apiJson<{ application_id: string }>("POST", "/api/me/applications", { job_id: jobId, resume_id: resumeId });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      if (res.status === 409) router.refresh(); // already applied → page shows the status
      return;
    }
    toast.success("Application submitted", `You applied for ${jobTitle}.`);
    router.push("/portal/applications");
    router.refresh();
  }

  const missing = !person.phone || !person.location;

  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title="Review the job" done>
        <p className="text-sm text-fg-muted">Read the description and requirements on this page.</p>
      </Step>

      <Step n={2} title="Confirm your details" done={confirmed}>
        <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-line bg-subtle/40 p-3.5 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-fg-subtle">Name</dt>
          <dd className="font-medium text-fg">{person.full_name}</dd>
          <dt className="text-fg-subtle">Email</dt>
          <dd className="font-medium break-all text-fg">{person.email}</dd>
          <dt className="text-fg-subtle">Phone</dt>
          <dd className={cn("font-medium", person.phone ? "text-fg" : "text-fg-subtle italic")}>{person.phone || "Not provided"}</dd>
          <dt className="text-fg-subtle">Location</dt>
          <dd className={cn("font-medium", person.location ? "text-fg" : "text-fg-subtle italic")}>{person.location || "Not provided"}</dd>
        </dl>
        {missing && <p className="text-xs text-warning-ink">Adding your phone and location helps recruiters contact you.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Checkbox label="These details are correct" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <Link href="/portal/profile" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline">
            <Pencil className="size-3" aria-hidden /> Edit profile
          </Link>
        </div>
      </Step>

      <Step n={3} title="Choose a resume" done={Boolean(resumeId)}>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Resume to submit</legend>
          {resumes.map((r) => {
            const checked = r.resume_id === resumeId;
            return (
              <label
                key={r.resume_id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-[border-color,background-color,box-shadow]",
                  checked ? "border-brand bg-brand-soft shadow-[0_0_0_3px_var(--ring)]" : "border-line-strong bg-surface hover:border-brand/50",
                )}
              >
                <input type="radio" name="resume" value={r.resume_id} checked={checked} onChange={() => setResumeId(r.resume_id)} className="mt-1 accent-[var(--brand)]" />
                <FileText className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-fg">
                    <span className="break-all">{r.original_file_name}</span>
                    {r.is_primary && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-brand-soft px-1.5 text-[0.625rem] font-bold text-brand-ink uppercase">
                        <Star className="size-2.5" aria-hidden /> Primary
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-fg-subtle">
                    {r.formatLabel} · {r.sizeLabel} · uploaded <LocalTime iso={r.uploaded_at} />
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <Link href="/portal/resume" className="text-xs font-semibold text-brand-ink hover:underline">
          Upload another resume
        </Link>
      </Step>

      {error && (
        <Alert tone="danger" title="Your application wasn't submitted">
          {error}
        </Alert>
      )}

      <Button size="lg" onClick={submit} loading={busy} disabled={!confirmed || !resumeId} className="w-full">
        {!busy && <Send className="size-4" aria-hidden />} Submit application
      </Button>
      {!confirmed && <p className="-mt-3 text-center text-xs text-fg-subtle">Confirm your details to continue.</p>}
    </div>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex gap-3" aria-label={`Step ${n}: ${title}`}>
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
          done ? "bg-success-soft text-success-ink" : "bg-subtle text-fg-muted",
        )}
        aria-hidden
      >
        {done ? <CircleCheck className="size-3.5" /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        {children}
      </div>
    </section>
  );
}
