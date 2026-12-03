import { ClipboardList, FileText, MapPin, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { listMyApplications, type MyApplication } from "@/lib/applications/portal";
import { STATUS_META } from "@/lib/format";
import { WORKPLACE_LABEL } from "@/lib/labels";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "My applications" };

export default function MyApplicationsPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="My applications"
        title="Your applications"
        description="Track where each application stands. You'll see a status update whenever a recruiter moves it forward."
        actions={
          <ButtonLink href="/portal/jobs" variant="secondary">
            <Search className="size-4" aria-hidden /> Browse jobs
          </ButtonLink>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Applications />
      </Suspense>
    </div>
  );
}

async function Applications() {
  await connection();
  const auth = await requireCandidate("/portal/applications");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const apps = await listMyApplications(auth.session.client).catch((err: unknown) => err as Error);
  if (apps instanceof Error) {
    console.error(apps);
    return <SectionError title="Your applications could not be loaded" error={apps} />;
  }
  if (apps.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<ClipboardList />}
          title="No applications yet"
          description="Find a role that suits you and apply with one of your resumes."
          action={<ButtonLink href="/portal/jobs">Browse jobs</ButtonLink>}
        />
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-4" aria-label="Applications">
      {apps.map((a) => (
        <li key={a.application_id}>
          <ApplicationItem app={a} />
        </li>
      ))}
    </ul>
  );
}

function ApplicationItem({ app }: { app: MyApplication }) {
  const meta = STATUS_META[app.status];
  // Candidates see friendly labels; consecutive internal stages that share a label collapse into one step.
  const steps = app.history.filter((h, i, all) => i === 0 || STATUS_META[h.new_status].candidateLabel !== STATUS_META[all[i - 1].new_status].candidateLabel);

  return (
    <Card as="article" className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-fg-subtle">{app.department}</p>
          <h2 className="text-base font-bold text-fg">
            <Link href={`/portal/jobs/${app.job_id}`} className="hover:text-brand-ink hover:underline">
              {app.job_title}
            </Link>
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> {app.location} · {WORKPLACE_LABEL[app.workplace_type]}
            </span>
            <span>
              Applied <LocalTime iso={app.applied_at} />
            </span>
            {app.resume_file_name && (
              <span className="inline-flex items-center gap-1">
                <FileText className="size-3.5" aria-hidden /> <span className="break-all">{app.resume_file_name}</span>
              </span>
            )}
          </p>
        </div>
        <Badge tone={app.status === "selected" ? "success" : app.status === "rejected" ? "neutral" : "brand"} dot={meta.color} size="md" className="self-start">
          {meta.candidateLabel}
        </Badge>
      </div>

      {steps.length > 0 && (
        <div className="-mx-1 rounded-xl border border-line">
        <Disclosure title="Status history" meta={`${steps.length} update${steps.length === 1 ? "" : "s"}`}>
          <ol className="relative ml-1.5 flex flex-col gap-3 border-l border-line pl-4">
            {steps.map((h) => (
              <li key={h.history_id} className="relative">
                <span className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full border-2 border-surface" style={{ background: STATUS_META[h.new_status].color }} aria-hidden />
                <p className="text-sm font-semibold text-fg">{STATUS_META[h.new_status].candidateLabel}</p>
                <p className="text-xs text-fg-subtle">
                  <LocalTime iso={h.changed_at} />
                </p>
              </li>
            ))}
          </ol>
        </Disclosure>
        </div>
      )}
    </Card>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
