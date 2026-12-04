import { requireHrPage } from "@/lib/hr-auth";
import { Inbox, Plus, ScanSearch, SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ApplicantFilters } from "@/components/candidates/applicant-filters";
import { ApplicantsTable } from "@/components/candidates/applicants";
import { CandidateFilters } from "@/components/candidates/candidate-filters";
import { CandidatesTable } from "@/components/candidates/candidates-table";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { listCandidatesPage, parseCandidateListParams } from "@/lib/candidates/queries";
import { param } from "@/lib/list-params";
import { listApplicantJobs, listApplicants, parseApplicantParams } from "@/lib/queries/hr-overview";

export const metadata: Metadata = { title: "Candidates" };

type SP = PageProps<"/hr/candidates">["searchParams"];

export default function CandidatesPage({ searchParams }: PageProps<"/hr/candidates">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Candidates"
        description="Everyone who applied for your jobs. Open a candidate to read their CV and screening results."
        actions={
          <>
            <ButtonLink href="/hr/screening" variant="secondary">
              <ScanSearch className="size-4" aria-hidden /> AI screening
            </ButtonLink>
            <ButtonLink href="/hr/candidates/new">
              <Plus className="size-4" aria-hidden /> Add candidate
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-[34rem] rounded-2xl" />}>
        <ListSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Two lists: applicants (default) and every candidate profile, incl. people who haven't applied yet. */
function ViewSwitch({ view }: { view: "applicants" | "profiles" }) {
  const tabs = [
    { key: "applicants", label: "Applicants", href: "/hr/candidates" },
    { key: "profiles", label: "All profiles", href: "/hr/candidates?view=profiles" },
  ] as const;
  return (
    <nav aria-label="Candidate lists" className="flex gap-1 px-5 pt-4 pb-3 sm:px-6">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={view === t.key ? "page" : undefined}
          className={cn(
            "inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
            view === t.key ? "bg-brand-soft text-brand-ink" : "text-fg-muted hover:bg-subtle hover:text-fg",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

async function ListSection({ searchParams }: { searchParams: SP }) {
  await connection();
  await requireHrPage();
  const sp = await searchParams;
  return param(sp, "view") === "profiles" ? <Profiles sp={sp} /> : <Applicants sp={sp} />;
}

async function Applicants({ sp }: { sp: Awaited<SP> }) {
  const params = parseApplicantParams(sp);
  const result = await Promise.all([listApplicants(params), listApplicantJobs()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Applicants could not be loaded" error={result} />;
  }
  const [page, jobs] = result;
  const query: Record<string, string> = {};
  if (params.q) query.q = params.q;
  if (params.job) query.job = params.job;
  if (params.status !== "all") query.status = params.status;
  const filtered = Object.keys(query).length > 0;

  return (
    <Card as="section" aria-label="Applicants" className="overflow-hidden">
      <ViewSwitch view="applicants" />
      <ApplicantFilters jobs={jobs} />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No applicants match these filters" description="Try another job or status, or clear the filters." />
          ) : (
            <EmptyState icon={<Inbox />} title="No applications yet" description="Candidates appear here when they apply for a published job." />
          )}
        </div>
      ) : (
        <ApplicantsTable rows={page.rows} />
      )}
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/candidates" params={query} noun="applicants" />
    </Card>
  );
}

async function Profiles({ sp }: { sp: Awaited<SP> }) {
  const params = parseCandidateListParams(sp);
  const page = await listCandidatesPage(params).catch((err: unknown) => err as Error);
  if (page instanceof Error) {
    console.error(page);
    return <SectionError title="Candidates could not be loaded" error={page} />;
  }

  const query: Record<string, string> = { view: "profiles" };
  if (params.q) query.q = params.q;
  if (params.skill) query.skill = params.skill;
  if (params.education !== "all") query.education = params.education;
  if (params.experience !== "all") query.experience = params.experience;
  if (params.resume !== "all") query.resume = params.resume;
  if (params.status !== "all") query.status = params.status;
  if (params.sort !== "newest") query.sort = params.sort;
  const filtered = Object.keys(query).some((k) => k !== "sort" && k !== "view");

  return (
    <Card as="section" aria-label="All candidate profiles" className="overflow-hidden">
      <ViewSwitch view="profiles" />
      <CandidateFilters />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No candidates match these filters" description="Try a different search or clear the filters." />
          ) : (
            <EmptyState
              icon={<Users />}
              title="No candidates yet"
              description="Candidates appear here when they sign up, apply for a job, or when you add them."
              action={
                <ButtonLink href="/hr/candidates/new" size="sm">
                  <Plus className="size-4" aria-hidden /> Add candidate
                </ButtonLink>
              }
            />
          )}
        </div>
      ) : (
        <CandidatesTable candidates={page.rows} />
      )}
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/candidates" params={query} noun="candidates" />
    </Card>
  );
}
