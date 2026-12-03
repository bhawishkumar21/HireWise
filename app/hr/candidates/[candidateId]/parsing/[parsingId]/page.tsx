import { requireHrPage } from "@/lib/hr-auth";
import { CircleCheck, CircleX } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiAdvisoryNote, ParsingStatusBadge } from "@/components/ai/ai-badges";
import { ParsingReview } from "@/components/ai/parsing-review";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getParsingDetail } from "@/lib/ai/queries";
import { parsedResumeSchema } from "@/lib/ai/schemas";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Review extracted resume data" };

export default function ParsingReviewPage({ params }: PageProps<"/hr/candidates/[candidateId]/parsing/[parsingId]">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Review params={params} />
      </Suspense>
    </div>
  );
}

async function Review({ params }: Pick<PageProps<"/hr/candidates/[candidateId]/parsing/[parsingId]">, "params">) {
  await connection();
  await requireHrPage();
  const { candidateId, parsingId } = await params;
  const result = await Promise.all([getParsingDetail(parsingId), getCandidateProfile(getSupabaseAdmin(), candidateId)]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="The extraction could not be loaded" error={result} />;
  }
  const [parsing, profile] = result;
  // The parsing result must belong to this candidate (no cross-profile access via URL).
  if (!parsing || !profile || parsing.candidate_id !== candidateId) notFound();
  const back = <BackLink href={`/hr/candidates/${candidateId}#resume`} label={`Back to ${profile.candidate.full_name}`} />;

  const header = (
    <>
      {back}
      <PageHeader
        eyebrow="AI resume parsing"
        title="Review extracted information"
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-fg">{profile.candidate.full_name}</span> · {parsing.resume_file_name} · <ParsingStatusBadge status={parsing.status} />
            {parsing.model_name && <span className="text-xs text-fg-subtle">· {parsing.model_name}</span>}
            {parsing.completed_at && (
              <span className="text-xs text-fg-subtle">
                · parsed <LocalTime iso={parsing.completed_at} />
              </span>
            )}
          </span>
        }
      />
      <AiAdvisoryNote />
    </>
  );

  if (parsing.status === "failed") {
    return (
      <>
        {header}
        <Alert tone="danger" title="Parsing failed">
          {parsing.error_message ?? "The resume could not be parsed."} Retry from the candidate&rsquo;s resume section.
        </Alert>
      </>
    );
  }
  if (parsing.status === "pending" || parsing.status === "processing") {
    return (
      <>
        {header}
        <Alert tone="info" title="Parsing in progress">This resume is still being parsed. Refresh in a moment.</Alert>
      </>
    );
  }

  const extracted = parsedResumeSchema.safeParse(parsing.extracted_data);
  if (!extracted.success) {
    return (
      <>
        {header}
        <Alert tone="danger" title="Stored extraction is invalid">Re-parse the resume to produce a fresh extraction.</Alert>
      </>
    );
  }

  if (parsing.status === "completed" && parsing.review) {
    const r = parsing.review;
    return (
      <>
        {header}
        <Card as="section" aria-label="Review decision">
          <CardHeader
            title={r.review_status === "approved" ? "Approved and applied" : "Rejected"}
            description={
              <>
                Reviewed <LocalTime iso={r.reviewed_at} />
              </>
            }
            action={r.review_status === "approved" ? <CircleCheck className="size-5 text-success" aria-hidden /> : <CircleX className="size-5 text-danger" aria-hidden />}
          />
          <div className="px-5 pt-3 pb-5 text-sm sm:px-6">
            {r.review_status === "approved" ? (
              <ul className="flex flex-wrap gap-2">
                {Object.entries(r.apply_summary ?? {}).map(([k, n]) => (
                  <li key={k} className="rounded-lg border border-line bg-subtle px-2.5 py-1 text-xs">
                    <span className="font-semibold text-fg capitalize">{k}</span>
                    <span className="text-fg-muted">{k === "personal" || k === "summary" ? " · updated" : ` · ${n} added`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted">The extracted data was not applied and is not used for screening.</p>
            )}
          </div>
        </Card>
      </>
    );
  }

  const c = profile.candidate;
  return (
    <>
      {header}
      <ParsingReview
        parsingId={parsingId}
        candidateId={candidateId}
        extracted={extracted.data}
        current={{
          full_name: c.full_name,
          phone: c.phone,
          location: c.location,
          professional_headline: c.professional_headline,
          professional_summary: c.professional_summary,
          career_objective: c.career_objective,
          skillCount: profile.skills.length,
          educationCount: profile.education.length,
          experienceCount: profile.experience.length,
          projectCount: profile.projects.length,
          certificationCount: profile.certifications.length,
        }}
      />
    </>
  );
}
