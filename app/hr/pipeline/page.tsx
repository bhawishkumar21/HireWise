import { SearchX, SquareKanban } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PipelineBoard } from "@/components/pipeline/pipeline-board";
import { PipelineFilters, ViewToggle } from "@/components/pipeline/pipeline-filters";
import { PipelineTable } from "@/components/pipeline/pipeline-table";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BOARD_CARD_LIMIT,
  listHrUsers,
  listPipelineBoard,
  listPipelineFilterOptions,
  listPipelineTable,
  parsePipelineParams,
  type PipelineParams,
} from "@/lib/applications/queries";
import { requireHrPage } from "@/lib/hr-auth";

export const metadata: Metadata = { title: "Pipeline" };

type SP = PageProps<"/hr/pipeline">["searchParams"];

export default function PipelinePage({ searchParams }: PageProps<"/hr/pipeline">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Hiring"
        title="Recruitment pipeline"
        description="Move applications through the hiring stages. Every change is saved with who made it and when. AI scores are advisory — decisions stay with HR."
        actions={
          <Suspense fallback={<Skeleton className="h-10 w-40 rounded-xl" />}>
            <ViewToggle />
          </Suspense>
        }
      />
      <Card className="overflow-hidden pt-4">
        <Suspense fallback={<Skeleton className="mx-5 mb-4 h-9 rounded-lg sm:mx-6" />}>
          <Filters />
        </Suspense>
      </Card>
      <Suspense fallback={<BoardSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Filters() {
  await connection();
  await requireHrPage();
  const result = await Promise.all([listPipelineFilterOptions(), listHrUsers()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Filters could not be loaded" error={result} className="mx-5 mb-4 sm:mx-6" />;
  }
  const [{ jobs, departments }, hrUsers] = result;
  return <PipelineFilters jobs={jobs} departments={departments} hrUsers={hrUsers} />;
}

function queryOf(p: PipelineParams): Record<string, string> {
  const q: Record<string, string> = {};
  if (p.q) q.q = p.q;
  if (p.job) q.job = p.job;
  if (p.department) q.department = String(p.department);
  if (p.status !== "all") q.status = p.status;
  if (p.assigned !== "all") q.assigned = p.assigned;
  if (p.minScore !== null) q.score = String(p.minScore);
  if (p.from) q.from = p.from;
  if (p.to) q.to = p.to;
  return q;
}

async function Results({ searchParams }: { searchParams: SP }) {
  await connection();
  const actor = await requireHrPage();
  const p = parsePipelineParams(await searchParams);
  const query = queryOf(p);
  const filtered = Object.keys(query).length > 0;

  if (p.view === "table") {
    const page = await listPipelineTable(p, actor.id).catch((err: unknown) => err as Error);
    if (page instanceof Error) {
      console.error(page);
      return <SectionError title="Applications could not be loaded" error={page} />;
    }
    return (
      <Card as="section" aria-label="Applications" className="overflow-hidden">
        {page.rows.length === 0 ? <Empty filtered={filtered} /> : <PipelineTable rows={page.rows} />}
        <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/pipeline" params={{ ...query, view: "table" }} noun="applications" />
      </Card>
    );
  }

  const columns = await listPipelineBoard(p, actor.id).catch((err: unknown) => err as Error);
  if (columns instanceof Error) {
    console.error(columns);
    return <SectionError title="The pipeline could not be loaded" error={columns} />;
  }
  const total = columns.reduce((n, c) => n + c.count, 0);
  if (total === 0) {
    return (
      <Card>
        <Empty filtered={filtered} />
      </Card>
    );
  }
  const visible = p.status === "all" ? columns : columns.filter((c) => c.status === p.status);
  const tableQs = new URLSearchParams({ ...query, view: "table" }).toString();
  return <PipelineBoard columns={visible} cardLimit={BOARD_CARD_LIMIT} tableHref={`/hr/pipeline?${tableQs}`} />;
}

function Empty({ filtered }: { filtered: boolean }) {
  return filtered ? (
    <EmptyState icon={<SearchX />} title="No applications match these filters" description="Try another job, stage, assignee or date range." />
  ) : (
    <EmptyState icon={<SquareKanban />} title="No applications yet" description="Applications appear here as soon as candidates apply to a published job from the candidate portal." />
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-96 w-72 shrink-0 rounded-2xl" />
      ))}
    </div>
  );
}
