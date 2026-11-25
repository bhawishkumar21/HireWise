import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CandidateProfileView } from "@/components/candidates/profile/candidate-profile-view";
import { ProfileCompletionCard } from "@/components/candidates/profile/profile-completion-card";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "My profile" };

export default function MyProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="My profile" title="Your professional profile" description="Everything here is visible to HireWise recruiters reviewing your applications." />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  await connection();
  const auth = await requireCandidate("/portal/profile");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const { client, candidateId } = auth.session;

  const profile = await getCandidateProfile(client, candidateId).catch((err: unknown) => err as Error);
  if (profile instanceof Error) {
    console.error(profile);
    return <SectionError title="Your profile could not be loaded" error={profile} />;
  }
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;

  return (
    <CandidateProfileView
      profile={profile}
      apiBase="/api/me"
      mode="candidate"
      headingAs="h2"
      aside={<ProfileCompletionCard profile={profile} profileHref="/portal/profile" resumeHref="/portal/resume" compact />}
    />
  );
}
