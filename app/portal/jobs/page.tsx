import { BriefcaseBusiness, CalendarClock, CircleCheck, MapPin, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { listPublicJobs, myAppliedJobIds, type PublicJobListItem } from "@/lib/applications/portal";
import { getCandidateSession } from "@/lib/auth";
import { STATUS_META, formatDateUTC } from "@/lib/format";
import { formatExperience, WORKPLACE_LABEL } from "@/lib/labels";
import { oneOf, param } from "@/lib/list-params";
import { EMPLOYMENT_TYPES, type ApplicationStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Browse jobs" };

const WORKPLACES = ["on_site", "remote", "hybrid"] as const;

export default function BrowseJobsPage({ searchParams }: PageProps<"/portal/jobs">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Careers" title="Browse jobs" description="Open roles at HireWise. Choose a job to read the details and apply with one of your resumes." />
      <Card className="overflow-hidden pt-4">
        {/* The filters read the URL, so they stream in behind Suspense. */}
        <Suspense fallback={<div className="h-13" aria-hidden />}>
          <ListToolbar clearKeys={["q", "type", "workplace"]}>
            <SearchParamInput label="Search jobs" placeholder="Search title, location…" />
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <SelectParam name="type" label="Employment type" options={[{ value: "all", label: "All types" }, ...EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t }))]} />
              <SelectParam name="workplace" label="Workplace" options={[{ value: "all", label: "Any workplace" }, ...WORKPLACES.map((w) => ({ value: w, label: WORKPLACE_LABEL[w] }))]} />
            </div>
          </ListToolbar>
        </Suspense>
      </Card>
      <Suspense fallback={<JobsSkeleton />}>
        <Jobs searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Jobs({ searchParams }: { searchParams: PageProps<"/portal/jobs">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const filters = {
    q: param(sp, "q"),
    type: oneOf(param(sp, "type"), [...EMPLOYMENT_TYPES, "all"] as const, "all"),
    workplace: oneOf(param(sp, "workplace"), [...WORKPLACES, "all"] as const, "all"),
  };
  const session = await getCandidateSession().catch(() => null);
  const result = await Promise.all([listPublicJobs(filters), session?.ok ? myAppliedJobIds(session.session.client) : Promise.resolve(new Map())]).catch(
    (err: unknown) => err as Error,
  );
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Jobs could not be loaded" error={result} />;
  }
  const [jobs, applied] = result;
  const filtered = Boolean(filters.q) || filters.type !== "all" || filters.workplace !== "all";

  if (jobs.length === 0) {
    return (
      <Card>
        {filtered ? (
          <EmptyState icon={<SearchX />} title="No jobs match your search" description="Try a different keyword or clear the filters." />
        ) : (
          <EmptyState icon={<BriefcaseBusiness />} title="No open positions right now" description="New roles are published regularly. Check back soon." />
        )}
      </Card>
    );
  }

  return (
    <section aria-label="Open jobs" className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted" aria-live="polite">
        {jobs.length} open {jobs.length === 1 ? "position" : "positions"}
      </p>
      <ul className="grid gap-4 md:grid-cols-2">
        {jobs.map((job) => (
          <li key={job.job_id}>
            <JobListCard job={job} applied={applied.get(job.job_id) ?? null} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function JobListCard({ job, applied }: { job: PublicJobListItem; applied: { status: ApplicationStatus } | null }) {
  return (
    <Card className="group relative flex h-full flex-col gap-3 p-5 transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-md">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-fg-subtle">{job.department ?? "HireWise"}</p>
          <h2 className="mt-0.5 text-base font-bold text-fg">
            <Link href={`/portal/jobs/${job.job_id}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none group-focus-within:text-brand-ink">
              {job.title}
            </Link>
          </h2>
        </div>
        {applied && (
          <Badge tone="success" icon={<CircleCheck className="size-3" aria-hidden />}>
            Applied · {STATUS_META[applied.status].candidateLabel}
          </Badge>
        )}
      </div>
      <p className="line-clamp-2 text-sm text-fg-muted">{job.summary}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5" aria-hidden /> {job.location} · {WORKPLACE_LABEL[job.workplace_type]}
        </span>
        <span>{job.employment_type}</span>
        <span>{formatExperience(job.minimum_experience, job.maximum_experience)}</span>
        {job.application_deadline && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-3.5" aria-hidden /> Apply by {formatDateUTC(job.application_deadline)}
          </span>
        )}
      </div>
      {job.required_skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {job.required_skills.slice(0, 5).map((s) => (
            <Badge key={s}>{s}</Badge>
          ))}
          {job.required_skills.length > 5 && <Badge>+{job.required_skills.length - 5}</Badge>}
        </div>
      )}
    </Card>
  );
}

function JobsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 rounded-2xl" />
      ))}
    </div>
  );
}
