import { CalendarClock, CircleCheck, GraduationCap, Hourglass, LogIn, MapPin, Upload, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { JobContent } from "@/components/jobs/job-details";
import { BackLink } from "@/components/jobs/job-page-parts";
import { ApplyFlow } from "@/components/portal/apply-flow";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getPublicJob, myAppliedJobIds, type PublicJob } from "@/lib/applications/portal";
import { getCandidateSession, getSessionUser } from "@/lib/auth";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import { formatExperience, WORKPLACE_LABEL } from "@/lib/labels";

export const metadata: Metadata = { title: "Job details" };

export default function PortalJobPage({ params }: PageProps<"/portal/jobs/[jobId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/portal/jobs" label="All jobs" />
      <Suspense fallback={<JobSkeleton />}>
        <JobView params={params} />
      </Suspense>
    </div>
  );
}

async function JobView({ params }: { params: PageProps<"/portal/jobs/[jobId]">["params"] }) {
  await connection();
  const { jobId } = await params;
  const job = await getPublicJob(jobId).catch((err: unknown) => err as Error);
  if (job instanceof Error) {
    console.error(job);
    return <SectionError title="This job could not be loaded" error={job} />;
  }
  if (!job) notFound();

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="eyebrow">{job.department ?? "HireWise"}</p>
        <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-[1.75rem]">{job.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-4" aria-hidden /> {job.location} · {WORKPLACE_LABEL[job.workplace_type]}
          </span>
          <span>{job.employment_type}</span>
          {job.application_deadline && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-4" aria-hidden /> Apply by {formatDateUTC(job.application_deadline)}
            </span>
          )}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <JobContent job={job} skillsNote="What the team is looking for." />
        </div>
        <aside className="flex flex-col gap-6 lg:sticky lg:top-20">
          <Card as="section" aria-labelledby="apply-title" id="apply">
            <CardHeader title={<span id="apply-title">Apply for this job</span>} />
            <CardBody>
              {job.open ? (
                <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
                  <ApplyPanel job={job} />
                </Suspense>
              ) : (
                <Alert tone="warning" title="Applications are closed">
                  The application deadline for this job has passed.
                </Alert>
              )}
            </CardBody>
          </Card>
          <Facts job={job} />
        </aside>
      </div>
    </>
  );
}

async function ApplyPanel({ job }: { job: PublicJob }) {
  const next = `/portal/jobs/${job.job_id}`;
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return (
      <div className="flex flex-col gap-3 text-sm text-fg-muted">
        <p>Sign in to apply with a resume from your candidate profile.</p>
        <ButtonLink href={`/portal/sign-in?next=${encodeURIComponent(next)}`} className="w-full">
          <LogIn className="size-4" aria-hidden /> Sign in to apply
        </ButtonLink>
        <ButtonLink href="/portal/sign-up" variant="secondary" className="w-full">
          Create an account
        </ButtonLink>
      </div>
    );
  }

  const res = await getCandidateSession();
  if (!res.ok) {
    return (
      <Alert tone="warning" title="You can't apply with this account">
        {res.reason === "no_profile" ? res.message : "Please sign in again."}
      </Alert>
    );
  }
  const { client, candidateId } = res.session;
  const data = await Promise.all([getCandidateProfile(client, candidateId), myAppliedJobIds(client)]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="Your profile could not be loaded" error={data} />;
  }
  const [profile, applied] = data;
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;

  const existing = applied.get(job.job_id);
  if (existing) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3 rounded-xl border border-success/25 bg-success-soft p-3.5 text-sm text-success-ink">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">You have applied for this job</p>
            <p className="mt-0.5">
              Current status: <strong>{STATUS_META[existing.status].candidateLabel}</strong>
            </p>
          </div>
        </div>
        <ButtonLink href="/portal/applications" variant="secondary" className="w-full">
          View my applications
        </ButtonLink>
      </div>
    );
  }

  if (profile.resumes.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm text-fg-muted">
        <p>Upload a resume to your profile first — you&apos;ll choose which one to send with each application.</p>
        <ButtonLink href="/portal/resume" className="w-full">
          <Upload className="size-4" aria-hidden /> Upload a resume
        </ButtonLink>
      </div>
    );
  }

  const c = profile.candidate;
  return (
    <ApplyFlow
      jobId={job.job_id}
      jobTitle={job.title}
      person={{ full_name: c.full_name, email: c.email, phone: c.phone, location: c.location }}
      resumes={profile.resumes.map((r) => ({
        resume_id: r.resume_id,
        original_file_name: r.original_file_name,
        is_primary: r.is_primary,
        uploaded_at: r.uploaded_at,
        formatLabel: fileFormatLabel(r.file_type),
        sizeLabel: formatFileSize(r.file_size),
      }))}
    />
  );
}

function Facts({ job }: { job: PublicJob }) {
  return (
    <Card as="section" aria-label="Key facts">
      <CardHeader title="Key facts" />
      <CardBody>
        <dl className="flex flex-col gap-3 text-sm">
          <Fact icon={<Hourglass className="size-4" />} label="Experience" value={formatExperience(job.minimum_experience, job.maximum_experience)} />
          <Fact icon={<GraduationCap className="size-4" />} label="Education" value={job.education_requirements || "Not specified"} />
          <Fact icon={<Users className="size-4" />} label="Openings" value={String(job.vacancies)} />
          {job.published_at && <Fact icon={<CalendarClock className="size-4" />} label="Posted" value={<LocalTime iso={job.published_at} />} />}
        </dl>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge>{job.employment_type}</Badge>
          <Badge>{WORKPLACE_LABEL[job.workplace_type]}</Badge>
        </div>
      </CardBody>
    </Card>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-fg-subtle" aria-hidden>
        {icon}
      </span>
      <dt className="w-24 shrink-0 text-fg-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 font-medium text-fg">{value}</dd>
    </div>
  );
}

function JobSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-16 w-2/3 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Skeleton className="h-[32rem] rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}
