import { BriefcaseBusiness, ClipboardCheck, FileSearch, History, LockKeyhole, TrendingDown, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnalysisControls, type ResumeOption } from "@/components/portal/resume-analysis/analysis-controls";
import { ExtractedInfo, QualityBreakdown, QualityOverview, StrengthsWeaknesses, Suggestions } from "@/components/portal/resume-analysis/analysis-report";
import { JobMatches, MatchMethod } from "@/components/portal/resume-analysis/job-matches";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { isAiConfigured } from "@/lib/ai/gemini";
import { currentJobsFingerprint, listMyAnalyses } from "@/lib/ai/resume-analysis";
import type { ResumeAnalysisRow } from "@/lib/ai/resume-analysis-schemas";
import { myAppliedJobIds } from "@/lib/applications/portal";
import { formatDateTime, formatDateUTC } from "@/lib/format";
import { param } from "@/lib/list-params";
import { requireCandidate } from "@/lib/portal";
import type { ApplicationStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Resume analysis" };

export default function ResumeAnalysisPage({ searchParams }: PageProps<"/portal/resume-analysis">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Resume Analysis"
        title="Resume analysis"
        description="See what your resume says about you, how to make it stronger, and which open roles fit it — all from your own file, nothing invented."
      />
      <Suspense fallback={<AnalysisSkeleton />}>
        <Analysis searchParams={searchParams} />
      </Suspense>
      <p className="flex items-start gap-2 text-xs text-fg-subtle">
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Your analysis is private to you and HireWise recruiters. Your resume is processed on our server by Google Gemini; job matching sends only your professional details, not your
        name or contact information. Results are guidance, never an automatic decision.
      </p>
    </div>
  );
}

async function Analysis({ searchParams }: { searchParams: PageProps<"/portal/resume-analysis">["searchParams"] }) {
  await connection();
  const auth = await requireCandidate("/portal/resume-analysis");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const { client, candidateId } = auth.session;
  const sp = await searchParams;

  const [resumesRes, analyses, applied] = await Promise.all([
    client.from("candidate_resumes").select("resume_id, original_file_name, uploaded_at, is_primary").eq("candidate_id", candidateId).order("uploaded_at", { ascending: false }),
    listMyAnalyses(client, candidateId),
    myAppliedJobIds(client).catch(() => new Map()),
  ]);
  if (resumesRes.error) return <SectionError title="Your resumes could not be loaded" error={new Error(resumesRes.error.message)} />;
  if (!analyses.ok) {
    return analyses.setupRequired ? (
      <Alert tone="warning" title="Resume analysis isn't set up yet">
        This feature needs a database update (migration 0012) that hasn&apos;t been applied. Your resumes and applications are unaffected.
      </Alert>
    ) : (
      <SectionError title="Your analyses could not be loaded" error={new Error(analyses.error)} />
    );
  }

  const resumes = (resumesRes.data ?? []) as ResumeOption[];
  const wanted = param(sp, "resume");
  const selected = resumes.find((r) => r.resume_id === wanted) ?? resumes.find((r) => r.is_primary) ?? resumes[0] ?? null;
  const current = selected ? (analyses.rows.find((a) => a.resume_id === selected.resume_id) ?? null) : null;
  // The latest finished report for this resume (shown under a running or failed re-run).
  const report = selected ? (analyses.rows.find((a) => a.resume_id === selected.resume_id && a.status === "completed") ?? null) : null;
  const fingerprint = report ? await currentJobsFingerprint() : null;
  const jobsChanged = Boolean(report && fingerprint && report.jobs_fingerprint && fingerprint !== report.jobs_fingerprint);

  return (
    <div className="flex flex-col gap-8">
      <Card as="section" aria-labelledby="overview-title">
        <CardHeader title={<span id="overview-title">Resume overview</span>} description={selected ? undefined : "Upload a resume to get started."} />
        <div className="flex flex-col gap-5 px-5 pt-4 pb-5 sm:px-6">
          {selected && <Overview resume={selected} current={current} report={report} />}
          <AnalysisControls
            resumes={resumes}
            selectedId={selected?.resume_id ?? null}
            current={current ? { analysis_id: (current.status === "processing" ? current : (report ?? current)).analysis_id, status: current.status, match_status: report?.match_status ?? null } : null}
            jobsChanged={jobsChanged}
            aiAvailable={isAiConfigured()}
          />
          {current?.status === "failed" && (
            <Alert tone="danger" title={report ? "The latest reanalysis failed" : "The analysis failed"}>
              {current.error_message}
              {report && " Your previous report is shown below."}
            </Alert>
          )}
        </div>
      </Card>

      {!selected ? (
        <Card>
          <EmptyState icon={<FileSearch />} title="No resume yet" description="Upload a PDF or DOCX resume above. We'll read it, suggest improvements and match it with open roles." className="py-12" />
        </Card>
      ) : !report ? (
        current?.status !== "processing" && (
          <Card>
            <EmptyState
              icon={<FileSearch />}
              title="Not analysed yet"
              description="Analyse this resume to get a quality score, specific improvement suggestions and matches with HireWise's open roles."
              className="py-12"
            />
          </Card>
        )
      ) : (
        <Report row={report} applied={applied} />
      )}

      <AnalysisHistory rows={analyses.rows} />
    </div>
  );
}

function Overview({ resume, current, report }: { resume: ResumeOption; current: ResumeAnalysisRow | null; report: ResumeAnalysisRow | null }) {
  const status = !current
    ? { label: "Not analysed", tone: "bg-subtle text-fg-muted" }
    : current.status === "processing"
      ? { label: report ? "Reanalysis in progress" : "Processing", tone: "bg-ai-soft text-ai-ink" }
      : current.status === "failed"
        ? { label: "Analysis failed", tone: "bg-pink-soft text-pink-ink" }
        : { label: "Analysis completed", tone: "bg-brand-soft text-brand-ink" };
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <Stat label="Resume" className="col-span-2">
        <span className="block truncate" title={resume.original_file_name}>
          {resume.original_file_name}
        </span>
      </Stat>
      <Stat label="Uploaded">{formatDateUTC(resume.uploaded_at)}</Stat>
      <Stat label="Status">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${status.tone}`}>{status.label}</span>
      </Stat>
      <Stat label="Quality score">
        {report?.overall_score != null ? (
          <span className="font-display text-xl font-bold tabular-nums">
            {Math.round(report.overall_score)}
            <span className="text-sm text-fg-subtle">/100</span>
          </span>
        ) : (
          "—"
        )}
        {report?.completed_at && <span className="block text-xs font-normal text-fg-subtle">Last analysed {formatDateTime(report.completed_at)}</span>}
      </Stat>
    </dl>
  );
}

function Stat({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 rounded-xl border border-line p-3 ${className ?? ""}`}>
      <dt className="text-xs font-semibold text-fg-subtle">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-fg">{children}</dd>
    </div>
  );
}

function Report({ row, applied }: { row: ResumeAnalysisRow; applied: Map<string, { status: ApplicationStatus }> }) {
  const q = row.quality!;
  return (
    <>
      <section aria-labelledby="report-heading" className="flex flex-col gap-6">
        <SectionHeading id="report-heading" icon={<ClipboardCheck className="size-4" />} title="Analysis report" note={`Analysed ${formatDateTime(row.completed_at ?? row.created_at)} · ${row.resume_file_name}`} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <QualityOverview report={q} />
            <StrengthsWeaknesses report={q} />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <QualityBreakdown report={q} />
          </div>
        </div>
        <Suggestions report={q} />
        {row.extracted && <ExtractedInfo data={row.extracted} />}
      </section>

      <section aria-labelledby="matches-heading" className="flex flex-col gap-4">
        <SectionHeading
          id="matches-heading"
          icon={<BriefcaseBusiness className="size-4" />}
          title="Job matches"
          note={row.matched_at ? `Matched against open roles on ${formatDateTime(row.matched_at)}` : undefined}
        />
        <MatchMethod />
        {row.match_status === "failed" ? (
          <Alert tone="warning" title="Job matching couldn't be completed">
            {row.match_error ?? "Please try again."} Use “Refresh job matches” above to retry — your quality report is unaffected.
          </Alert>
        ) : (
          <JobMatches matches={row.matches ?? []} applied={applied} jobsCompared={row.jobs_compared ?? 0} jobsAvailable={row.jobs_available ?? 0} />
        )}
      </section>
    </>
  );
}

function SectionHeading({ id, icon, title, note }: { id: string; icon: ReactNode; title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
      <h2 id={id} className="inline-flex items-center gap-2 font-display text-2xl font-bold tracking-[-0.03em] text-fg">
        <span className="inline-flex size-8 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--brand),var(--ai))] text-white" aria-hidden>
          {icon}
        </span>
        {title}
      </h2>
      {note && <p className="text-xs text-fg-subtle">{note}</p>}
    </div>
  );
}

/** Finished analyses over time, so the candidate can see their resume improve. */
function AnalysisHistory({ rows }: { rows: ResumeAnalysisRow[] }) {
  const done = rows.filter((r) => r.status === "completed" && r.overall_score !== null);
  if (done.length < 2) return null;
  return (
    <Card as="section" aria-labelledby="history-title">
      <CardHeader
        title={
          <span id="history-title" className="inline-flex items-center gap-2">
            <History className="size-4 text-brand-ink" aria-hidden /> Analysis history
          </span>
        }
        description="Every analysis is kept, so you can track how your resume improves."
      />
      <ol className="mt-3 divide-y divide-line border-t border-line">
        {done.map((r, i) => {
          const prev = done[i + 1];
          const delta = prev ? Math.round((r.overall_score! - prev.overall_score!) * 10) / 10 : null;
          return (
            <li key={r.analysis_id} className="flex items-center gap-4 px-5 py-3 sm:px-6">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-fg">{r.resume_file_name}</span>
                <span className="block text-xs text-fg-subtle">{formatDateTime(r.completed_at ?? r.created_at)}</span>
              </span>
              {delta !== null && delta !== 0 && (
                <span className={`inline-flex items-center gap-1 text-xs font-semibold ${delta > 0 ? "text-brand-ink" : "text-pink-ink"}`}>
                  {delta > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
                  {delta > 0 ? "+" : ""}
                  {delta}
                </span>
              )}
              <span className="w-14 text-right font-display text-lg font-bold text-fg tabular-nums">{Math.round(r.overall_score!)}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function AnalysisSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-48 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
