import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ResumeManager } from "@/components/candidates/resume/resume-manager";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "My resume" };

export default function MyResumePage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow="My resume" title="Resume versions" description="Keep several versions and choose which one is your primary resume." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Resumes />
      </Suspense>
      <p className="flex items-start gap-2 text-xs text-fg-subtle">
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Resumes are stored privately. Only you and HireWise recruiters can open them, through links that expire after 60 seconds.
      </p>
    </div>
  );
}

async function Resumes() {
  await connection();
  const auth = await requireCandidate("/portal/resume");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const { client, candidateId } = auth.session;

  const profile = await getCandidateProfile(client, candidateId).catch((err: unknown) => err as Error);
  if (profile instanceof Error) {
    console.error(profile);
    return <SectionError title="Your resumes could not be loaded" error={profile} />;
  }
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;
  return <ResumeManager resumes={profile.resumes} apiBase="/api/me" title="Your resumes" />;
}
