import { FileText, MailCheck, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ApplicationForm } from "@/components/apply/application-form";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { listOpenJobs } from "@/lib/queries/jobs";

export const metadata: Metadata = { title: "Apply" };

const POINTS = [
  { icon: FileText, title: "PDF resume, up to 5 MB", body: "We read it automatically — no retyping your experience." },
  { icon: ShieldCheck, title: "Skills come first", body: "Recruiters can review applications without seeing personal details." },
  { icon: MailCheck, title: "You'll hear back", body: "Every decision and interview invite is sent to your email." },
];

export default function ApplyPage() {
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
      <section className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
        <div>
          <p className="eyebrow">Apply</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">
            Find a role where you&rsquo;ll do your best work.
          </h1>
          <p className="mt-4 max-w-md text-fg-muted text-pretty">
            Choose an open position, tell us how to reach you and upload your resume. It only takes
            a couple of minutes.
          </p>
        </div>
        <ul className="flex flex-col gap-4">
          {POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand/20 bg-brand-soft text-brand-ink">
                <Icon className="size-4" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-fg">{title}</p>
                <p className="text-sm text-fg-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Suspense fallback={<FormSkeleton />}>
        <ApplyFormLoader />
      </Suspense>
    </div>
  );
}

async function ApplyFormLoader() {
  await connection(); // always fetch the current list of open jobs at request time
  const jobs = await listOpenJobs().catch((err: unknown) => {
    console.error(err);
    return null;
  });
  if (jobs) return <ApplicationForm jobs={jobs} />;
  return (
    <Alert tone="danger" title="Open positions could not be loaded">
      Check the Supabase environment variables and that <code className="font-mono">supabase/schema.sql</code> has been applied.
    </Alert>
  );
}

function FormSkeleton() {
  return (
    <Card className="flex flex-col gap-6 p-6 sm:p-8">
      <Skeleton className="h-6 w-40" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10" />
        </div>
      ))}
      <Skeleton className="h-28" />
      <Skeleton className="h-12" />
    </Card>
  );
}
