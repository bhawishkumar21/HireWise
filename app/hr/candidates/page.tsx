import { requireHrPage } from "@/lib/hr-auth";
import { Plus, SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CandidateFilters } from "@/components/candidates/candidate-filters";
import { CandidateStats } from "@/components/candidates/candidate-stats";
import { CandidatesTable } from "@/components/candidates/candidates-table";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getCandidateStats, listCandidatesPage, parseCandidateListParams } from "@/lib/candidates/queries";

export const metadata: Metadata = { title: "Candidates" };

export default function CandidatesPage({ searchParams }: PageProps<"/hr/candidates">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Candidates"
        description="Manage candidate profiles, review professional backgrounds, and track candidate information."
        actions={
          <ButtonLink href="/hr/candidates/new">
            <Plus className="size-4" aria-hidden /> Add candidate
          </ButtonLink>
        }
      />
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[8.5rem] rounded-2xl" />
            ))}
          </div>
        }
      >
        <StatsSection />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[34rem] rounded-2xl" />}>
        <ListSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StatsSection() {
  await connection();
  await requireHrPage();
  const stats = await getCandidateStats().catch((err: unknown) => err as Error);
  if (stats instanceof Error) {
    console.error(stats);
    return <SectionError title="Candidate statistics could not be loaded" error={stats} />;
  }
  return <CandidateStats stats={stats} />;
}

async function ListSection({ searchParams }: { searchParams: PageProps<"/hr/candidates">["searchParams"] }) {
  await connection();
  await requireHrPage();
  const params = parseCandidateListParams(await searchParams);
  const page = await listCandidatesPage(params).catch((err: unknown) => err as Error);
  if (page instanceof Error) {
    console.error(page);
    return <SectionError title="Candidates could not be loaded" error={page} />;
  }

  const query: Record<string, string> = {};
  if (params.q) query.q = params.q;
  if (params.skill) query.skill = params.skill;
  if (params.education !== "all") query.education = params.education;
  if (params.experience !== "all") query.experience = params.experience;
  if (params.resume !== "all") query.resume = params.resume;
  if (params.status !== "all") query.status = params.status;
  if (params.sort !== "newest") query.sort = params.sort;
  const filtered = Object.keys(query).some((k) => k !== "sort");

  return (
    <Card as="section" aria-labelledby="candidates-title" className="overflow-hidden">
      <CardHeader title={<span id="candidates-title">All candidates</span>} description="Search, filter and sort candidate profiles" className="pb-4" />
      <CandidateFilters />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No candidates match these filters" description="Try a different search or clear the filters." />
          ) : (
            <EmptyState
              icon={<Users />}
              title="No candidates yet"
              description="Candidates appear here when they sign up on the portal, apply for a job, or when you add them."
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
