import { requireHrPage } from "@/lib/hr-auth";
import { KeyRound, Link2Off } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeleteCandidateButton } from "@/components/candidates/delete-candidate-button";
import { CandidateProfileView } from "@/components/candidates/profile/candidate-profile-view";
import { InterviewStatusBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { BackLink } from "@/components/jobs/job-page-parts";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { listCandidateApplications, listCandidateInterviews, type ApplicantRow, type CandidateInterview } from "@/lib/queries/hr-overview";
import { Card, CardHeader } from "@/components/ui/card";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getCandidateProfile } from "@/lib/candidates/queries";
import type { CandidateProfile } from "@/lib/candidates/types";
import { formatDateUTC } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { CandidateScreeningsCard } from "@/components/ai/candidate-screenings-card";
import { isAiConfigured } from "@/lib/ai/gemini";
import { getLatestParsingByResume, listCandidateScreenings, listScreenableJobs } from "@/lib/ai/queries";

export const metadata: Metadata = { title: "Candidate profile" };

export default function CandidateProfilePage({ params, searchParams }: PageProps<"/hr/candidates/[candidateId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/candidates" label="Candidates" />
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Profile({ params, searchParams }: Pick<PageProps<"/hr/candidates/[candidateId]">, "params" | "searchParams">) {
  await connection();
  await requireHrPage();
  const [{ candidateId }, sp] = await Promise.all([params, searchParams]);
  const profile = await getCandidateProfile(getSupabaseAdmin(), candidateId).catch((err: unknown) => err as Error);
  if (profile instanceof Error) {
    console.error(profile);
    return <SectionError title="This profile could not be loaded" error={profile} />;
  }
  if (!profile) notFound();

  // Phase 4 data. If the AI tables aren't available yet, the profile still works.
  const [parsing, screenings, jobs, applications, interviews] = await Promise.all([
    getLatestParsingByResume(candidateId).catch(() => ({})),
    listCandidateScreenings(candidateId).catch(() => []),
    listScreenableJobs().catch(() => []),
    listCandidateApplications(candidateId).catch((err: unknown) => err as Error),
    listCandidateInterviews(candidateId).catch((err: unknown) => err as Error),
  ]);
  const aiConfigured = isAiConfigured();

  return (
    <div className="flex flex-col gap-6">
      <SectionJump />
      <ApplicationsCard applications={applications} />
      <InterviewsCard interviews={interviews} />
      <div id="profile" className="scroll-mt-24">
        <CandidateProfileView
          profile={profile}
          apiBase={`/api/candidates/${candidateId}`}
          mode="hr"
          showResume
          startEditing={sp.edit === "1"}
          resumeAi={{ configured: aiConfigured, candidateId, parsing }}
          aside={
            <>
              <div id="screening" className="scroll-mt-24">
                <CandidateScreeningsCard candidateId={candidateId} screenings={screenings} jobs={jobs} aiConfigured={aiConfigured} />
              </div>
              <MetadataCard profile={profile} />
            </>
          }
        />
      </div>
    </div>
  );
}

/** In-page shortcuts to each part of the candidate's record. */
function SectionJump() {
  const links = [
    ["#applications", "Application status"],
    ["#interviews", "Interviews"],
    ["#profile", "Personal information"],
    ["#resume", "Resume / CV"],
    ["#screening", "AI screening results"],
  ] as const;
  return (
    <nav aria-label="Sections" className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {links.map(([href, label]) => (
        <a key={href} href={href} className="inline-flex h-8 shrink-0 items-center rounded-full border border-line bg-surface px-3 text-xs font-semibold text-fg-muted transition-colors hover:border-line-strong hover:text-fg">
          {label}
        </a>
      ))}
    </nav>
  );
}

function ApplicationsCard({ applications }: { applications: ApplicantRow[] | Error }) {
  return (
    <Card as="section" id="applications" aria-labelledby="applications-title" className="scroll-mt-24 overflow-hidden">
      <CardHeader
        title={<span id="applications-title">Application status</span>}
        description="Jobs this candidate applied for. To change a stage, use the Recruitment Pipeline or open the application."
        action={
          <Link href="/hr/pipeline" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
            Open pipeline
          </Link>
        }
      />
      {applications instanceof Error ? (
        <SectionError title="Applications could not be loaded" error={applications} className="mx-5 mb-5 sm:mx-6" />
      ) : applications.length === 0 ? (
        <p className="px-5 pt-2 pb-5 text-sm text-fg-muted sm:px-6">This candidate hasn&apos;t applied for a job yet, so they don&apos;t appear in the Recruitment Pipeline.</p>
      ) : (
        <Table caption="Applications">
          <THead>
            <tr>
              <TH>Job</TH>
              <TH>Applied on</TH>
              <TH>Status</TH>
              <TH className="text-right">AI score</TH>
              <TH className="text-right">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {applications.map((a) => (
              <TR key={a.application_id}>
                <TD className="min-w-[11rem]">
                  <p className="text-fg">{a.job_title}</p>
                  <p className="text-xs text-fg-subtle">{a.department}</p>
                </TD>
                <TD className="whitespace-nowrap">{formatDateUTC(a.applied_at)}</TD>
                <TD>
                  <StatusBadge status={a.status} />
                </TD>
                <TD className="text-right tabular-nums">{a.overall_match_score === null ? <span className="text-xs text-fg-subtle">Not screened</span> : `${Math.round(a.overall_match_score)}%`}</TD>
                <TD className="text-right">
                  <Link href={`/hr/applications/${a.application_id}`} className="text-[0.8125rem] font-semibold whitespace-nowrap text-brand-ink hover:underline">
                    Open application
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}

function InterviewsCard({ interviews }: { interviews: CandidateInterview[] | Error }) {
  return (
    <Card as="section" id="interviews" aria-labelledby="interviews-title" className="scroll-mt-24">
      <CardHeader title={<span id="interviews-title">Interview information</span>} description="Every interview booked for this candidate." />
      {interviews instanceof Error ? (
        <SectionError title="Interviews could not be loaded" error={interviews} className="mx-5 mb-5 sm:mx-6" />
      ) : interviews.length === 0 ? (
        <p className="px-5 pt-2 pb-5 text-sm text-fg-muted sm:px-6">No interviews yet. Interviews can be scheduled once the candidate is shortlisted.</p>
      ) : (
        <ul className="divide-y divide-line px-5 pb-2 sm:px-6">
          {interviews.map((iv) => (
            <li key={iv.interview_id} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 sm:flex-1">
                <Link href={`/hr/interviews/${iv.interview_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                  {iv.round_name}
                </Link>
                <p className="text-xs text-fg-subtle">
                  {iv.job_title}
                  {iv.interviewer_names?.length ? ` · with ${iv.interviewer_names.join(", ")}` : ""}
                </p>
              </div>
              <span className="text-sm text-fg-muted">
                <InterviewWhen startsAt={iv.starts_at} endsAt={iv.ends_at} timezone={iv.timezone} />
              </span>
              <span className="self-start sm:self-auto">
                <InterviewStatusBadge status={iv.status} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MetadataCard({ profile }: { profile: CandidateProfile }) {
  const c = profile.candidate;
  const rows: [string, string][] = [
    ["Profile created", formatDateUTC(c.created_at)],
    ["Last updated", formatDateUTC(c.updated_at)],
    ["Job applications", String(profile.applicationCount)],
    ["Resume versions", String(profile.resumes.length)],
  ];
  return (
    <Card as="section" aria-label="Profile metadata">
      <CardHeader title="Profile metadata" />
      <dl className="divide-y divide-line px-5 pt-2 pb-2 text-sm sm:px-6">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-2.5">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="font-medium text-fg tabular-nums">{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-fg-muted">Candidate account</dt>
          <dd className="inline-flex items-center gap-1.5 font-medium text-fg">
            {c.user_id ? <KeyRound className="size-3.5 text-success" aria-hidden /> : <Link2Off className="size-3.5 text-fg-subtle" aria-hidden />}
            {c.user_id ? "Linked" : "Not linked"}
          </dd>
        </div>
      </dl>
      <div className="border-t border-line px-5 py-4 sm:px-6">
        <DeleteCandidateButton
          candidateId={c.candidate_id}
          name={c.full_name}
          hasApplications={profile.applicationCount > 0}
          variant="button"
          redirectTo="/hr/candidates"
        />
      </div>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-52 rounded-2xl" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
