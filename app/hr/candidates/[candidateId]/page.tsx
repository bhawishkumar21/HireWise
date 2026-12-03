import { requireHrPage } from "@/lib/hr-auth";
import { KeyRound, Link2Off } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeleteCandidateButton } from "@/components/candidates/delete-candidate-button";
import { CandidateProfileView } from "@/components/candidates/profile/candidate-profile-view";
import { ProfileCompletionCard } from "@/components/candidates/profile/profile-completion-card";
import { BackLink } from "@/components/jobs/job-page-parts";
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
      <BackLink href="/hr/candidates" label="All candidates" />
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
  const [parsing, screenings, jobs] = await Promise.all([
    getLatestParsingByResume(candidateId).catch(() => ({})),
    listCandidateScreenings(candidateId).catch(() => []),
    listScreenableJobs().catch(() => []),
  ]);
  const aiConfigured = isAiConfigured();

  return (
    <CandidateProfileView
      profile={profile}
      apiBase={`/api/candidates/${candidateId}`}
      mode="hr"
      showResume
      startEditing={sp.edit === "1"}
      resumeAi={{ configured: aiConfigured, candidateId, parsing }}
      aside={
        <>
          <ProfileCompletionCard profile={profile} profileHref={`/hr/candidates/${candidateId}`} resumeHref="#resume" compact />
          <CandidateScreeningsCard candidateId={candidateId} screenings={screenings} jobs={jobs} aiConfigured={aiConfigured} />
          <MetadataCard profile={profile} />
        </>
      }
    />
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
